// pwa-sw.js
// Safe PWA Service Worker
// This is a minimal service worker that allows the app to be installed (PWA requirement)
// BUT intentionally does NOT cache any assets (HTML, JS, CSS).
// This completely prevents the infamous "Stale ChunkLoadError / Blank White Screen" bug
// that happens when a PWA caches an old index.html pointing to deleted Vite chunks.
//
// It also shows chat Web Push notifications (sent by Backend services/webPush.js),
// so a new message shows up even when every CRM tab is closed, and handles
// "Reply" / "Open" on them. Subscribing happens in src/lib/chatPush.ts.

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // We explicitly do NOT intercept and serve from cache.
  // We just let the browser handle all network requests natively.
  // The mere presence of this 'fetch' listener is enough to pass Chrome's PWA install criteria.
  return;
});

// ── Chat push notifications ──

const crmWindows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = {};
  }
  if (data.type !== "chat") return;

  event.waitUntil(
    crmWindows().then((wins) => {
      // A CRM window is in front: the page shows its own popup, so no second one here.
      if (wins.some((c) => c.focused && c.visibilityState === "visible")) return;
      return self.registration.showNotification(data.title || "New message", {
        body: data.body || "",
        tag: data.tag || "chat",
        renotify: true,
        icon: "/favicon.ico",
        badge: "/favicon.ico",
        data: {
          crmChat: true,
          url: data.url || "/",
          replyUrl: data.replyUrl || "",
          replyToken: data.replyToken || "",
          conversationId: data.conversationId,
          receiverId: data.receiverId,
          isGroup: !!data.isGroup,
        },
        // Inline text reply works only where the browser supports it (not Chrome / Edge on Windows);
        // elsewhere "Reply" opens the chat with the message box ready.
        actions: [
          { action: "reply", title: "Reply", type: "text", placeholder: "Type a reply…" },
          { action: "open", title: "Open" },
        ],
      });
    })
  );
});

const withReply = (url) => url + (url.indexOf("?") === -1 ? "?" : "&") + "reply=1";

// Focus a CRM tab and move it to the chat (the page navigates itself), or open a new one.
const openChat = (url) =>
  crmWindows().then((wins) => {
    const win =
      wins.find((c) => c.focused) || wins.find((c) => c.visibilityState === "visible") || wins[0];
    if (win) {
      return win.focus().then((c) => {
        (c || win).postMessage({ type: "crm:open-link", url: url });
      });
    }
    return self.clients.openWindow(url);
  });

const sendReply = (d, text) =>
  fetch(d.replyUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    body: JSON.stringify({ token: d.replyToken, message: text }),
  }).then((res) => {
    if (!res.ok) throw new Error("reply failed: " + res.status);
  });

// Incoming call: bring the CRM tab forward and tell it Accept / Decline (or just open it).
const callAction = (d, action) =>
  crmWindows().then((wins) => {
    const win = wins.find((c) => c.focused) || wins.find((c) => c.visibilityState === "visible") || wins[0];
    const msg = { type: "crm:call-action", action: action || "open", callId: d.callId };
    if (!win) return self.clients.openWindow("/");
    // Decline needs no window in front.
    if (action === "decline") return win.postMessage(msg);
    return win.focus().then((c) => (c || win).postMessage(msg)).catch(() => win.postMessage(msg));
  });

self.addEventListener("notificationclick", (event) => {
  const n = event.notification;
  const d = n.data || {};
  if (d.crmCall) {
    n.close();
    event.waitUntil(callAction(d, event.action));
    return;
  }
  if (!d.crmChat) return;
  n.close();

  const text = typeof event.reply === "string" ? event.reply.trim() : "";
  if (event.action === "reply" && text && d.replyUrl && d.replyToken) {
    event.waitUntil(
      sendReply(d, text).catch(() =>
        // Not sent: say so; clicking this one opens the chat to try again.
        self.registration.showNotification("Reply not sent", {
          body: text,
          tag: (n.tag || "chat") + "-failed",
          icon: "/favicon.ico",
          data: Object.assign({}, d, { replyToken: "", failed: true }),
        })
      )
    );
    return;
  }

  const wantsReply = event.action === "reply" || d.failed;
  event.waitUntil(openChat(wantsReply ? withReply(d.url) : d.url));
});
