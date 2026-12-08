// Working in another tab / app: chat messages and calls also show as a browser
// (desktop) notification and the tab title counts them. Calls the person was in
// are saved already read: bell only, no popup. A call holds the microphone, so
// voice typing / the wake word pause.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act, cleanup } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => {
  const sockets: any[] = [];
  const makeSocket = () => {
    const handlers: Record<string, ((...a: any[]) => void)[]> = {};
    const s = {
      on: (ev: string, fn: any) => { (handlers[ev] ||= []).push(fn); return s; },
      off: () => s,
      emit: () => s,
      disconnect: () => {},
      fire: (ev: string, ...a: any[]) => (handlers[ev] || []).forEach((fn) => fn(...a)),
    };
    sockets.push(s);
    return s;
  };
  const service = { list: vi.fn(), create: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn(), remove: vi.fn() };
  const me = { _id: "me", firstname: "Mona" };
  const push = { active: false, enable: vi.fn(async () => true) };
  return { sockets, makeSocket, service, me, push };
});

vi.mock("@/lib/chatPush", () => ({
  enableChatPush: h.push.enable,
  isChatPushActive: () => h.push.active,
  listenForPushClicks: () => () => {},
}));
vi.mock("@/lib/appSocket", () => ({ createAppSocket: () => h.makeSocket() }));
vi.mock("@/api/services/notification.service", () => ({ notificationService: h.service }));
vi.mock("@/api/services/chat.service", () => ({ chatService: { getContacts: vi.fn(async () => []) } }));
vi.mock("@/api/services/meeting.service", () => ({ meetingService: { getMeetings: vi.fn(async () => []) } }));
vi.mock("@/api/services/quotation.service", () => ({ quotationService: { getPendingApprovals: vi.fn(async () => []) } }));
vi.mock("@/api/services/purchaseOrder.service", () => ({ purchaseOrderService: { pendingApprovals: vi.fn(async () => []) } }));
vi.mock("@/lib/soundUtils", () => ({ playNotificationSound: vi.fn() }));
vi.mock("@/lib/startupPopups", () => ({ useStartupPopups: () => ({ tourMayStart: true, notificationsMayShow: true }) }));
vi.mock("@/context/PermissionContext", () => ({
  usePermissionContext: () => ({ user: h.me, isStaff: false, can: () => false, canView: () => true }),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { info: vi.fn(), error: vi.fn(), success: vi.fn() }) }));

import { NotificationProvider, useNotificationContext } from "@/context/NotificationContext";
import { LiveNotifications } from "@/components/layout/LiveNotifications";
import { playNotificationSound } from "@/lib/soundUtils";
import { holdMicForCall, isMicHeldForCall, onDictationBusyChange } from "@/lib/dictation";

const desktop: any[] = [];
class FakeNotification {
  static permission = "granted";
  static requestPermission = vi.fn(async () => "granted");
  title: string;
  options: any;
  onclick: any = null;
  close = vi.fn();
  constructor(title: string, options: any) {
    this.title = title;
    this.options = options;
    desktop.push(this);
  }
}

const BellProbe = () => {
  const { notifications } = useNotificationContext();
  const loc = useLocation();
  return (
    <div>
      <span data-testid="where">{loc.pathname + loc.search}</span>
      <ul aria-label="bell">{notifications.map((x) => <li key={x.id}>{x.title}</li>)}</ul>
    </div>
  );
};

const renderAll = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/admin/dashboard"]}>
        <NotificationProvider>
          <BellProbe />
          <LiveNotifications />
        </NotificationProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

const sock = () => h.sockets[h.sockets.length - 1];
const popups = () => screen.queryByRole("region", { name: "New notifications" });
const chatMsg = (extra: any = {}) => ({
  _id: "c1", type: "chat", title: "New message from Ravi", message: "Are you free?", link: "/chat?open=u1",
  read: false, createdAt: new Date().toISOString(), ref: { messageId: "m1" }, ...extra,
});
let away = false;

beforeEach(() => {
  h.sockets.length = 0;
  desktop.length = 0;
  away = false;
  Object.values(h.service).forEach((f) => f.mockReset());
  h.service.list.mockResolvedValue({ items: [], unread: 0 });
  h.service.markRead.mockResolvedValue({});
  (playNotificationSound as any).mockReset();
  sessionStorage.setItem("notifications:loginPopupsShownFor", "me");
  (window as any).Notification = FakeNotification;
  vi.spyOn(document, "hasFocus").mockImplementation(() => !away);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (away ? "hidden" : "visible") });
  document.title = "Fuerte CRM";
  h.push.active = false;
  h.push.enable.mockClear();
  FakeNotification.permission = "granted";
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  holdMicForCall(false);
});

describe("away from the CRM tab", () => {
  it("a chat message shows a desktop notification, counts in the tab title, and its click opens the chat", async () => {
    renderAll();
    await waitFor(() => expect(sock()).toBeTruthy());
    away = true;
    act(() => sock().fire("notification:new", chatMsg()));
    expect(desktop).toHaveLength(1);
    expect(desktop[0].title).toBe("New message from Ravi");
    expect(desktop[0].options).toMatchObject({ body: "Are you free?", tag: "c1" });
    expect(document.title).toBe("(1) Fuerte CRM");
    act(() => sock().fire("notification:new", chatMsg({ _id: "c2", ref: { messageId: "m2" } })));
    expect(document.title).toBe("(2) Fuerte CRM");

    // Back to the tab: the count goes; clicking the desktop notification opens the chat.
    away = false;
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(document.title).toBe("Fuerte CRM");
    act(() => desktop[0].onclick());
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/admin/chat?open=u1"));
  });

  it("looking at the CRM: in-app popup only, no desktop notification", async () => {
    renderAll();
    await waitFor(() => expect(sock()).toBeTruthy());
    act(() => sock().fire("notification:new", chatMsg()));
    expect(popups()).not.toBeNull();
    expect(desktop).toHaveLength(0);
    expect(document.title).toBe("Fuerte CRM");
  });

  it("other kinds (e.g. a reminder) never make a desktop notification", async () => {
    renderAll();
    await waitFor(() => expect(sock()).toBeTruthy());
    away = true;
    act(() => sock().fire("notification:new", chatMsg({ _id: "r1", type: "reminder", title: "Reminder" })));
    expect(desktop).toHaveLength(0);
  });

  it("a call record saved already read goes to the bell only — no popup, no sound, no desktop", async () => {
    renderAll();
    await waitFor(() => expect(sock()).toBeTruthy());
    away = true;
    act(() => sock().fire("notification:new", chatMsg({ _id: "k1", type: "call", title: "Voice call · 4 min", read: true })));
    expect(await screen.findByText("Voice call · 4 min")).toBeInTheDocument();
    expect(popups()).toBeNull();
    expect(playNotificationSound).not.toHaveBeenCalled();
    expect(desktop).toHaveLength(0);
  });

  it("a missed call (unread) pops up and makes a desktop notification", async () => {
    renderAll();
    await waitFor(() => expect(sock()).toBeTruthy());
    away = true;
    act(() => sock().fire("notification:new", chatMsg({ _id: "k2", type: "call", title: "Missed voice call" })));
    expect(desktop.map((d) => d.title)).toEqual(["Missed voice call"]);
    expect(playNotificationSound).toHaveBeenCalled();
  });
});

describe("chat Web Push", () => {
  it("notifications already allowed: this browser is subscribed after login (with the app path)", async () => {
    renderAll();
    await waitFor(() => expect(h.push.enable).toHaveBeenCalledWith("/admin"));
  });

  it("allowed on the first click: subscribed then", async () => {
    FakeNotification.permission = "default";
    renderAll();
    await waitFor(() => expect(sock()).toBeTruthy());
    expect(h.push.enable).not.toHaveBeenCalled();
    act(() => { document.body.click(); });
    await waitFor(() => expect(h.push.enable).toHaveBeenCalledWith("/admin"));
  });

  it("push on: a chat message away from the tab is left to the service worker (no second desktop notification)", async () => {
    h.push.active = true;
    renderAll();
    await waitFor(() => expect(sock()).toBeTruthy());
    away = true;
    act(() => sock().fire("notification:new", chatMsg()));
    expect(desktop).toHaveLength(0);
    expect(document.title).toBe("(1) Fuerte CRM");
    // Calls are not pushed: still the page's own desktop notification.
    act(() => sock().fire("notification:new", chatMsg({ _id: "k3", type: "call", title: "Missed voice call" })));
    expect(desktop.map((d) => d.title)).toEqual(["Missed voice call"]);
  });
});

describe("a call holds the microphone", () => {
  it("busy listeners (wake word) pause while a call is on and resume after", async () => {
    const seen: boolean[] = [];
    const off = onDictationBusyChange((b) => { seen.push(b); });
    holdMicForCall(true);
    expect(isMicHeldForCall()).toBe(true);
    holdMicForCall(true); // no repeat
    holdMicForCall(false);
    expect(seen).toEqual([true, false]);
    off();
  });
});
