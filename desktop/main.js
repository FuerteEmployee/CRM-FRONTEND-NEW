// Fuerte CRM desktop app (Electron).
// Opens the live CRM in its own window, plus: system tray, Windows notifications,
// start with Windows, and automatic updates. All data stays on the CRM server.
const { app, BrowserWindow, Tray, Menu, shell, session, nativeImage, Notification, dialog, desktopCapturer } = require("electron");
const path = require("path");
const pkg = require("./package.json");

// electron-builder drops the "build" section from the packaged package.json, so keep these here.
const APP_ID = "com.fuerte.crm";
const DEFAULT_URL = "https://crm.beontimeofficial.com";
const CRM_URL = (process.env.CRM_URL || (pkg.crm && pkg.crm.url) || DEFAULT_URL).replace(/\/+$/, "");
const CRM_ORIGIN = new URL(CRM_URL).origin;
const APP_NAME = pkg.productName || "Fuerte CRM";
const ICON = path.join(__dirname, "build", "icon.png");
const TRAY_ICON = path.join(__dirname, "build", "tray.png"); // symbol only: the text is unreadable at 16 px
const START_HIDDEN = process.argv.includes("--hidden");

// Sign-in / connect popups (Meta, Google) must stay inside the app so window.opener works.
const POPUP_HOSTS = [/(^|\.)facebook\.com$/, /(^|\.)instagram\.com$/, /(^|\.)accounts\.google\.com$/, /(^|\.)google\.com$/, /(^|\.)linkedin\.com$/];

let win = null;
let tray = null;
let quitting = false;
let trayHintShown = false;

// Windows needs this for notifications to show the app name and icon.
app.setAppUserModelId(APP_ID);

// One copy only: a second launch just shows the open window.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => showWindow());
  app.whenReady().then(start);
}

function isCrm(url) {
  try { return new URL(url).origin === CRM_ORIGIN; } catch { return false; }
}
function isPopupHost(url) {
  try { const h = new URL(url).hostname; return POPUP_HOSTS.some((re) => re.test(h)); } catch { return false; }
}

async function start() {
  // Allow mic, camera, notifications, clipboard and screen share only for the CRM site.
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    const allowed = ["notifications", "media", "clipboard-read", "clipboard-sanitized-write", "fullscreen", "display-capture", "geolocation"];
    callback(isCrm(details.requestingUrl || wc.getURL()) && allowed.includes(permission));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, origin) => isCrm(origin || (wc && wc.getURL()) || ""));

  // Share screen in a chat call: Electron has no screen picker of its own, so show ours.
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    const deny = () => { try { callback({}); } catch { /* already answered */ } };
    if (!isCrm(request.securityOrigin || (request.frame && request.frame.url) || "")) return deny();
    try {
      const sources = await desktopCapturer.getSources({ types: ["screen", "window"], thumbnailSize: { width: 320, height: 180 } });
      const chosen = await pickScreenSource(sources.filter((s) => s.name && !/^Share your screen$/.test(s.name)));
      if (chosen) callback({ video: chosen });
      else deny();
    } catch {
      deny();
    }
  });

  // A new version is offered before the CRM opens.
  if (await updateBeforeLaunch().catch(() => false)) return; // the installer takes over

  createWindow();
  createTray();
  setupAutoStart();
  setupUpdates();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: APP_NAME,
    icon: ICON,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#ffffff",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  win.loadURL(CRM_URL);
  win.once("ready-to-show", () => { if (!START_HIDDEN) win.show(); });

  // No internet / server down: show a small page that retries by itself.
  win.webContents.on("did-fail-load", (_e, code, _desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3 = navigation aborted
    win.loadFile(path.join(__dirname, "offline.html"), { query: { u: isCrm(url) ? url : CRM_URL } });
  });

  // Links: CRM pages stay in the app, sign-in popups open as app windows, everything else opens in the browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isCrm(url) || isPopupHost(url) || url === "about:blank") {
      return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: ICON, parent: isPopupHost(url) ? win : undefined } };
    }
    if (/^(https?|mailto|tel|whatsapp):/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!isCrm(url) && !isPopupHost(url) && !url.startsWith("file:")) { e.preventDefault(); shell.openExternal(url); }
  });

  // Unread count in the page title (e.g. "(3) Fuerte CRM") flashes the taskbar.
  win.on("page-title-updated", (_e, title) => {
    if (/^\(\d+\)/.test(title) && !win.isFocused()) win.flashFrame(true);
  });
  win.on("focus", () => win.flashFrame(false));

  // Closing the window keeps the app in the tray, so notifications still arrive.
  win.on("close", (e) => {
    if (quitting) return;
    e.preventDefault();
    win.hide();
    if (!trayHintShown && Notification.isSupported()) {
      trayHintShown = true;
      new Notification({ title: APP_NAME, body: "Still running in the tray. Right-click the tray icon to quit.", icon: ICON }).show();
    }
  });
}

// Small "Share your screen" window: every screen and open window with a preview.
// Clicking one navigates to https://pick.invalid/<n>, which we catch (no page code needed).
function pickScreenSource(sources) {
  return new Promise((resolve) => {
    if (!sources.length) return resolve(null);
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const screens = sources.filter((s) => s.id.startsWith("screen:"));
    const windows = sources.filter((s) => !s.id.startsWith("screen:"));
    const card = (s) => {
      const i = sources.indexOf(s);
      const label = s.id.startsWith("screen:") ? (screens.length > 1 ? `Screen ${screens.indexOf(s) + 1}` : "Entire screen") : s.name;
      return `<a class="card" href="https://pick.invalid/${i}" title="${esc(label)}"><img src="${s.thumbnail.toDataURL()}" alt=""><span>${esc(label)}</span></a>`;
    };
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Share your screen</title><style>
      body{margin:0;font:14px Segoe UI,Arial,sans-serif;background:#18181b;color:#fafafa}
      header{padding:16px 20px 4px;font-size:17px;font-weight:600}
      h2{font-size:12px;font-weight:600;color:#a1a1aa;text-transform:uppercase;letter-spacing:.05em;margin:14px 20px 8px}
      .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;padding:0 20px}
      .card{display:block;text-decoration:none;color:inherit;background:#27272a;border:2px solid transparent;border-radius:10px;padding:8px}
      .card:hover,.card:focus{border-color:#3b82f6;outline:none}
      img{width:100%;aspect-ratio:16/9;object-fit:contain;background:#000;border-radius:6px;display:block}
      span{display:block;margin-top:6px;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      footer{position:sticky;bottom:0;background:#18181b;padding:14px 20px;text-align:right;border-top:1px solid #27272a;margin-top:16px}
      .cancel{color:#fafafa;text-decoration:none;background:#3f3f46;padding:8px 18px;border-radius:8px}
    </style></head><body><header>Choose what to share</header>
      <h2>Screens</h2><div class="grid">${screens.map(card).join("")}</div>
      ${windows.length ? `<h2>Windows</h2><div class="grid">${windows.map(card).join("")}</div>` : ""}
      <footer><a class="cancel" href="https://pick.invalid/cancel">Cancel</a></footer></body></html>`;

    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      resolve(value);
      if (!picker.isDestroyed()) picker.close();
    };
    const picker = new BrowserWindow({
      width: 760, height: 560, parent: win || undefined, modal: !!win, title: "Share your screen", icon: ICON,
      autoHideMenuBar: true, minimizable: false, maximizable: false, backgroundColor: "#18181b",
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, javascript: false },
    });
    picker.webContents.on("will-navigate", (e, url) => {
      e.preventDefault();
      const m = /^https:\/\/pick\.invalid\/(\d+)$/.exec(url);
      finish(m ? sources[Number(m[1])] || null : null);
    });
    picker.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    picker.on("closed", () => finish(null));
    picker.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  });
}

function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(TRAY_ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip(APP_NAME);
  tray.on("click", showWindow);
  refreshTrayMenu();
}

function refreshTrayMenu() {
  const auto = app.getLoginItemSettings().openAtLogin;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `Open ${APP_NAME}`, click: showWindow },
    { label: "Reload", click: () => { showWindow(); win.loadURL(CRM_URL); } },
    { type: "separator" },
    { label: "Start with Windows", type: "checkbox", checked: auto, click: (item) => { setAutoStart(item.checked); refreshTrayMenu(); } },
    { label: "Check for updates", click: () => checkUpdates(true) },
    { label: `Version ${app.getVersion()}`, enabled: false },
    { type: "separator" },
    { label: "Quit", click: () => { quitting = true; app.quit(); } },
  ]));
}

// Start with Windows: on by default the first time; the tray checkbox turns it off.
function setAutoStart(on) {
  if (!app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args: ["--hidden"] });
}
function setupAutoStart() {
  const fs = require("fs");
  const flag = path.join(app.getPath("userData"), "autostart-set");
  if (!fs.existsSync(flag)) {
    setAutoStart(true);
    try { fs.writeFileSync(flag, "1"); } catch { /* ignore */ }
  }
}

// Automatic updates from <crm>/desktop/ (latest.yml + setup exe uploaded there).
//  - App start: a small "Checking for updates…" window first; a new version is
//    offered (Update now / Later) before the CRM opens.
//  - While running: checks every 15 minutes and when the window comes back to the
//    front; a downloaded version asks "Restart now / Later" (Later asks again in 3 h).
//  - Nothing installs without a yes, except on quit (autoInstallOnAppQuit).
const CHECK_EVERY_MS = 15 * 60 * 1000;
const REMIND_AFTER_MS = 3 * 60 * 60 * 1000;
let autoUpdater = null;
let installing = false;
let asking = false;
let readyVersion = null;
let lastCheck = 0;
let later = { version: null, until: 0 };

function loadUpdater() {
  if (!app.isPackaged) return null;
  if (autoUpdater) return autoUpdater;
  try {
    autoUpdater = require("electron-updater").autoUpdater;
  } catch { return null; }
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("error", () => { /* offline or no update file yet: try again later */ });
  return autoUpdater;
}

// Only a HIGHER version counts (an older file on the server is never "new").
const newVersionOf = (r) => {
  const v = r && r.updateInfo && r.updateInfo.version;
  if (!v) return null;
  if (typeof r.isUpdateAvailable === "boolean") return r.isUpdateAvailable ? v : null;
  try {
    return require("semver").gt(v, app.getVersion()) ? v : null;
  } catch {
    return null;
  }
};
const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

function installNow() {
  if (installing || !autoUpdater) return;
  installing = true;
  quitting = true;
  // Silent install, then the app starts again by itself.
  setImmediate(() => autoUpdater.quitAndInstall(true, true));
}

// Small window shown before the CRM opens (checking / downloading).
function showSplash(text) {
  const splash = new BrowserWindow({
    width: 380, height: 150, frame: false, resizable: false, minimizable: false, maximizable: false,
    alwaysOnTop: true, skipTaskbar: false, title: APP_NAME, icon: ICON, backgroundColor: "#ffffff", show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;
      font:14px Segoe UI,Arial,sans-serif;color:#18181b;background:#fff;border:1px solid #e4e4e7;box-sizing:border-box}
    b{font-size:16px}.bar{width:240px;height:6px;border-radius:3px;background:#e4e4e7;overflow:hidden}
    .bar i{display:block;height:100%;width:30%;background:#2563eb;border-radius:3px;animation:m 1.2s infinite ease-in-out}
    @keyframes m{0%{margin-left:-30%}100%{margin-left:100%}}
  </style></head><body><b>${APP_NAME}</b><div id="t"></div><div class="bar"><i></i></div></body></html>`;
  splash.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  splash.once("ready-to-show", () => splash.show());
  setSplashText(splash, text);
  return splash;
}
function setSplashText(splash, text) {
  if (!splash || splash.isDestroyed()) return;
  const run = () => splash.webContents.executeJavaScript(`document.getElementById("t").textContent = ${JSON.stringify(text)}`).catch(() => {});
  if (splash.webContents.isLoading()) splash.webContents.once("did-finish-load", run);
  else run();
}

/** App start: look for a new version before the CRM opens. true = the installer is taking over. */
async function updateBeforeLaunch() {
  // Started with Windows (hidden): don't stop the login; the background check asks later.
  if (START_HIDDEN) return false;
  const updater = loadUpdater();
  if (!updater) return false;
  const splash = showSplash("Checking for updates…");
  try {
    updater.autoDownload = false;
    lastCheck = Date.now();
    const next = newVersionOf(await withTimeout(updater.checkForUpdates(), 8000));
    if (!next) return false;
    splash.hide();
    const { response } = await dialog.showMessageBox({
      type: "info",
      buttons: ["Update now", "Later"],
      defaultId: 0,
      cancelId: 1,
      title: APP_NAME,
      message: `A new version (${next}) is available.`,
      detail: `You have version ${app.getVersion()}. Updating takes about a minute and the app opens again by itself.`,
    });
    if (response !== 0) {
      later = { version: next, until: Date.now() + REMIND_AFTER_MS };
      return false;
    }
    splash.show();
    setSplashText(splash, "Downloading update… 0%");
    const onProgress = (p) => setSplashText(splash, `Downloading update… ${Math.round((p && p.percent) || 0)}%`);
    updater.on("download-progress", onProgress);
    try {
      await updater.downloadUpdate();
    } finally {
      updater.removeListener("download-progress", onProgress);
    }
    setSplashText(splash, "Installing the update…");
    installNow();
    return true;
  } catch {
    return false; // offline / slow: open the app as usual
  } finally {
    if (!installing && !splash.isDestroyed()) splash.close();
  }
}

// A downloaded version: ask to restart (again later if the answer was Later).
async function askRestart(version) {
  readyVersion = version || readyVersion;
  if (!readyVersion || asking || installing) return;
  if (later.version === readyVersion && Date.now() < later.until) return;
  asking = true;
  try {
    const { response } = await dialog.showMessageBox({
      type: "info",
      buttons: ["Restart now", "Later"],
      defaultId: 0,
      cancelId: 1,
      title: APP_NAME,
      message: `Version ${readyVersion} is ready.`,
      detail: "Restart now to update (about a minute). If you choose Later, we remind you again in 3 hours, and it also updates when the app closes.",
    });
    if (response === 0) installNow();
    else later = { version: readyVersion, until: Date.now() + REMIND_AFTER_MS };
  } finally {
    asking = false;
  }
}

function setupUpdates() {
  const updater = loadUpdater();
  if (!updater) return;
  updater.autoDownload = true; // downloads in the background; installing always asks first
  updater.on("update-downloaded", (info) => askRestart(info && info.version));
  checkUpdates(false);
  setInterval(() => {
    checkUpdates(false);
    askRestart(); // a "Later" that has run out
  }, CHECK_EVERY_MS);
  if (win) win.on("focus", () => { if (Date.now() - lastCheck > CHECK_EVERY_MS) checkUpdates(false); });
}
async function checkUpdates(manual) {
  const updater = autoUpdater;
  if (!updater) {
    if (manual) dialog.showMessageBox({ type: "info", title: APP_NAME, message: "Updates work only in the installed app." });
    return;
  }
  lastCheck = Date.now();
  try {
    if (manual && readyVersion) {
      later = { version: null, until: 0 };
      return askRestart();
    }
    const r = await updater.checkForUpdates();
    if (manual && !newVersionOf(r)) {
      dialog.showMessageBox({ type: "info", title: APP_NAME, message: `You have the latest version (${app.getVersion()}).` });
    }
  } catch {
    if (manual) dialog.showMessageBox({ type: "warning", title: APP_NAME, message: "Could not check for updates. Check the internet and try again." });
  }
}

app.on("before-quit", () => { quitting = true; });
app.on("window-all-closed", () => { /* stay in tray */ });
