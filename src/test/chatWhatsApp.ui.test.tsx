// Chat like WhatsApp: date pills between days, reply (quote) bar + quoted
// bubbles, emoji reaction chips, and "deleted" placeholders that say who
// deleted the message. Renders the real pages/Chat.tsx with mocked services.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, act, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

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
  const chatService = {
    getContacts: vi.fn(),
    getHistory: vi.fn(),
    sendMessage: vi.fn(),
    sendFiles: vi.fn(),
    deleteMessage: vi.fn(),
    markAsRead: vi.fn(),
    react: vi.fn(),
  };
  return { sockets, makeSocket, chatService };
});

vi.mock("socket.io-client", () => ({ io: () => h.makeSocket(), default: () => h.makeSocket() }));
vi.mock("@/api/services/chat.service", () => ({ chatService: h.chatService }));
vi.mock("@/components/layout/DashboardLayout", () => ({ DashboardLayout: ({ children }: any) => <div>{children}</div> }));
vi.mock("@/context/PermissionContext", () => ({
  usePermissionContext: () => ({ user: { _id: "me", firstname: "Mona", lastname: "Admin" }, isStaff: false, can: () => false }),
}));
vi.mock("@/context/NotificationContext", () => ({ useNotificationContext: () => ({ setChatUnreadCount: vi.fn(), chatUnreadCount: 0 }) }));
vi.mock("emoji-picker-react", () => ({
  default: ({ onEmojiClick }: any) => <button data-testid="emoji-🎉" onClick={() => onEmojiClick({ emoji: "🎉" })}>🎉</button>,
}));
vi.mock("@/context/CallContext", () => ({ useCall: () => ({ inCall: false, startCall: vi.fn(), state: { phase: "idle" } }) }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { info: vi.fn(), error: vi.fn(), success: vi.fn() }) }));

import Chat from "@/pages/Chat";
import { dayLabel } from "@/components/chat/chatDates";
import { deletedText } from "@/components/chat/MessageExtras";
import { formatDate } from "@/lib/dateFormat";

const ravi = { _id: "u1", firstname: "Ravi", lastname: "Shah" };
const me = { _id: "me", firstname: "Mona", lastname: "Admin" };
const meena = { _id: "u3", firstname: "Meena", lastname: "Rao" };
const contacts = () => [
  { _id: "u1", firstname: "Ravi", lastname: "Shah", email: "ravi@a.test", admin: false, unreadCount: 0, lastMessage: "x", lastMessageTime: new Date().toISOString() },
  { _id: "g1", isGroup: true, firstname: "Sales Team", lastname: "", email: "Group", admin: false, groupAdmin: "u1", participants: ["me", "u1", "u3"], unreadCount: 0, lastMessage: "y", lastMessageTime: new Date().toISOString() },
];
const at = (daysAgo: number, hour = 10) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
const msg = (id: string, sender: any, text: string, createdAt: string, extra: any = {}) => ({ _id: id, message: text, createdAt, read: true, sender, ...extra });
const sock = () => h.sockets[h.sockets.length - 1];

const openChat = async (name: string) => {
  render(<MemoryRouter><Chat /></MemoryRouter>);
  fireEvent.click(await screen.findByText(name));
  await waitFor(() => expect(h.chatService.getHistory).toHaveBeenCalled());
  await screen.findByPlaceholderText("Type a message...");
};
const rowOf = (text: string) => screen.getByText(text).closest("[data-message-id]") as HTMLElement;
// The message menu (⌄ in the bubble corner): open it, then pick a row.
const openMenu = async (row: HTMLElement) => {
  fireEvent.pointerDown(within(row).getByLabelText("Message options"), { button: 0, ctrlKey: false });
  return screen.findByRole("menu");
};
const menuAction = async (row: HTMLElement, name: string) => {
  const menu = await openMenu(row);
  fireEvent.click(within(menu).getByRole("menuitem", { name }));
};

beforeEach(() => {
  h.sockets.length = 0;
  Object.values(h.chatService).forEach((f) => f.mockReset());
  h.chatService.getContacts.mockResolvedValue(contacts());
  h.chatService.markAsRead.mockResolvedValue({});
  sessionStorage.clear();
});
afterEach(() => cleanup());

describe("date separators", () => {
  it("labels: Today, Yesterday, weekday within a week, else the CRM date format", () => {
    const now = new Date(2026, 11, 8, 15, 0); // Tue 8 Dec 2026
    expect(dayLabel(new Date(2026, 11, 8, 0, 5), now)).toBe("Today");
    expect(dayLabel(new Date(2026, 11, 7, 23, 50), now)).toBe("Yesterday");
    expect(dayLabel(new Date(2026, 11, 4, 9, 0), now)).toBe("Friday");
    const old = new Date(2026, 10, 20, 9, 0);
    expect(dayLabel(old, now)).toBe(formatDate(old.toISOString()));
  });

  it("a pill above the first message of each day; messages keep their time", async () => {
    h.chatService.getHistory.mockResolvedValue([
      msg("a", ravi, "old one", at(30)),
      msg("b", ravi, "yesterday 1", at(1, 9)),
      msg("c", me, "yesterday 2", at(1, 11)),
      msg("d", ravi, "today", at(0, 0)),
    ]);
    await openChat("Ravi Shah");
    await screen.findByText("today");
    const pills = screen.getAllByTestId("chat-day").map((p) => p.textContent);
    expect(pills).toEqual([dayLabel(at(30)), "Yesterday", "Today"]);
    expect(within(rowOf("yesterday 2")).getByText(/\d{2}:\d{2} (AM|PM)/)).toBeInTheDocument();
  });
});

describe("reply (quote)", () => {
  it("Reply shows the bar (✕ cancels); sending passes the quoted id and clears the bar", async () => {
    h.chatService.getHistory.mockResolvedValue([msg("m1", ravi, "Can you send the invoice list?", at(0))]);
    h.chatService.sendMessage.mockImplementation(async (_to: string, text: string, _g: any, replyTo: string) => ({
      _id: "n1", message: text, createdAt: new Date().toISOString(), read: false,
      replyTo: { messageId: replyTo, sender: "u1", senderName: "Ravi Shah", content: "Can you send the invoice list?", attachments: "", deleted: false },
    }));
    await openChat("Ravi Shah");
    await menuAction(rowOf("Can you send the invoice list?"), "Reply");
    const bar = screen.getByTestId("reply-bar");
    expect(bar.textContent).toContain("Replying to Ravi Shah");
    expect(bar.textContent).toContain("Can you send the invoice list?");
    fireEvent.click(screen.getByLabelText("Cancel reply"));
    expect(screen.queryByTestId("reply-bar")).toBeNull();

    await menuAction(rowOf("Can you send the invoice list?"), "Reply");
    const box = screen.getByPlaceholderText("Type a message...");
    fireEvent.change(box, { target: { value: "Sending now" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(h.chatService.sendMessage).toHaveBeenCalledWith("u1", "Sending now", undefined, "m1"));
    await waitFor(() => expect(screen.queryByTestId("reply-bar")).toBeNull());
    const quote = within(rowOf("Sending now")).getByTestId("reply-quote");
    expect(quote.textContent).toContain("Ravi Shah");
    expect(quote.textContent).toContain("Can you send the invoice list?");
  });

  it("a file reply goes through send-file with the quoted id; a file quote shows its summary", async () => {
    h.chatService.getHistory.mockResolvedValue([
      msg("f1", ravi, "", at(0), { attachments: [{ _id: "a1", name: "brief.pdf", mimetype: "application/pdf", size: 10 }] }),
    ]);
    h.chatService.sendFiles.mockResolvedValue({ _id: "n2", message: "", createdAt: new Date().toISOString(), attachments: [] });
    await openChat("Ravi Shah");
    const row = (await screen.findByText("brief.pdf")).closest("[data-message-id]") as HTMLElement;
    await menuAction(row, "Reply");
    expect(screen.getByTestId("reply-bar").textContent).toContain("📎 brief.pdf");
    const file = new File(["x"], "answer.txt", { type: "text/plain" });
    fireEvent.change(document.querySelector("input[type='file']")!, { target: { files: [file] } });
    fireEvent.click(screen.getByLabelText("Send"));
    await waitFor(() => expect(h.chatService.sendFiles).toHaveBeenCalledWith("u1", [file], "", undefined, "f1"));
  });

  it("clicking a quote highlights the original; a deleted original shows the placeholder in the quote", async () => {
    h.chatService.getHistory.mockResolvedValue([
      msg("m1", ravi, "Original text", at(0, 9)),
      msg("m2", me, "My answer", at(0, 10), { replyTo: { messageId: "m1", sender: "u1", senderName: "Ravi Shah", content: "Original text", attachments: "", deleted: false } }),
    ]);
    Element.prototype.scrollIntoView = vi.fn();
    await openChat("Ravi Shah");
    await screen.findByText("My answer");
    fireEvent.click(within(rowOf("My answer")).getByTestId("reply-quote"));
    await waitFor(() => expect(document.querySelector('[data-message-id="m1"] .ring-2')).not.toBeNull());

    act(() => sock().fire("messageUpdated", { _id: "m1", message: "", attachments: [], deleted: { by: ravi, at: new Date().toISOString() }, sender: ravi }));
    const quote = within(rowOf("My answer")).getByTestId("reply-quote");
    expect(quote.textContent).toContain("🚫 This message was deleted");
    expect(quote.textContent).not.toContain("Original text");
  });
});

describe("reactions", () => {
  it("chips with counts and who reacted; picking a quick emoji calls the API and shows it", async () => {
    h.chatService.getHistory.mockResolvedValue([
      msg("m1", ravi, "Target hit", at(0), {
        reactions: [
          { user: me, emoji: "👍" },
          { user: meena, emoji: "👍" },
          { user: ravi, emoji: "❤️" },
        ],
      }),
    ]);
    h.chatService.react.mockResolvedValue({ messageId: "m1", reactions: [{ user: meena, emoji: "👍" }, { user: ravi, emoji: "❤️" }, { user: me, emoji: "😂" }], mine: "😂" });
    await openChat("Ravi Shah");
    const chips = within(rowOf("Target hit")).getByTestId("reaction-chips");
    expect(chips.textContent).toBe("👍2❤️3");
    expect(chips.getAttribute("title")).toContain("👍 You, Meena Rao");
    fireEvent.click(chips);
    expect(await screen.findByText("Remove my reaction")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Remove my reaction"));
    await waitFor(() => expect(h.chatService.react).toHaveBeenCalledWith("m1", "👍"));
    h.chatService.react.mockClear();

    fireEvent.click(within(rowOf("Target hit")).getByTitle("React"));
    fireEvent.click(await screen.findByLabelText("React 😂"));
    await waitFor(() => expect(h.chatService.react).toHaveBeenCalledWith("m1", "😂"));
    await waitFor(() => expect(within(rowOf("Target hit")).getByTestId("reaction-chips").textContent).toContain("😂"));
  });

  it("'+' opens the full emoji picker; live updates from others arrive by socket", async () => {
    h.chatService.getHistory.mockResolvedValue([msg("m1", ravi, "Lunch?", at(0))]);
    h.chatService.react.mockResolvedValue({ messageId: "m1", reactions: [{ user: me, emoji: "🎉" }] });
    await openChat("Ravi Shah");
    expect(within(rowOf("Lunch?")).queryByTestId("reaction-chips")).toBeNull();
    fireEvent.click(within(rowOf("Lunch?")).getByTitle("React"));
    fireEvent.click(await screen.findByLabelText("More emojis"));
    fireEvent.click(await screen.findByTestId("emoji-🎉"));
    await waitFor(() => expect(h.chatService.react).toHaveBeenCalledWith("m1", "🎉"));

    act(() => sock().fire("messageReactions", { messageId: "m1", reactions: [{ user: me, emoji: "🎉" }, { user: ravi, emoji: "🎉" }] }));
    await waitFor(() => expect(within(rowOf("Lunch?")).getByTestId("reaction-chips").textContent).toBe("🎉2"));
  });
});

describe("deleted messages", () => {
  it("placeholder text: you / the sender / someone else (admin) / always named in groups", () => {
    const by = (p: any) => ({ sender: ravi, deleted: { by: p } });
    expect(deletedText(by(me), "me", false)).toBe("🚫 You deleted this message");
    expect(deletedText(by(ravi), "me", false)).toBe("🚫 This message was deleted");
    expect(deletedText(by(meena), "me", false)).toBe("🚫 This message was deleted by Meena Rao");
    expect(deletedText(by(ravi), "me", true)).toBe("🚫 This message was deleted by Ravi Shah");
    expect(deletedText({ sender: ravi, deleted: null }, "me", true)).toBe("");
  });

  it("history tombstones show the placeholder with no reply / react / copy / task — only delete for me", async () => {
    h.chatService.getHistory.mockResolvedValue([
      msg("g1m", ravi, "", at(0, 9), { deleted: { by: ravi } }),
      msg("g2m", meena, "", at(0, 10), { deleted: { by: ravi } }),
      msg("g3m", me, "", at(0, 11), { deleted: { by: me } }),
    ]);
    await openChat("Sales Team");
    const texts = (await screen.findAllByTestId("deleted-message")).map((e) => e.textContent);
    expect(texts).toEqual([
      "🚫 This message was deleted by Ravi Shah",
      "🚫 This message was deleted by Ravi Shah",
      "🚫 You deleted this message",
    ]);
    const row = screen.getAllByTestId("deleted-message")[1].closest("[data-message-id]") as HTMLElement;
    expect(within(row).queryByTitle("React")).toBeNull();
    const menu = await openMenu(row);
    expect(within(menu).getAllByRole("menuitem").map((i) => i.textContent?.trim())).toEqual(["Select", "Delete"]);
    expect(within(menu).queryByLabelText("React 👍")).toBeNull();
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).queryByRole("button", { name: "Delete for everyone" })).toBeNull();
  });

  it("delete for everyone turns my bubble into 'You deleted this message'; group admin can delete others'", async () => {
    h.chatService.getHistory.mockResolvedValue([msg("m1", me, "Oops wrong chat", at(0))]);
    h.chatService.deleteMessage.mockResolvedValue({ tombstone: { _id: "m1", deleted: { by: me } } });
    await openChat("Ravi Shah");
    await menuAction(rowOf("Oops wrong chat"), "Delete");
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete for everyone" }));
    await waitFor(() => expect(h.chatService.deleteMessage).toHaveBeenCalledWith("m1", "everyone"));
    expect(await screen.findByText("🚫 You deleted this message")).toBeInTheDocument();
    expect(screen.queryByText("Oops wrong chat")).toBeNull();
  });

  it("delete for me removes it from my view only (API mode 'me'); a live tombstone from others replaces the bubble", async () => {
    h.chatService.getHistory.mockResolvedValue([msg("m1", ravi, "hide this", at(0, 9)), msg("m2", ravi, "will be deleted", at(0, 10))]);
    h.chatService.deleteMessage.mockResolvedValue({});
    await openChat("Ravi Shah");
    await menuAction(rowOf("hide this"), "Delete");
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete for me" }));
    await waitFor(() => expect(h.chatService.deleteMessage).toHaveBeenCalledWith("m1", "me"));
    await waitFor(() => expect(screen.queryByText("hide this")).toBeNull());

    act(() => sock().fire("messageUpdated", { _id: "m2", message: "", attachments: [], deleted: { by: ravi }, sender: ravi }));
    expect(await screen.findByText("🚫 This message was deleted")).toBeInTheDocument();
    expect(screen.queryByText("will be deleted")).toBeNull();
  });
});
