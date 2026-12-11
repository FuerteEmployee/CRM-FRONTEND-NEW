// Chat message menu like WhatsApp: ⌄ / long press / right-click open quick
// reactions + Reply, Copy, Forward, Pin, Star, Select, [Create Task], Delete;
// "Select" mode with a bar; Forward dialog; pinned bar; starred messages.
// Renders the real pages/Chat.tsx with mocked services and socket.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, act, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const h = vi.hoisted(() => {
  const state = { canTask: false };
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
  const chatService = {
    getContacts: vi.fn(),
    getHistory: vi.fn(),
    sendMessage: vi.fn(),
    sendFiles: vi.fn(),
    deleteMessage: vi.fn(),
    markAsRead: vi.fn(),
    react: vi.fn(),
    pinMessage: vi.fn(),
    getPins: vi.fn(),
    starMessage: vi.fn(),
    getStarred: vi.fn(),
    forwardMessages: vi.fn(),
  };
  return { state, sockets, makeSocket, chatService };
});

vi.mock("socket.io-client", () => ({ io: () => h.makeSocket(), default: () => h.makeSocket() }));
vi.mock("@/api/services/chat.service", () => ({ chatService: h.chatService }));
vi.mock("@/components/layout/DashboardLayout", () => ({ DashboardLayout: ({ children }: any) => <div>{children}</div> }));
vi.mock("@/context/PermissionContext", () => ({
  usePermissionContext: () => ({
    user: { _id: "me", firstname: "Mona", lastname: "Admin" },
    isAdmin: false,
    isStaff: true,
    can: (m: string, c: string) => h.state.canTask && m === "Tasks" && c === "Create",
  }),
}));
vi.mock("@/context/NotificationContext", () => ({ useNotificationContext: () => ({ setChatUnreadCount: vi.fn(), chatUnreadCount: 0 }) }));
vi.mock("emoji-picker-react", () => ({
  default: ({ onEmojiClick }: any) => <button data-testid="emoji-🎉" onClick={() => onEmojiClick({ emoji: "🎉" })}>🎉</button>,
}));
vi.mock("@/context/CallContext", () => ({ useCall: () => ({ inCall: false, startCall: vi.fn(), state: { phase: "idle" } }) }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { info: vi.fn(), error: vi.fn(), success: vi.fn() }) }));
// ChatTaskDialog loads staff / projects: not needed here.
vi.mock("@/components/chat/ChatTaskDialog", () => ({ ChatTaskDialog: () => <div data-testid="task-dialog" /> }));

import Chat from "@/pages/Chat";

const ravi = { _id: "u1", firstname: "Ravi", lastname: "Shah" };
const me = { _id: "me", firstname: "Mona", lastname: "Admin" };
const contacts = () => [
  { _id: "u1", firstname: "Ravi", lastname: "Shah", email: "ravi@a.test", admin: false, unreadCount: 0, lastMessage: "x", lastMessageTime: new Date().toISOString() },
  { _id: "u2", firstname: "Priya", lastname: "Patel", email: "priya@a.test", admin: false, unreadCount: 0 },
  { _id: "g1", isGroup: true, firstname: "Sales Team", lastname: "", email: "Group", admin: false, groupAdmin: "u1", participants: ["me", "u1"], unreadCount: 0, lastMessage: "y", lastMessageTime: new Date().toISOString() },
];
const at = (hour: number, minute = 0) => {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};
const msg = (id: string, sender: any, text: string, createdAt: string, extra: any = {}) => ({ _id: id, message: text, createdAt, read: true, sender, ...extra });
const sock = () => h.sockets[h.sockets.length - 1];

const openChat = async (name = "Ravi Shah") => {
  render(<MemoryRouter><Chat /></MemoryRouter>);
  fireEvent.click(await screen.findByText(name));
  await waitFor(() => expect(h.chatService.getHistory).toHaveBeenCalled());
  await screen.findByPlaceholderText("Type a message...");
};
const rowOf = (text: string) => screen.getByText(text).closest("[data-message-id]") as HTMLElement;
const byId = (id: string) => document.querySelector(`[data-message-id="${id}"]`) as HTMLElement;
const openMenu = async (row: HTMLElement) => {
  fireEvent.pointerDown(within(row).getByLabelText("Message options"), { button: 0, ctrlKey: false });
  return screen.findByRole("menu");
};
const itemNames = (menu: HTMLElement) => within(menu).getAllByRole("menuitem").map((i) => i.textContent?.trim());
let writeText: ReturnType<typeof vi.fn>;

beforeEach(() => {
  h.sockets.length = 0;
  h.state.canTask = false;
  Object.values(h.chatService).forEach((f) => f.mockReset());
  h.chatService.getContacts.mockResolvedValue(contacts());
  h.chatService.markAsRead.mockResolvedValue({});
  h.chatService.getPins.mockResolvedValue([]);
  h.chatService.getStarred.mockResolvedValue([]);
  sessionStorage.clear();
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => cleanup());

describe("message menu", () => {
  it("⌄ opens the emoji row + exactly Reply, Copy, Forward, Pin, Star, Select, Delete", async () => {
    h.chatService.getHistory.mockResolvedValue([msg("m1", ravi, "Hello there", at(9), { reactions: [{ user: me, emoji: "❤️" }] })]);
    h.chatService.react.mockResolvedValue({ messageId: "m1", reactions: [] });
    await openChat();
    const menu = await openMenu(rowOf("Hello there"));
    expect(itemNames(menu)).toEqual(["Reply", "Copy", "Forward", "Pin", "Star", "Select", "Delete"]);
    for (const e of ["👍", "❤️", "😂", "😮", "😢", "🙏"]) expect(within(menu).getByLabelText(`React ${e}`)).toBeInTheDocument();
    expect(within(menu).getByLabelText("More emojis")).toBeInTheDocument();
    // My current reaction is highlighted; picking it again removes it (same API call).
    expect(within(menu).getByLabelText("React ❤️").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(within(menu).getByLabelText("React ❤️"));
    await waitFor(() => expect(h.chatService.react).toHaveBeenCalledWith("m1", "❤️"));
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("'+' in the menu opens the full emoji picker", async () => {
    h.chatService.getHistory.mockResolvedValue([msg("m1", ravi, "Party?", at(9))]);
    h.chatService.react.mockResolvedValue({ messageId: "m1", reactions: [{ user: me, emoji: "🎉" }] });
    await openChat();
    const menu = await openMenu(rowOf("Party?"));
    fireEvent.click(within(menu).getByLabelText("More emojis"));
    fireEvent.click(await screen.findByTestId("emoji-🎉"));
    await waitFor(() => expect(h.chatService.react).toHaveBeenCalledWith("m1", "🎉"));
  });

  it("Copy only for text; Create Task only with Tasks > Create, just above Delete", async () => {
    h.state.canTask = true;
    h.chatService.getHistory.mockResolvedValue([
      msg("m1", ravi, "Fix the banner", at(9)),
      msg("f1", ravi, "", at(10), { attachments: [{ _id: "a1", name: "brief.pdf", mimetype: "application/pdf", size: 10 }] }),
    ]);
    await openChat();
    let menu = await openMenu(rowOf("Fix the banner"));
    expect(itemNames(menu)).toEqual(["Reply", "Copy", "Forward", "Pin", "Star", "Select", "Create Task", "Delete"]);
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Create Task" }));
    expect(await screen.findByTestId("task-dialog")).toBeInTheDocument();

    const fileRow = (await screen.findByText("brief.pdf")).closest("[data-message-id]") as HTMLElement;
    menu = await openMenu(fileRow);
    expect(itemNames(menu)).toEqual(["Reply", "Forward", "Pin", "Star", "Select", "Create Task", "Delete"]);
  });

  it("a deleted message's menu has only Select and Delete", async () => {
    h.chatService.getHistory.mockResolvedValue([msg("d1", ravi, "", at(9), { deleted: { by: ravi } })]);
    await openChat();
    const row = (await screen.findByTestId("deleted-message")).closest("[data-message-id]") as HTMLElement;
    const menu = await openMenu(row);
    expect(itemNames(menu)).toEqual(["Select", "Delete"]);
    expect(within(menu).queryByLabelText("React 👍")).toBeNull();
  });

  it("long press (500 ms) and right-click open the same menu; the click ending a long press is swallowed", async () => {
    h.chatService.getHistory.mockResolvedValue([msg("m1", ravi, "see https://acme.com now", at(9))]);
    await openChat();
    const link = await screen.findByRole("link", { name: "https://acme.com" });
    fireEvent.pointerDown(link, { button: 0 });
    // Not yet: needs the full hold.
    await new Promise((r) => setTimeout(r, 200));
    expect(screen.queryByRole("menu")).toBeNull();
    const menu = await screen.findByRole("menu", {}, { timeout: 1500 });
    expect(itemNames(menu)).toEqual(["Reply", "Copy", "Forward", "Pin", "Star", "Select", "Delete"]);
    // Letting go right after must not pick a row or open the link.
    fireEvent.pointerUp(link);
    expect(fireEvent.click(link)).toBe(false);
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

    // A short press does nothing.
    fireEvent.pointerDown(link, { button: 0 });
    fireEvent.pointerUp(link);
    await new Promise((r) => setTimeout(r, 650));
    expect(screen.queryByRole("menu")).toBeNull();

    // Right-click.
    fireEvent.contextMenu(link.closest("p")!);
    expect(await screen.findByRole("menu")).toBeInTheDocument();
  });

  it("Reply / Pin / Star from the menu", async () => {
    h.chatService.getHistory.mockResolvedValue([msg("m1", ravi, "Quarterly target", at(9))]);
    h.chatService.pinMessage.mockResolvedValue({
      messageId: "m1", pinned: true, pin: { by: me, at: at(11) },
      pins: [msg("m1", ravi, "Quarterly target", at(9), { pinned: { by: me, at: at(11) } })],
    });
    h.chatService.starMessage.mockResolvedValue({ messageId: "m1", starred: true });
    await openChat();
    await screen.findByText("Quarterly target");
    let menu = await openMenu(byId("m1"));
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Reply" }));
    expect(screen.getByTestId("reply-bar").textContent).toContain("Replying to Ravi Shah");

    menu = await openMenu(byId("m1"));
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Pin" }));
    await waitFor(() => expect(h.chatService.pinMessage).toHaveBeenCalledWith("m1", true));
    expect(await screen.findByTestId("pinned-bar")).toBeInTheDocument();
    expect(within(byId("m1")).getByTestId("pinned-icon")).toBeInTheDocument();

    menu = await openMenu(byId("m1"));
    expect(itemNames(menu)).toContain("Unpin");
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Star" }));
    await waitFor(() => expect(h.chatService.starMessage).toHaveBeenCalledWith("m1", true));
    await waitFor(() => expect(within(byId("m1")).getByTestId("starred-icon")).toBeInTheDocument());
    menu = await openMenu(byId("m1"));
    expect(itemNames(menu)).toContain("Unstar");
  });
});

describe("select mode", () => {
  it("ticks several messages, shows the count, Copy copies all with time + name, Esc leaves", async () => {
    h.chatService.getHistory.mockResolvedValue([
      msg("m1", ravi, "First line", at(9, 5)),
      msg("m2", me, "Second line", at(9, 7)),
      msg("m3", ravi, "Not picked", at(9, 9)),
    ]);
    await openChat();
    const menu = await openMenu(rowOf("First line"));
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Select" }));
    const bar = await screen.findByTestId("select-bar");
    expect(bar.textContent).toContain("1 selected");
    expect(screen.queryByPlaceholderText("Type a message...")).toBeNull();
    expect(screen.getAllByRole("checkbox", { name: "Select message" })).toHaveLength(3);

    fireEvent.click(rowOf("Second line"));
    expect(bar.textContent).toContain("2 selected");
    fireEvent.click(rowOf("Not picked"));
    fireEvent.click(rowOf("Not picked"));
    expect(bar.textContent).toContain("2 selected");

    fireEvent.click(within(bar).getByLabelText("Copy selected"));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("[09:05 AM] Ravi Shah: First line\n[09:07 AM] Mona Admin: Second line"),
    );
    // Copy finishes the selection.
    await waitFor(() => expect(screen.queryByTestId("select-bar")).toBeNull());

    fireEvent.click(within(await openMenu(rowOf("First line"))).getByRole("menuitem", { name: "Select" }));
    await screen.findByTestId("select-bar");
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("select-bar")).toBeNull());
    expect(screen.getByPlaceholderText("Type a message...")).toBeInTheDocument();
  });

  it("Star stars all (Unstar when all starred); Delete offers 'for everyone' only when all allow it", async () => {
    h.chatService.getHistory.mockResolvedValue([
      msg("m1", me, "Mine one", at(9)),
      msg("m2", me, "Mine two", at(9, 1), { starred: true }),
      msg("m3", ravi, "His", at(9, 2)),
    ]);
    h.chatService.starMessage.mockImplementation(async (id: string, star: boolean) => ({ messageId: id, starred: star }));
    h.chatService.deleteMessage.mockResolvedValue({ tombstone: { deleted: { by: me } } });
    await openChat();
    fireEvent.click(within(await openMenu(rowOf("Mine one"))).getByRole("menuitem", { name: "Select" }));
    fireEvent.click(rowOf("Mine two"));
    const bar = screen.getByTestId("select-bar");
    fireEvent.click(within(bar).getByLabelText("Star selected"));
    await waitFor(() => expect(h.chatService.starMessage).toHaveBeenCalledWith("m1", true));
    expect(h.chatService.starMessage).toHaveBeenCalledTimes(1); // m2 was already starred
    expect(await within(bar).findByLabelText("Unstar selected")).toBeInTheDocument();

    fireEvent.click(rowOf("His"));
    fireEvent.click(within(bar).getByLabelText("Delete selected"));
    let dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).queryByRole("button", { name: "Delete for everyone" })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

    fireEvent.click(rowOf("His")); // untick
    fireEvent.click(within(bar).getByLabelText("Delete selected"));
    dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete for everyone" }));
    await waitFor(() => expect(h.chatService.deleteMessage).toHaveBeenCalledTimes(2));
    expect(h.chatService.deleteMessage).toHaveBeenCalledWith("m1", "everyone");
    expect(h.chatService.deleteMessage).toHaveBeenCalledWith("m2", "everyone");
    await waitFor(() => expect(screen.getAllByText("🚫 You deleted this message")).toHaveLength(2));
    expect(screen.queryByTestId("select-bar")).toBeNull();
  });
});

describe("forward", () => {
  it("dialog lists people and groups, search, sends ids + targets, shows the copies in the open chat", async () => {
    h.chatService.getHistory.mockResolvedValue([msg("m1", ravi, "Price list v2", at(9))]);
    h.chatService.forwardMessages.mockResolvedValue({
      sent: 2,
      skipped: 0,
      messages: [
        { ...msg("f1", me, "Price list v2", at(12), { forwarded: true }), targetId: "u1", isGroup: false },
        { ...msg("f2", me, "Price list v2", at(12), { forwarded: true }), targetId: "g1", isGroup: true },
      ],
    });
    await openChat();
    fireEvent.click(within(await openMenu(rowOf("Price list v2"))).getByRole("menuitem", { name: "Forward" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("checkbox", { name: "Priya Patel" })).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Search chats to forward to"), { target: { value: "sales" } });
    expect(within(dialog).queryByRole("checkbox", { name: "Priya Patel" })).toBeNull();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Sales Team" }));
    fireEvent.change(within(dialog).getByLabelText("Search chats to forward to"), { target: { value: "" } });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Ravi Shah" }));
    expect(dialog.textContent).toContain("2 of 10 selected");
    fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
    await waitFor(() =>
      expect(h.chatService.forwardMessages).toHaveBeenCalledWith(["m1"], [{ id: "g1", isGroup: true }, { id: "u1", isGroup: false }]),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // The copy sent into this chat shows at once, labelled "Forwarded".
    await waitFor(() => expect(document.querySelector('[data-message-id="f1"]')).not.toBeNull());
    expect(within(document.querySelector('[data-message-id="f1"]') as HTMLElement).getByTestId("forwarded-label").textContent).toContain("Forwarded");
    expect(document.querySelector('[data-message-id="f2"]')).toBeNull();
  });

  it("from select mode: forwards only forwardable messages", async () => {
    h.chatService.getHistory.mockResolvedValue([
      msg("m1", ravi, "One", at(9)),
      msg("d1", ravi, "", at(9, 1), { deleted: { by: ravi } }),
      msg("m2", me, "Two", at(9, 2)),
    ]);
    h.chatService.forwardMessages.mockResolvedValue({ sent: 2, skipped: 0, messages: [] });
    await openChat();
    fireEvent.click(within(await openMenu(rowOf("One"))).getByRole("menuitem", { name: "Select" }));
    fireEvent.click(screen.getByTestId("deleted-message").closest("[data-message-id]")!);
    fireEvent.click(rowOf("Two"));
    const bar = screen.getByTestId("select-bar");
    expect(bar.textContent).toContain("3 selected");
    fireEvent.click(within(bar).getByLabelText("Forward selected"));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Forward 2 messages");
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Priya Patel" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
    await waitFor(() => expect(h.chatService.forwardMessages).toHaveBeenCalledWith(["m1", "m2"], [{ id: "u2", isGroup: false }]));
    await waitFor(() => expect(screen.queryByTestId("select-bar")).toBeNull());
  });
});

describe("pinned bar and starred messages", () => {
  it("shows the newest pin; click jumps to it and moves to the next pin; Unpin; live updates refetch", async () => {
    h.chatService.getHistory.mockResolvedValue([msg("m1", ravi, "Older pinned", at(9)), msg("m2", me, "Newer pinned", at(10))]);
    h.chatService.getPins.mockResolvedValue([
      msg("m2", me, "Newer pinned", at(10), { pinned: { by: ravi, at: at(12) } }),
      msg("m1", ravi, "Older pinned", at(9), { pinned: { by: me, at: at(11) } }),
    ]);
    h.chatService.pinMessage.mockResolvedValue({ messageId: "m1", pinned: false, pins: [msg("m2", me, "Newer pinned", at(10), { pinned: { by: ravi, at: at(12) } })] });
    await openChat();
    const bar = await screen.findByTestId("pinned-bar");
    expect(h.chatService.getPins).toHaveBeenCalledWith("u1", undefined);
    expect(bar.textContent).toContain("You");
    expect(bar.textContent).toContain("Newer pinned");

    fireEvent.click(within(bar).getByTitle("Go to the pinned message"));
    await waitFor(() => expect(document.querySelector('[data-message-id="m2"] .ring-2')).not.toBeNull());
    expect(bar.textContent).toContain("Older pinned");
    expect(bar.textContent).toContain("Ravi Shah");

    fireEvent.click(within(bar).getByLabelText("Unpin"));
    await waitFor(() => expect(h.chatService.pinMessage).toHaveBeenCalledWith("m1", false));
    await waitFor(() => expect(screen.getByTestId("pinned-bar").textContent).toContain("Newer pinned"));
    expect(screen.getByTestId("pinned-bar").textContent).not.toContain("Older pinned");

    h.chatService.getPins.mockResolvedValue([]);
    const calls = h.chatService.getPins.mock.calls.length;
    act(() => sock().fire("messagePinned", { messageId: "m2", conversationId: "c1", pinned: false }));
    await waitFor(() => expect(h.chatService.getPins.mock.calls.length).toBe(calls + 1));
    await waitFor(() => expect(screen.queryByTestId("pinned-bar")).toBeNull());
  });

  it("⋮ > Starred messages lists mine; clicking one closes and jumps to it", async () => {
    h.chatService.getHistory.mockResolvedValue([msg("m1", ravi, "Bank details", at(9), { starred: true }), msg("m2", me, "Other", at(10))]);
    h.chatService.getStarred.mockResolvedValue([msg("m1", ravi, "Bank details", at(9), { starred: true })]);
    await openChat();
    fireEvent.pointerDown(screen.getByLabelText("More options"), { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Starred messages" }));
    const item = await screen.findByTestId("starred-item");
    expect(h.chatService.getStarred).toHaveBeenCalledWith("u1", false);
    expect(item.textContent).toContain("Bank details");
    fireEvent.click(item);
    await waitFor(() => expect(screen.queryByTestId("starred-item")).toBeNull());
    await waitFor(() => expect(document.querySelector('[data-message-id="m1"] .ring-2')).not.toBeNull());
  });
});
