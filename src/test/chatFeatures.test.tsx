// Chat: 🎤 voice typing, drag & drop / paste files, clickable links, message → Create Task.
// Real pages/Chat.tsx with mocked services and socket. No network.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, act, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const h = vi.hoisted(() => {
  const state = { canCreateTask: true };
  const chatService = {
    getContacts: vi.fn(),
    getHistory: vi.fn(),
    sendMessage: vi.fn(),
    markAsRead: vi.fn(),
    messageToTask: vi.fn(),
  };
  const projectService = { createTask: vi.fn(), getAll: vi.fn(async () => []) };
  const recognitions: any[] = [];
  return { state, chatService, projectService, recognitions };
});

vi.mock("socket.io-client", () => {
  const s: any = { on: () => s, off: () => s, emit: () => s, disconnect: () => {} };
  return { io: () => s, default: () => s };
});
vi.mock("@/api/services/chat.service", () => ({ chatService: h.chatService }));
vi.mock("@/api/services/project.service", () => ({ projectService: h.projectService }));
vi.mock("@/api/services/staff.service", () => ({
  staffService: { getAssignable: vi.fn(async () => [
    { _id: "u1", firstname: "Ravi", lastname: "Shah", active: true },
    { _id: "me", firstname: "Mona", lastname: "Admin", active: true },
  ]) },
}));
vi.mock("@/api/services/customer.service", () => ({ customerService: { getAll: vi.fn(async () => []) } }));
vi.mock("@/components/layout/DashboardLayout", () => ({ DashboardLayout: ({ children }: any) => <div>{children}</div> }));
vi.mock("@/context/PermissionContext", () => ({
  usePermissionContext: () => ({
    user: { _id: "me", firstname: "Mona", lastname: "Admin", email: "mona@a.test" },
    isAdmin: false,
    isStaff: true,
    can: (m: string, c: string) => h.state.canCreateTask && m === "Tasks" && c === "Create",
  }),
}));
vi.mock("@/context/NotificationContext", () => ({ useNotificationContext: () => ({ setChatUnreadCount: vi.fn(), chatUnreadCount: 0 }) }));
vi.mock("emoji-picker-react", () => ({ default: () => null }));
vi.mock("@/context/CallContext", () => ({ useCall: () => ({ inCall: false, startCall: vi.fn(), state: { phase: "idle" } }) }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { info: vi.fn(), error: vi.fn(), success: vi.fn() }) }));

import Chat from "@/pages/Chat";
import { linkifyParts, LinkifiedText } from "@/components/chat/LinkifiedText";
import { plainToHtml, taskNameFrom } from "@/components/chat/ChatTaskDialog";

const T1 = "2026-12-04T09:05:00.000Z";
const history = () => [
  {
    _id: "m1",
    message: "Please fix the banner\nsee https://acme.com/home. and mail ops@acme.com",
    createdAt: T1,
    read: true,
    sender: { _id: "u1", firstname: "Ravi", lastname: "Shah" },
    attachments: [{ _id: "a1", name: "brief.pdf", mimetype: "application/pdf", size: 10 }],
  },
  { _id: "n1", kind: "task", task: { taskId: "t9", name: "Old task" }, message: "📋 Task created: Old task", createdAt: T1, read: true, sender: { _id: "u1", firstname: "Ravi", lastname: "Shah" } },
];

class FakeRecognition {
  lang = "";
  continuous = false;
  interimResults = false;
  onresult: any;
  onend: any;
  onerror: any;
  addEventListener() {}
  start() { h.recognitions.push(this); }
  stop() { this.onend?.(); }
  abort() {}
}

const renderChat = async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/staff/chat"]}>
        <Routes>
          <Route path="/staff/chat" element={<Chat />} />
          <Route path="/staff/tasks" element={<div data-testid="tasks-page">tasks</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText("Ravi Shah");
};
const openRavi = async () => {
  fireEvent.click(screen.getByText("Ravi Shah"));
  await screen.findByPlaceholderText("Type a message...");
  await screen.findByText(/Please fix the banner/);
};
const fileDrag = (files: File[]) => ({ dataTransfer: { types: ["Files"], files, dropEffect: "" } });

beforeEach(() => {
  h.state.canCreateTask = true;
  h.recognitions.length = 0;
  Object.values(h.chatService).forEach((f) => f.mockReset());
  h.projectService.createTask.mockReset();
  h.chatService.getContacts.mockResolvedValue([
    { _id: "u1", firstname: "Ravi", lastname: "Shah", email: "ravi@a.test", admin: false, unreadCount: 0, lastMessage: "Hi", lastMessageTime: T1 },
  ]);
  h.chatService.getHistory.mockResolvedValue(history());
  h.chatService.markAsRead.mockResolvedValue({});
  localStorage.clear();
  (window as any).webkitSpeechRecognition = FakeRecognition;
});
afterEach(() => {
  cleanup();
  delete (window as any).webkitSpeechRecognition;
});

describe("links in messages", () => {
  it("finds web addresses, e-mails and phone numbers, leaving other numbers alone", () => {
    const parts = linkifyParts("Site www.acme.com, docs https://acme.com/a?b=1). Mail ops@acme.com. Call +91 98765 43210 on 2026-12-04, INV-2026-00012345 ₹1,20,000");
    const links = parts.filter((p) => p.type !== "text");
    expect(links).toEqual([
      { type: "url", text: "www.acme.com", href: "https://www.acme.com" },
      { type: "url", text: "https://acme.com/a?b=1", href: "https://acme.com/a?b=1" },
      { type: "email", text: "ops@acme.com", href: "mailto:ops@acme.com" },
      { type: "phone", text: "+91 98765 43210", href: "tel:+919876543210" },
    ]);
    // Nothing is lost: the parts join back into the original text.
    expect(parts.map((p) => p.text).join("")).toBe("Site www.acme.com, docs https://acme.com/a?b=1). Mail ops@acme.com. Call +91 98765 43210 on 2026-12-04, INV-2026-00012345 ₹1,20,000");
  });

  it("opens web links in a new tab and never renders message HTML", () => {
    render(<LinkifiedText text={'<b>x</b> javascript:alert(1) see https://acme.com'} />);
    const a = screen.getByRole("link", { name: "https://acme.com" });
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(document.querySelector("b")).toBeNull();
  });
});

describe("Create Task helpers", () => {
  it("task name = first line, description = escaped HTML", () => {
    expect(taskNameFrom("\n  Fix banner  \nmore")).toBe("Fix banner");
    expect(taskNameFrom("")).toBe("Task from chat");
    expect(taskNameFrom("x".repeat(200))).toHaveLength(120);
    expect(plainToHtml("a <script>\nb\n\nc & d")).toBe("<p>a &lt;script&gt;<br>b</p><p>c &amp; d</p>");
  });
});

describe("Chat page", () => {
  it("shows clickable links inside a message bubble", async () => {
    await renderChat();
    await openRavi();
    expect(screen.getByRole("link", { name: "https://acme.com/home" }).getAttribute("target")).toBe("_blank");
    expect(screen.getByRole("link", { name: "ops@acme.com" }).getAttribute("href")).toBe("mailto:ops@acme.com");
  });

  it("files dropped on the chat search box are attached to the message", async () => {
    await renderChat();
    await openRavi();
    const search = screen.getByPlaceholderText("Search contacts...");
    const file = new File(["x"], "plan.pdf", { type: "application/pdf" });
    fireEvent.dragEnter(search, fileDrag([file]));
    expect(screen.getByTestId("chat-drop-overlay").textContent).toContain("Drop files to send to Ravi Shah");
    fireEvent.drop(search, fileDrag([file]));
    expect(screen.queryByTestId("chat-drop-overlay")).toBeNull();
    expect(screen.getByText("plan.pdf")).toBeTruthy();
    expect(screen.getByPlaceholderText("Add a caption (optional)...")).toBeTruthy();
  });

  it("a drop with no chat open attaches nothing", async () => {
    await renderChat();
    const file = new File(["x"], "plan.pdf");
    fireEvent.dragEnter(screen.getByPlaceholderText("Search contacts..."), fileDrag([file]));
    expect(screen.getByTestId("chat-drop-overlay").textContent).toContain("Open a chat first");
    fireEvent.drop(screen.getByPlaceholderText("Search contacts..."), fileDrag([file]));
    expect(screen.queryByText("plan.pdf")).toBeNull();
  });

  it("Ctrl+V of a screenshot attaches it with a readable name", async () => {
    await renderChat();
    await openRavi();
    const shot = new File(["png"], "image.png", { type: "image/png" });
    fireEvent.paste(screen.getByPlaceholderText("Type a message..."), { clipboardData: { files: [shot] } });
    expect(await screen.findByText(/^screenshot-\d{8}-\d{6}\.png$/)).toBeTruthy();
  });

  it("🎤 types spoken words into the box in the chosen language, without sending", async () => {
    localStorage.setItem("chatVoiceLang", "gu-IN");
    await renderChat();
    await openRavi();
    const box = screen.getByPlaceholderText("Type a message...") as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "Hi" } });
    fireEvent.click(screen.getByTitle("Voice typing (ગુજરાતી (Gujarati))"));
    await waitFor(() => expect(h.recognitions).toHaveLength(1));
    expect(h.recognitions[0].lang).toBe("gu-IN");
    act(() => {
      h.recognitions[0].onresult({ resultIndex: 0, results: [Object.assign([{ transcript: "કેમ છો" }], { isFinal: true })] });
    });
    expect(box.value).toBe("Hi કેમ છો");
    expect(h.chatService.sendMessage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTitle("Stop voice typing"));
    expect(screen.getByTitle("Voice typing (ગુજરાતી (Gujarati))")).toBeTruthy();
  });

  it("Create Task: prefilled form, saves the task, links the message, shows the note", async () => {
    h.projectService.createTask.mockResolvedValue({ _id: "t1", name: "Please fix the banner" });
    h.chatService.messageToTask.mockResolvedValue({
      filesCopied: 1,
      note: { _id: "n2", kind: "task", task: { taskId: "t1", name: "Please fix the banner" }, message: "📋 Task created: Please fix the banner", createdAt: T1 },
    });
    await renderChat();
    await openRavi();
    const row = screen.getByText(/Please fix the banner/).closest("[data-message-id]") as HTMLElement;
    fireEvent.pointerDown(within(row).getByLabelText("Message options"), { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Create Task" }));
    const name = (await screen.findByLabelText(/Task name/)) as HTMLInputElement;
    expect(name.value).toBe("Please fix the banner");
    expect((screen.getByLabelText("Description") as HTMLTextAreaElement).value).toContain("From chat with Ravi Shah, message by Ravi Shah");
    expect(screen.getByText(/Attach the message's file to the task/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Create Task" }));
    await waitFor(() => expect(h.chatService.messageToTask).toHaveBeenCalledWith("m1", "t1", { copyFiles: true, postNote: true }));
    const payload = h.projectService.createTask.mock.calls[0][0];
    expect(payload).toMatchObject({ name: "Please fix the banner", assignees: ["u1"], priority: 2, category: "To-Do" });
    expect(payload.description.startsWith("<p>Please fix the banner<br>see https://acme.com/home.")).toBe(true);

    // The note appears in the chat; its link opens the task.
    const link = await screen.findByRole("button", { name: "Please fix the banner" });
    fireEvent.click(link);
    expect(await screen.findByTestId("tasks-page")).toBeTruthy();
  });

  it("Create Group: search staff by name or e-mail; ticks stay while searching", async () => {
    h.chatService.getContacts.mockResolvedValue([
      { _id: "u1", firstname: "Ravi", lastname: "Shah", email: "ravi@a.test", admin: false, unreadCount: 0, lastMessage: "Hi", lastMessageTime: T1 },
      { _id: "u2", firstname: "Priya", lastname: "Patel", email: "priya@a.test", admin: false, unreadCount: 0 },
      { _id: "g1", isGroup: true, firstname: "Sales Team", lastname: "", email: "Group", admin: false, unreadCount: 0 },
    ]);
    await renderChat();
    fireEvent.click(screen.getByRole("button", { name: "Create Group" }));
    const dlg = await screen.findByRole("dialog");
    const search = screen.getByLabelText("Search staff");
    fireEvent.click(screen.getByLabelText("Ravi Shah"));
    expect(dlg.textContent).toContain("1 selected");

    fireEvent.change(search, { target: { value: "PRIYA@" } });
    expect(screen.queryByLabelText("Ravi Shah")).toBeNull();
    expect(screen.getByLabelText("Priya Patel")).toBeTruthy();
    expect(dlg.textContent).not.toContain("Sales Team");

    fireEvent.change(search, { target: { value: "zzz" } });
    expect(dlg.textContent).toContain('No staff match "zzz".');

    fireEvent.change(search, { target: { value: "" } });
    expect((screen.getByLabelText("Ravi Shah") as HTMLButtonElement).getAttribute("data-state")).toBe("checked");
  });

  it("Add Member: search staff not yet in the group by name or e-mail", async () => {
    h.chatService.getContacts.mockResolvedValue([
      { _id: "u1", firstname: "Ravi", lastname: "Shah", email: "ravi@a.test", admin: false, unreadCount: 0, lastMessage: "Hi", lastMessageTime: T1 },
      { _id: "u2", firstname: "Priya", lastname: "Patel", email: "priya@a.test", admin: false, unreadCount: 0 },
      { _id: "u3", firstname: "Karan", lastname: "Mehta", email: "karan@a.test", admin: false, unreadCount: 0 },
      { _id: "g1", isGroup: true, firstname: "Sales Team", lastname: "", email: "Group", admin: false, groupAdmin: "me", participants: ["me", "u1"], unreadCount: 0 },
    ]);
    h.chatService.getHistory.mockResolvedValue([]);
    await renderChat();
    fireEvent.click(screen.getByText("Sales Team"));
    fireEvent.click(await screen.findByTitle("Add Member"));
    const dlg = await screen.findByRole("dialog");
    // Ravi is already in the group.
    expect(dlg.textContent).not.toContain("Ravi Shah");
    expect(dlg.textContent).toContain("Priya Patel");
    expect(dlg.textContent).toContain("Karan Mehta");

    const search = screen.getByLabelText("Search staff to add");
    fireEvent.change(search, { target: { value: "karan@" } });
    expect(dlg.textContent).toContain("Karan Mehta");
    expect(dlg.textContent).not.toContain("Priya Patel");

    fireEvent.change(search, { target: { value: "ravi" } });
    expect(dlg.textContent).toContain('No staff match "ravi".');
  });

  it("no Tasks > Create permission: no Create Task button", async () => {
    h.state.canCreateTask = false;
    await renderChat();
    await openRavi();
    const row = screen.getByText(/Please fix the banner/).closest("[data-message-id]") as HTMLElement;
    fireEvent.pointerDown(within(row).getByLabelText("Message options"), { button: 0, ctrlKey: false });
    await screen.findByRole("menu");
    expect(screen.queryByRole("menuitem", { name: "Create Task" })).toBeNull();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    // Task notes still show for everyone.
    expect(screen.getByRole("button", { name: "Old task" })).toBeTruthy();
  });
});
