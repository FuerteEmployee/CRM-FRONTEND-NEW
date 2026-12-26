import { test } from "node:test";
import assert from "node:assert/strict";
import { parseConnectKey, cleanApiBase, isSavableUrl, safeFavicon, cleanTitle, splitTags, makeClient, KEY_PREFIX } from "../lib.js";

const key = (obj) => KEY_PREFIX + Buffer.from(JSON.stringify(obj)).toString("base64url");

test("connect key: server, code and CRM address", () => {
  const r = parseConnectKey(key({ a: "https://api.co.com/api", c: "abcd2345", w: "https://crm.co.com" }));
  assert.deepEqual(r, { apiBase: "https://api.co.com/api", code: "ABCD-2345", webBase: "https://crm.co.com" });
  assert.match(parseConnectKey("").error, /Paste/);
  assert.match(parseConnectKey("FCRM1.xyz").error, /not a Fuerte Bookmarks/);
  assert.match(parseConnectKey(KEY_PREFIX + "%%%").error, /not valid/);
  assert.match(parseConnectKey(key({ a: "http://evil.com/api", c: "ABCD2345" })).error, /server address/);
  assert.match(parseConnectKey(key({ a: "https://x.com", c: "ABC" })).error, /code/);
  assert.equal(parseConnectKey(key({ a: "https://x.com", c: "ABCD2345", w: "javascript:alert(1)" })).webBase, "");
});

test("api base: https only (http just for localhost)", () => {
  assert.equal(cleanApiBase("https://x.com"), "https://x.com/api");
  assert.equal(cleanApiBase("https://x.com/api/"), "https://x.com/api");
  assert.equal(cleanApiBase("http://localhost:5000/api"), "http://localhost:5000/api");
  assert.equal(cleanApiBase("http://x.com"), null);
  assert.equal(cleanApiBase("ftp://x.com"), null);
});

test("only normal web pages can be saved; favicon and title are cleaned", () => {
  assert.equal(isSavableUrl("https://www.youtube.com/watch?v=1"), true);
  assert.equal(isSavableUrl("https://www.linkedin.com/in/someone"), true);
  for (const u of ["chrome://newtab", "chrome-extension://abc/popup.html", "file:///C:/a.txt", "about:blank", "javascript:alert(1)", ""]) {
    assert.equal(isSavableUrl(u), false, u);
  }
  assert.equal(safeFavicon("data:image/png;base64,xx"), "");
  assert.equal(safeFavicon("https://github.com/favicon.ico"), "https://github.com/favicon.ico");
  assert.equal(cleanTitle("  A \n  page  ", "https://x.com"), "A page");
  assert.equal(cleanTitle("", "https://docs.x.com/a"), "docs.x.com");
  assert.deepEqual(splitTags("a, b, a,, c"), ["a", "b", "c"]);
});

// Fake chrome storage + fake server for the client.
const memStore = (init = {}) => {
  let s = { ...init };
  return { get: async () => ({ ...s }), set: async (p) => { s = { ...s, ...p }; }, clear: async () => { s = {}; }, peek: () => s };
};
const reply = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });

test("pair saves tokens from the key's server", async () => {
  const store = memStore();
  const calls = [];
  const fetchFn = async (url, opt) => { calls.push([url, JSON.parse(opt.body)]); return reply(201, { access_token: "A1", refresh_token: "bmr_1", expires_in: 900, staff: { name: "Tirth" }, company: "Fuerte" }); };
  const c = makeClient({ store, fetchFn, now: () => 0 });
  const r = await c.pair(key({ a: "https://api.co.com/api", c: "ABCD2345", w: "https://crm.co.com" }), { deviceName: "Chrome on Windows" });
  assert.equal(r.staff.name, "Tirth");
  assert.equal(calls[0][0], "https://api.co.com/api/bookmarks/ext/pair");
  assert.equal(calls[0][1].code, "ABCD-2345");
  assert.equal(store.peek().refreshToken, "bmr_1");
  assert.equal(store.peek().webBase, "https://crm.co.com");
});

test("expired access token is refreshed once (new refresh token kept) and the call retried", async () => {
  const store = memStore({ apiBase: "https://api.co.com/api", refreshToken: "bmr_1", accessToken: "OLD", accessUntil: 10_000 });
  const seen = [];
  const fetchFn = async (url, opt) => {
    seen.push(`${opt.method} ${url.replace("https://api.co.com/api", "")} ${opt.headers.Authorization || ""}`);
    if (url.endsWith("/ext/token")) return reply(200, { access_token: "NEW", refresh_token: "bmr_2", expires_in: 900 });
    if (opt.headers.Authorization === "Bearer OLD") return reply(401, { code: "TOKEN_EXPIRED" });
    return reply(200, { ok: true });
  };
  const c = makeClient({ store, fetchFn, now: () => 0 });
  assert.deepEqual(await c.call("GET", "/bookmarks/ext/me"), { ok: true });
  assert.deepEqual(seen, ["GET /bookmarks/ext/me Bearer OLD", "POST /bookmarks/ext/token ", "GET /bookmarks/ext/me Bearer NEW"]);
  assert.equal(store.peek().refreshToken, "bmr_2");
});

test("a disconnected browser clears its tokens and says so", async () => {
  const store = memStore({ apiBase: "https://api.co.com/api", refreshToken: "bmr_1" });
  const fetchFn = async () => reply(401, { code: "DEVICE_REVOKED", message: "This browser was disconnected." });
  const c = makeClient({ store, fetchFn, now: () => 0 });
  await assert.rejects(c.call("GET", "/bookmarks/ext/me"), (e) => e.disconnected === true);
  assert.equal(store.peek().refreshToken, undefined);
});

test("duplicate save is reported with status 409 and the bookmark id", async () => {
  const store = memStore({ apiBase: "https://api.co.com/api", refreshToken: "bmr_1", accessToken: "A", accessUntil: 10_000 });
  const fetchFn = async () => reply(409, { message: "You have already saved this page", duplicate: true, bookmark: { _id: "b1" } });
  const c = makeClient({ store, fetchFn, now: () => 0 });
  await assert.rejects(c.call("POST", "/bookmarks/ext/bookmarks", {}), (e) => e.status === 409 && e.data.bookmark._id === "b1");
});

test("disconnect tells the server and clears storage even if the server is down", async () => {
  const store = memStore({ apiBase: "https://api.co.com/api", refreshToken: "bmr_1", accessToken: "A", accessUntil: 10_000 });
  const c = makeClient({ store, fetchFn: async () => { throw new Error("offline"); }, now: () => 0 });
  await c.disconnect();
  assert.deepEqual(store.peek(), {});
});
