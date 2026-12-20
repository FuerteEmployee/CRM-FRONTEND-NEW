// Task view popup → "⋯" next to Task Info → Edit / Copy.
// On the Tasks page the popup gets onEdit/onCopy (opens the Edit Task / copy form);
// elsewhere (project, lead, overview) it opens the Tasks page with ?taskId=…&action=….
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const perm = vi.hoisted(() => ({ isAdmin: true, rights: [] as string[] }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("@/context/SettingsContext", () => ({ useSettings: () => ({ getSetting: (_k: string, d: any) => d, settings: {} }) }));
vi.mock("@/context/CurrencyContext", () => ({ useCurrency: () => ({ symbol: "₹" }) }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    user: { _id: "me" }, isAdmin: perm.isAdmin, isModuleEnabled: () => true,
    can: (m: string, a: string) => perm.rights.includes(`${m}:${a}`),
  }),
}));
vi.mock("@/lib/reminderSettings", () => ({ useReminderSettings: () => ({ defaultStaff: () => "", moduleOn: () => true }) }));
vi.mock("@/components/reminders/ReminderQuickFill", () => ({ ReminderQuickTimes: () => null, ReminderReadyText: () => null }));
vi.mock("@/components/tasks/TaskVoiceNotes", () => ({ TaskVoiceNotes: () => null, isAudioFile: () => false }));
vi.mock("@/components/shared/RichTextEditor", () => ({ RichTextEditor: () => <textarea aria-label="description" /> }));
vi.mock("@/api/services/task.service", () => ({ taskService: { getAll: vi.fn(), update: vi.fn() } }));
vi.mock("@/api/services/time_entry.service", () => ({ timeEntryService: { getTimeEntries: vi.fn().mockResolvedValue([]) } }));
vi.mock("@/api/services/reminder.service", () => ({ reminderService: { getReminders: vi.fn().mockResolvedValue([]) } }));
vi.mock("@/api/services/file.service", () => ({ fileService: { getFiles: vi.fn().mockResolvedValue([]) } }));
vi.mock("@/api/services/utility.service", () => ({ utilityService: {} }));

import { TaskViewModal } from "@/components/tasks/TaskViewModal";

const task = { _id: "t1", name: "Design homepage", displayStatus: 2, displayPriority: 2, isTodo: false, assignees: [], followers: [], checklists: [], comments: [] };

const Where = () => {
  const l = useLocation();
  return <output data-testid="where">{l.pathname + l.search}</output>;
};

const show = (props: any = {}, at = "/admin/projects/view/p1") => {
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route path="*" element={<><TaskViewModal isOpen onClose={onClose} task={task} staffOptions={[]} {...props} /><Where /></>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
  return { onClose };
};

// Radix DropdownMenu opens on pointerdown (jsdom has no real pointer events).
const openMenu = () => {
  const btn = screen.getByRole("button", { name: "Task actions" });
  fireEvent.pointerDown(btn, { button: 0, ctrlKey: false, pointerType: "mouse" });
};

beforeEach(() => { perm.isAdmin = true; perm.rights = []; });
afterEach(() => cleanup());

describe("Task view ⋯ menu", () => {
  it("shows Edit and Copy", async () => {
    show({ onEdit: vi.fn(), onCopy: vi.fn() });
    openMenu();
    expect(await screen.findByRole("menuitem", { name: /Edit/ })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /Copy/ })).toBeInTheDocument();
  });

  it("Edit closes the popup and opens the Edit Task form (Tasks page)", async () => {
    const onEdit = vi.fn();
    const { onClose } = show({ onEdit, onCopy: vi.fn() }, "/admin/tasks");
    openMenu();
    fireEvent.click(await screen.findByRole("menuitem", { name: /Edit/ }));
    expect(onClose).toHaveBeenCalled();
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ _id: "t1" }));
  });

  it("Copy hands the task to the copy form (Tasks page)", async () => {
    const onCopy = vi.fn();
    show({ onEdit: vi.fn(), onCopy }, "/admin/tasks");
    openMenu();
    fireEvent.click(await screen.findByRole("menuitem", { name: /Copy/ }));
    expect(onCopy).toHaveBeenCalledWith(expect.objectContaining({ _id: "t1" }));
  });

  it("outside the Tasks page: Edit opens the Tasks page with the Edit form", async () => {
    show();
    openMenu();
    fireEvent.click(await screen.findByRole("menuitem", { name: /Edit/ }));
    expect(screen.getByTestId("where")).toHaveTextContent("/admin/tasks?taskId=t1&action=edit");
  });

  it("staff portal keeps the /staff prefix (Copy)", async () => {
    show({}, "/staff/projects/view/p1");
    openMenu();
    fireEvent.click(await screen.findByRole("menuitem", { name: /Copy/ }));
    expect(screen.getByTestId("where")).toHaveTextContent("/staff/tasks?taskId=t1&action=copy");
  });

  it("only the allowed options: Edit right without Create right → no Copy", async () => {
    perm.isAdmin = false;
    perm.rights = ["Tasks:Edit"];
    show({ onEdit: vi.fn(), onCopy: vi.fn() });
    openMenu();
    expect(await screen.findByRole("menuitem", { name: /Edit/ })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Copy/ })).toBeNull();
  });

  it("opening with no task first, then a task, does not crash (hooks stay in order)", () => {
    const wrap = (t: any) => (
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter><TaskViewModal isOpen onClose={() => {}} task={t} staffOptions={[]} /></MemoryRouter>
      </QueryClientProvider>
    );
    const { rerender } = render(wrap(null));
    rerender(wrap(task));
    expect(screen.getByText("Task Info")).toBeInTheDocument();
  });

  it("shows the project the task belongs to and opens it", () => {
    const { onClose } = show({ task: { ...task, rel_type: "project", rel_id: "p9", rel_name: "Website Revamp" } }, "/staff/tasks");
    expect(screen.getByTestId("task-related")).toHaveTextContent("Project:Website Revamp");
    fireEvent.click(screen.getByRole("button", { name: "Website Revamp" }));
    expect(onClose).toHaveBeenCalled();
    expect(screen.getByTestId("where")).toHaveTextContent("/staff/projects/view/p9");
  });

  it("shows how a recurring task repeats", () => {
    show({ task: { ...task, repeat_every: "custom", repeat_every_custom: 3, repeat_type_custom: "day", cycles: 5, total_cycles: 2, next_recurring_date: "2026-12-20T00:00:00.000Z" } });
    expect(screen.getByTestId("task-repeat")).toHaveTextContent("Every 3 Day(s) · next 20 Dec · 2 / 5 done");
  });

  it("no Related To row for a task without a project/customer/lead", () => {
    show();
    expect(screen.queryByTestId("task-related")).toBeNull();
  });

  it("no Edit and no Create right → no ⋯ button at all", () => {
    perm.isAdmin = false;
    show({ onEdit: vi.fn(), onCopy: vi.fn() });
    expect(screen.queryByRole("button", { name: "Task actions" })).toBeNull();
  });
});
