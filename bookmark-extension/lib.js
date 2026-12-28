// Pure helpers for the "Fuerte Bookmarks" extension (no chrome.* calls) — tested with `npm test`.

export const KEY_PREFIX = "FCBM1.";
export const VERSION = "1.0.1";

const b64urlDecode = (str) => {
  const s = str.replace(/-/g, "+").replace(/_/g, "/");
  return decodeURIComponent(escape(atob(s + "===".slice((s.length + 3) % 4))));
};

/** "https://api.x.com" / "https://api.x.com/api/" → "https://api.x.com/api"; bad → null. https only (localhost may use http). */
export function cleanApiBase(raw) {
  let url;
  try { url = new URL(String(raw || "").trim()); } catch { return null; }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
  let path = url.pathname.replace(/\/+$/, "");
  if (!path) path = "/api";
  return `${url.origin}${path}`;
}

/** Connect key from the CRM ("FCBM1." + base64url {a: api, c: code, w: crm web}) → { apiBase, code, webBase } or { error }. */
export function parseConnectKey(raw) {
  const text = String(raw || "").trim();
  if (!text) return { error: "Paste the connect key from the CRM" };
  if (!text.startsWith(KEY_PREFIX)) return { error: "This is not a Fuerte Bookmarks connect key. Copy it from CRM > Universal Bookmarks > Connect extension." };
  let obj;
  try { obj = JSON.parse(b64urlDecode(text.slice(KEY_PREFIX.length))); } catch { return { error: "This connect key is not valid. Copy it again from the CRM." }; }
  const apiBase = cleanApiBase(obj.a);
  if (!apiBase) return { error: "The server address in this key is not valid" };
  const clean = String(obj.c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (clean.length !== 8) return { error: "The code in this key is not valid" };
  let webBase = "";
  try {
    const w = new URL(String(obj.w || ""));
    if (w.protocol === "https:" || w.hostname === "localhost") webBase = w.origin;
  } catch { /* optional */ }
  return { apiBase, code: `${clean.slice(0, 4)}-${clean.slice(4)}`, webBase };
}

/** Only normal web pages can be saved (not chrome://, file:, the new tab page…). */
export function isSavableUrl(raw) {
  try {
    const u = new URL(String(raw || ""));
    return (u.protocol === "http:" || u.protocol === "https:") && Boolean(u.hostname) && String(raw).length <= 2048;
  } catch {
    return false;
  }
}

/** The tab's favicon only when it is an http(s) link (Chrome may give data: URLs). */
export function safeFavicon(raw) {
  const s = String(raw || "");
  return /^https?:\/\//i.test(s) && s.length <= 2048 ? s : "";
}

export function cleanTitle(title, url) {
  const t = String(title || "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (t) return t;
  try { return new URL(url).hostname; } catch { return "Untitled"; }
}

export const splitTags = (s) => [...new Set(String(s || "").split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 20);

/**
 * Small API client. `store` = { get(): Promise<state>, set(patch), clear() }
 * where state = { apiBase, webBase, refreshToken, accessToken, accessUntil, staff, company }.
 * Refreshes the 15-minute access token when needed (once per call) and
 * reports "disconnected" when the server says the browser was cut off.
 */
export function makeClient({ store, fetchFn = fetch, now = () => Date.now() }) {
  let refreshing = null;

  const refresh = async () => {
    const st = await store.get();
    if (!st.refreshToken || !st.apiBase) throw Object.assign(new Error("Not connected"), { disconnected: true });
    const res = await fetchFn(`${st.apiBase}/bookmarks/ext/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: st.refreshToken }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 401) {
      await store.clear();
      throw Object.assign(new Error(body.message || "This browser was disconnected. Connect it again from the CRM."), { disconnected: true });
    }
    if (!res.ok) throw new Error(body.message || `Server error ${res.status}`);
    await store.set({ accessToken: body.access_token, refreshToken: body.refresh_token, accessUntil: now() + (body.expires_in - 60) * 1000 });
    return body.access_token;
  };

  const token = async (force) => {
    const st = await store.get();
    if (!force && st.accessToken && st.accessUntil > now()) return st.accessToken;
    if (!refreshing) refreshing = refresh().finally(() => { refreshing = null; });
    return refreshing;
  };

  const call = async (method, path, body, retried = false) => {
    const st = await store.get();
    const t = await token(false);
    const res = await fetchFn(`${st.apiBase}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !retried && (data.code === "TOKEN_EXPIRED" || data.code === "TOKEN_INVALID")) {
      await token(true);
      return call(method, path, body, true);
    }
    if (res.status === 401) {
      await store.clear();
      throw Object.assign(new Error(data.message || "This browser was disconnected."), { disconnected: true, status: 401 });
    }
    if (!res.ok) throw Object.assign(new Error(data.message || `Server error ${res.status}`), { status: res.status, data });
    return data;
  };

  /** Pair with a connect key → saves tokens; returns { staff, company }. */
  const pair = async (key, info = {}) => {
    const parsed = parseConnectKey(key);
    if (parsed.error) throw new Error(parsed.error);
    const res = await fetchFn(`${parsed.apiBase}/bookmarks/ext/pair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: parsed.code, device_name: info.deviceName || "Chrome", browser: info.browser || "", extension_version: VERSION }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.message || `Could not connect (${res.status})`);
    await store.set({
      apiBase: parsed.apiBase,
      webBase: parsed.webBase,
      refreshToken: body.refresh_token,
      accessToken: body.access_token,
      accessUntil: now() + (body.expires_in - 60) * 1000,
      staff: body.staff,
      company: body.company,
    });
    return { staff: body.staff, company: body.company };
  };

  const disconnect = async () => {
    try { await call("POST", "/bookmarks/ext/disconnect"); } catch { /* already gone */ }
    await store.clear();
  };

  return { call, pair, disconnect, refresh: () => token(true) };
}
