// Fuerte CRM desktop app (Electron).
// Opens the live CRM in its own window, plus: system tray, Windows notifications,
// start with Windows, and automatic updates. All data stays on the CRM server.
const { app, BrowserWindow, Tray, Menu, shell, session, nativeImage, Notification, dialog } = require("electron");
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

function start() {
  // Allow mic, camera, notifications, clipboard and screen share only for the CRM site.
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    const allowed = ["notifications", "media", "clipboard-read", "clipboard-sanitized-write", "fullscreen", "display-capture", "geolocation"];
    callback(isCrm(details.requestingUrl || wc.getURL()) && allowed.includes(permission));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, origin) => isCrm(origin || (wc && wc.getURL()) || ""));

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
let autoUpdater = null;
function setupUpdates() {
  if (!app.isPackaged) return;
  try {
    autoUpdater = require("electron-updater").autoUpdater;
  } catch { return; }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("update-downloaded", async (info) => {
    const { response } = await dialog.showMessageBox({
      type: "info",
      buttons: ["Restart now", "Later"],
      defaultId: 0,
      title: APP_NAME,
      message: `Version ${info.version} is ready.`,
      detail: "Restart to update. If you choose Later, it updates the next time the app closes.",
    });
    if (response === 0) { quitting = true; autoUpdater.quitAndInstall(); }
  });
  autoUpdater.on("error", () => { /* offline or no update file yet: try again later */ });
  checkUpdates(false);
  setInterval(() => checkUpdates(false), 4 * 60 * 60 * 1000); // every 4 hours
}
async function checkUpdates(manual) {
  if (!autoUpdater) {
    if (manual) dialog.showMessageBox({ type: "info", title: APP_NAME, message: "Updates work only in the installed app." });
    return;
  }
  try {
    const r = await autoUpdater.checkForUpdates();
    if (manual && (!r || !r.updateInfo || r.updateInfo.version === app.getVersion())) {
      dialog.showMessageBox({ type: "info", title: APP_NAME, message: `You have the latest version (${app.getVersion()}).` });
    }
  } catch {
    if (manual) dialog.showMessageBox({ type: "warning", title: APP_NAME, message: "Could not check for updates. Check the internet and try again." });
  }
}

app.on("before-quit", () => { quitting = true; });
app.on("window-all-closed", () => { /* stay in tray */ });
