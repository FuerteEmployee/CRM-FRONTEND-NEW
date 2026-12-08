// Connect key for the CRM Chrome extension (ChromeExtension/lib.js parses it):
// "FCRM1." + base64url(JSON { a: API base address, c: one-time code }).
// One string to paste, so staff never type the server address.

/** Full address of this CRM's API, e.g. "https://api.company.com/api". */
export function apiBaseAbsolute(base: string = import.meta.env.VITE_API_URL || "/api", origin: string = window.location.origin) {
  return new URL(base, origin).href.replace(/\/+$/, "");
}

const b64url = (s: string) =>
  btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function makeConnectKey(apiBase: string, code: string) {
  return `FCRM1.${b64url(JSON.stringify({ a: apiBase, c: code }))}`;
}

/** Back from a key (tests / support). */
export function readConnectKey(key: string): { a: string; c: string } | null {
  if (!key.startsWith("FCRM1.")) return null;
  try {
    const s = key.slice(6).replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(decodeURIComponent(escape(atob(s + "===".slice((s.length + 3) % 4)))));
  } catch {
    return null;
  }
}

/** 3725 → "1 h 2 min" */
export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return `${h} h ${m} min`;
  if (m) return `${m} min`;
  return `${s} s`;
}
