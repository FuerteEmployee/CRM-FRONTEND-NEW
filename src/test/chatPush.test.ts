// lib/chatPush: subscribing this browser for chat Web Push (with the server's
// VAPID key), unsubscribing on logout, and a notification click reaching an
// open CRM tab. The service worker container and push manager are faked.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const h = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn() },
}));
vi.mock("@/api/client", () => ({ apiClient: h.api }));

import { enableChatPush, disableChatPush, isChatPushActive, keyToBytes, listenForPushClicks } from "@/lib/chatPush";

// "BAEC" (base64url) = bytes 4, 1, 2
const SERVER_KEY = "BAEC";

const makeSub = (keyBytes: number[], endpoint = "https://push.example.test/ep/1") => ({
  endpoint,
  options: { applicationServerKey: new Uint8Array(keyBytes).buffer },
  toJSON: () => ({ endpoint, keys: { p256dh: "p", auth: "a" } }),
  unsubscribe: vi.fn(async () => true),
});

let current: any;
let pushManager: any;
let container: EventTarget & Record<string, any>;

beforeEach(() => {
  h.api.get.mockReset().mockResolvedValue({ publicKey: SERVER_KEY });
  h.api.post.mockReset().mockResolvedValue({ ok: true });
  current = null;
  pushManager = {
    getSubscription: vi.fn(async () => current),
    subscribe: vi.fn(async () => (current = makeSub([4, 1, 2]))),
  };
  const reg = { pushManager };
  container = Object.assign(new EventTarget(), {
    register: vi.fn(async () => reg),
    ready: Promise.resolve(reg),
    getRegistration: vi.fn(async () => reg),
  });
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: container });
  (window as any).PushManager = function PushManager() {};
  (window as any).Notification = { permission: "granted" };
});
afterEach(async () => {
  await disableChatPush();
  delete (window as any).PushManager;
  delete (navigator as any).serviceWorker;
});

describe("enableChatPush", () => {
  it("subscribes with the server key and saves it on the server", async () => {
    expect(await enableChatPush("/staff")).toBe(true);
    expect(container.register).toHaveBeenCalledWith("/pwa-sw.js");
    expect(h.api.get).toHaveBeenCalledWith("/push/public-key");
    const opts = pushManager.subscribe.mock.calls[0][0];
    expect(opts.userVisibleOnly).toBe(true);
    expect(Array.from(opts.applicationServerKey)).toEqual([4, 1, 2]);
    expect(h.api.post).toHaveBeenCalledWith("/push/subscribe", {
      subscription: { endpoint: "https://push.example.test/ep/1", keys: { p256dh: "p", auth: "a" } },
      appPath: "/staff",
      replyUrl: new URL(`${import.meta.env.VITE_API_URL || "/api"}/push/reply`, window.location.origin).href,
    });
    expect(isChatPushActive()).toBe(true);
  });

  it("keeps an existing subscription made with the same key (no new subscribe)", async () => {
    current = makeSub([4, 1, 2]);
    await enableChatPush("/admin");
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(h.api.post.mock.calls[0][1].appPath).toBe("/admin");
  });

  it("replaces a subscription made with another server key", async () => {
    const old = makeSub([9, 9, 9], "https://push.example.test/ep/old");
    current = old;
    await enableChatPush("/admin");
    expect(old.unsubscribe).toHaveBeenCalled();
    expect(pushManager.subscribe).toHaveBeenCalled();
  });

  it("does nothing until notifications are allowed", async () => {
    (window as any).Notification = { permission: "default" };
    expect(await enableChatPush("/admin")).toBe(false);
    expect(h.api.get).not.toHaveBeenCalled();
    expect(isChatPushActive()).toBe(false);
  });

  it("an older server without /push: stays off quietly", async () => {
    h.api.get.mockResolvedValue([]);
    expect(await enableChatPush("/admin")).toBe(false);
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(isChatPushActive()).toBe(false);
  });
});

describe("disableChatPush (logout)", () => {
  it("tells the server and drops the browser subscription", async () => {
    await enableChatPush("/admin");
    const sub = current;
    h.api.post.mockClear();
    await disableChatPush();
    expect(h.api.post).toHaveBeenCalledWith("/push/unsubscribe", { endpoint: sub.endpoint });
    expect(sub.unsubscribe).toHaveBeenCalled();
    expect(isChatPushActive()).toBe(false);
  });

  it("still drops the browser subscription when the server call fails", async () => {
    current = makeSub([4, 1, 2]);
    h.api.post.mockRejectedValue(new Error("401"));
    await disableChatPush();
    expect(current.unsubscribe).toHaveBeenCalled();
  });
});

describe("listenForPushClicks", () => {
  it("a click from the service worker opens the chat in this tab; other URLs are ignored", () => {
    const seen: string[] = [];
    const onOpen = (e: Event) => seen.push((e as CustomEvent<string>).detail);
    window.addEventListener("crm:open-link", onOpen);
    const stop = listenForPushClicks();
    const send = (data: any) => container.dispatchEvent(new MessageEvent("message", { data }));
    send({ type: "crm:open-link", url: "/staff/chat?open=u1&reply=1" });
    send({ type: "crm:open-link", url: "https://evil.test/" });
    send({ type: "crm:open-link", url: "//evil.test/" });
    send({ type: "other", url: "/admin" });
    stop();
    send({ type: "crm:open-link", url: "/admin/chat?open=u2" });
    window.removeEventListener("crm:open-link", onOpen);
    expect(seen).toEqual(["/staff/chat?open=u1&reply=1"]);
  });
});

describe("keyToBytes", () => {
  it("decodes base64url", () => {
    expect(Array.from(keyToBytes("BAEC"))).toEqual([4, 1, 2]);
    expect(Array.from(keyToBytes("_-8"))).toEqual([255, 239]);
  });
});
