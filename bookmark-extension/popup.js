import { makeClient, isSavableUrl, safeFavicon, cleanTitle, splitTags } from "./lib.js";

// Storage: the refresh token lives in chrome.storage.local (only this
// extension can read it); the 15-minute access token only in
// chrome.storage.session (memory, gone when Chrome closes).
const LOCAL_KEYS = ["apiBase", "webBase", "refreshToken", "staff", "company", "prefs"];
const store = {
  async get() {
    const [l, s] = await Promise.all([chrome.storage.local.get(LOCAL_KEYS), chrome.storage.session.get(["accessToken", "accessUntil"])]);
    return { ...l, ...s };
  },
  async set(patch) {
    const local = {}, session = {};
    for (const [k, v] of Object.entries(patch)) (k === "accessToken" || k === "accessUntil" ? session : local)[k] = v;
    await Promise.all([chrome.storage.local.set(local), chrome.storage.session.set(session)]);
  },
  async clear() {
    await chrome.storage.local.remove(["apiBase", "webBase", "refreshToken", "staff", "company"]);
    await chrome.storage.session.clear();
  },
};
const api = makeClient({ store });
const $ = (id) => document.getElementById(id);
let tab = null;
let savedId = null;

const show = (id, on) => $(id).classList.toggle("hidden", !on);
const message = (text, kind = "ok") => {
  const el = $("msg");
  el.textContent = text;
  el.className = `msg ${kind}`;
  if (kind === "ok") setTimeout(() => el.classList.add("hidden"), 4000);
};
const crmUrl = async (path = "/admin/bookmarks") => {
  const st = await store.get();
  const base = st.webBase || (st.apiBase ? new URL(st.apiBase).origin : "");
  return base ? `${base}${path}` : "";
};
const openTab = async (path) => {
  const url = await crmUrl(path);
  if (url) chrome.tabs.create({ url });
};

function renderDisconnected(text) {
  $("status").textContent = "Not connected";
  $("status").className = "status off";
  show("connect", true);
  show("main", false);
  if (text) message(text, "err");
}

function renderDepartments(depts, chosen) {
  const box = $("deptBox");
  box.replaceChildren();
  for (const d of depts) {
    const label = document.createElement("label");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.value = d;
    cb.checked = chosen.includes(d);
    label.append(cb, document.createTextNode(d));
    box.append(label);
  }
  if (!depts.length) box.textContent = "You are not in any department. Ask your admin, or choose Private / Company.";
}

async function loadRecent() {
  const ul = $("recent");
  try {
    const r = await api.call("GET", "/bookmarks/ext/recent?limit=5");
    ul.replaceChildren();
    if (!r.items?.length) {
      const li = document.createElement("li");
      li.className = "muted";
      li.textContent = "Nothing saved yet.";
      ul.append(li);
      return;
    }
    for (const b of r.items) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = "#";
      a.textContent = b.title; // textContent: page titles are never treated as HTML
      a.title = b.url;
      a.addEventListener("click", (e) => {
        e.preventDefault();
        if (/^https?:\/\//i.test(b.url)) chrome.tabs.create({ url: b.url });
        else openTab(b.url);
      });
      li.append(a);
      ul.append(li);
    }
  } catch (e) {
    if (e.disconnected) return renderDisconnected(e.message);
    ul.replaceChildren();
  }
}

async function renderConnected() {
  const st = await store.get();
  $("status").textContent = "Connected";
  $("status").className = "status on";
  show("connect", false);
  show("main", true);
  $("whoName").textContent = st.staff?.name || "";
  $("whoCompany").textContent = st.company || "";

  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const savable = tab && isSavableUrl(tab.url);
  show("unsavable", !savable);
  show("form", Boolean(savable));

  try {
    // Check the session is still good before filling the form.
    await api.call("GET", "/bookmarks/ext/me");
  } catch (e) {
    if (e.disconnected) return renderDisconnected(e.message);
    message(e.message, "err");
  }

  const prefs = st.prefs || {};
  if (savable) {
    $("title").value = cleanTitle(tab.title, tab.url);
    $("url").textContent = tab.url;
    $("url").title = tab.url;
    const fav = safeFavicon(tab.favIconUrl);
    $("fav").src = fav || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='12' cy='12' r='10' fill='%23cbd5e1'/%3E%3C/svg%3E";
    $("visibility").value = prefs.visibility || "private";

    const [cats, opts, chk] = await Promise.allSettled([
      api.call("GET", "/bookmarks/ext/categories"),
      api.call("GET", "/bookmarks/ext/options"),
      api.call("GET", `/bookmarks/ext/check?url=${encodeURIComponent(tab.url)}`),
    ]);
    if (cats.status === "fulfilled") {
      for (const c of cats.value) {
        const o = document.createElement("option");
        o.value = c._id;
        o.textContent = c.name;
        $("category").append(o);
      }
      if (prefs.category_id && cats.value.some((c) => c._id === prefs.category_id)) $("category").value = prefs.category_id;
    }
    const depts = opts.status === "fulfilled" ? opts.value.departments || [] : [];
    renderDepartments(depts, prefs.department_ids?.length ? prefs.department_ids : depts.slice(0, 1));
    show("deptBox", $("visibility").value === "team");
    if (chk.status === "fulfilled" && chk.value.exists) {
      savedId = chk.value.bookmark?._id;
      show("already", true);
      $("saveBtn").disabled = true;
    }
  }
  loadRecent();
}

$("visibility").addEventListener("change", () => show("deptBox", $("visibility").value === "team"));

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!tab || !isSavableUrl(tab.url)) return;
  const visibility = $("visibility").value;
  const department_ids = [...$("deptBox").querySelectorAll("input:checked")].map((i) => i.value);
  if (visibility === "team" && !department_ids.length) return message("Choose a department for a team bookmark.", "err");
  const body = {
    title: cleanTitle($("title").value, tab.url),
    url: tab.url,
    favicon: safeFavicon(tab.favIconUrl),
    category_id: $("category").value || null,
    visibility,
    department_ids: visibility === "team" ? department_ids : [],
    tags: splitTags($("tags").value),
    notes: $("notes").value.trim(),
    source: "chrome_extension",
  };
  $("saveBtn").disabled = true;
  $("saveBtn").textContent = "Saving…";
  try {
    const saved = await api.call("POST", "/bookmarks/ext/bookmarks", body);
    savedId = saved._id;
    await store.set({ prefs: { visibility, category_id: body.category_id, department_ids } });
    message("Saved to CRM ✓");
    show("already", false);
    $("saveBtn").textContent = "Saved ✓";
    loadRecent();
  } catch (err) {
    if (err.disconnected) return renderDisconnected(err.message);
    if (err.status === 409) {
      savedId = err.data?.bookmark?._id;
      show("already", true);
      $("saveBtn").textContent = "Save Bookmark";
      return message("Already saved.", "err");
    }
    $("saveBtn").disabled = false;
    $("saveBtn").textContent = "Save Bookmark";
    message(err.message || "Could not save", "err");
  }
});

$("openSaved").addEventListener("click", (e) => { e.preventDefault(); openTab("/admin/bookmarks?view=my"); });
$("openCrm").addEventListener("click", () => openTab("/admin/bookmarks"));

$("connectBtn").addEventListener("click", async () => {
  $("connectBtn").disabled = true;
  $("connectBtn").textContent = "Connecting…";
  try {
    const ua = navigator.userAgentData;
    const platform = ua?.platform || "";
    await api.pair($("key").value, { deviceName: `Chrome${platform ? ` on ${platform}` : ""}`, browser: (ua?.brands || []).map((b) => `${b.brand} ${b.version}`).join(", ").slice(0, 80) });
    $("key").value = "";
    message("Connected ✓");
    await renderConnected();
  } catch (err) {
    message(err.message || "Could not connect", "err");
  } finally {
    $("connectBtn").disabled = false;
    $("connectBtn").textContent = "Connect";
  }
});

$("disconnect").addEventListener("click", async () => {
  if (!confirm("Disconnect this browser from the CRM?")) return;
  await api.disconnect();
  renderDisconnected();
  message("Disconnected.");
});

(async () => {
  const st = await store.get();
  if (st.refreshToken && st.apiBase) renderConnected();
  else renderDisconnected();
})();
