// Chat Web Push: system notifications for new chat messages even when every
// CRM tab is closed (as long as the browser itself is running). The root
// service worker public/pwa-sw.js (registered in index.html) shows them and
// handles "Reply" / "Open"; the server sends them (Backend services/webPush.js).
//
// One rule against double notifications: the service worker skips a push while
// a CRM window is focused (that page shows its own popup), and once push is on
// in this browser the page no longer makes its own desktop notification for
// chat messages (context/NotificationContext).
import { apiClient } from "@/api/client";

const API_BASE: string = (import.meta as any).env?.VITE_API_URL || "/api";
const SW_URL = "/pwa-sw.js";

let active = false;
let running: Promise<boolean> | null = null;

/** True once this browser is subscribed for chat pushes (this page load). */
export const isChatPushActive = () => active;

const supported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window &&
  // Native app builds get their own push (Capacitor).
  !(window as any).Capacitor?.isNativePlatform?.();

/** VAPID public key (base64url) -> bytes for pushManager.subscribe(). */
export const keyToBytes = (base64url: string): Uint8Array => {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
};

const registration = async () => {
  // Same script + scope as index.html: returns that registration, never a second one.
  await navigator.serviceWorker.register(SW_URL);
  return navigator.serviceWorker.ready;
};

/**
 * Subscribe this browser and tell the server (safe to call again: the server
 * upserts by endpoint). Only when notifications are already allowed.
 * @param appPath "/admin" or "/staff" — where the notification opens the chat
 */
export const enableChatPush = (appPath: string): Promise<boolean> => {
  if (!supported() || Notification.permission !== "granted") return Promise.resolve(false);
  if (running) return running;
  running = (async () => {
    try {
      const { publicKey } = await apiClient.get("/push/public-key");
      if (!publicKey) return false;
      const key = keyToBytes(publicKey);
      const reg = await registration();
      let sub = await reg.pushManager.getSubscription();
      // Made with another server key (e.g. keys changed): replace it.
      if (sub && !sameKey(sub.options?.applicationServerKey, key)) {
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await apiClient.post("/push/subscribe", {
        subscription: sub.toJSON(),
        appPath: appPath === "/staff" ? "/staff" : "/admin",
        replyUrl: new URL(`${API_BASE}/push/reply`, window.location.origin).href,
      });
      active = true;
      return true;
    } catch (err) {
      console.warn("[chat push] not enabled:", err);
      active = false;
      return false;
    } finally {
      running = null;
    }
  })();
  return running;
};

/** Logout: the server forgets this browser and the browser drops the subscription. */
export const disableChatPush = async (): Promise<void> => {
  active = false;
  if (!supported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await apiClient.post("/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  } catch {
    /* nothing to undo */
  }
};

/**
 * A notification was clicked while a CRM tab was open: the service worker asks
 * that tab to open the chat; LiveNotifications navigates on "crm:open-link".
 * Returns the cleanup function.
 */
export const listenForPushClicks = (): (() => void) => {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return () => {};
  const onMessage = (e: MessageEvent) => {
    const url = e.data?.type === "crm:open-link" ? e.data.url : null;
    if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//")) {
      window.dispatchEvent(new CustomEvent("crm:open-link", { detail: url }));
    }
  };
  navigator.serviceWorker.addEventListener("message", onMessage);
  return () => navigator.serviceWorker.removeEventListener("message", onMessage);
};
