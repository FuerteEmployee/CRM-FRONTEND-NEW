// Dashboard "Team Activity" card: status chips, search, status filter,
// 30-second refresh setting. API mocked.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

const teamActivity = vi.fn();
const teamMemberActivity = vi.fn();
const teamMemberMore = vi.fn();
vi.mock("@/api/services/utility.service", () => ({
  utilityService: {
    teamActivity: () => teamActivity(),
    teamMemberActivity: (...a: any[]) => teamMemberActivity(...a),
    teamMemberMore: (...a: any[]) => teamMemberMore(...a),
  },
}));
vi.mock("@/context/PermissionContext", () => ({ usePermissionContext: () => ({ canView: () => true }) }));
vi.mock("@/components/reports/StaffWorkReportDialog", () => ({ StaffWorkReportDialog: () => null }));

import { TeamActivityCard } from "@/components/dashboard/TeamActivityCard";

const member = (name: string, status: string, extra: any = {}) => ({
  staffId: name, name, email: `${name.toLowerCase()}@t.test`, departments: [], status, checkIn: null,
  workedSeconds: 0, currentTask: null, doneToday: 0, openTasks: 0, overdueTasks: 0, lastActivity: null, ...extra,
});

const renderCard = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><TeamActivityCard /></MemoryRouter>
    </QueryClientProvider>
  );

beforeEach(() => {
  teamActivity.mockResolvedValue({
    idleMinutes: 15,
    departments: ["Sales"],
    staff: [
      member("Asha", "working", { workedSeconds: 3 * 3600 + 300, currentTask: { id: "t", name: "Fix invoice PDF" }, doneToday: 2, openTasks: 5, overdueTasks: 1, departments: ["Sales"] }),
      member("Ivan", "idle", { lastActivity: new Date(Date.now() - 25 * 60000).toISOString(), doneToday: 1 }),
      member("Zara", "not_in"),
    ],
  });
});
afterEach(() => cleanup());

describe("TeamActivityCard", () => {
  it("shows each member with status, hours, current task and counts", async () => {
    renderCard();
    const cards = await screen.findAllByTestId("team-member");
    expect(cards).toHaveLength(3);
    const asha = within(cards[0]);
    expect(asha.getByText("Asha")).toBeTruthy();
    expect(asha.getByText("Working")).toBeTruthy();
    expect(asha.getByText("▶ Fix invoice PDF")).toBeTruthy();
    expect(asha.getByText(/3h 05m/)).toBeTruthy();
    expect(screen.getByText(/Idle for 25 min/)).toBeTruthy();
    // 2 + 1 tasks done today in the summary chip
    expect(screen.getByText("tasks done today").previousSibling?.textContent).toBe("3");
  });

  it("filters by search and by clicking a status chip", async () => {
    renderCard();
    await screen.findAllByTestId("team-member");
    fireEvent.change(screen.getByLabelText("Search staff"), { target: { value: "iva" } });
    expect(screen.getAllByTestId("team-member")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Search staff"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /Not checked in/, pressed: false }));
    const left = screen.getAllByTestId("team-member");
    expect(left).toHaveLength(1);
    expect(within(left[0]).getByText("Zara")).toBeTruthy();
  });

  it("opens the side panel with activity, tasks and time; period buttons reload", async () => {
    const now = Date.now();
    teamMemberActivity.mockResolvedValue({
      range: { start: new Date(now - 3600e3).toISOString(), end: new Date(now).toISOString() },
      summary: { workedSeconds: 3600, breakSeconds: 600, taskSeconds: 1800, firstStart: null, tasksDone: 1, openTasks: 1, overdueTasks: 1 },
      timeline: [
        { at: new Date(now - 60e3).toISOString(), type: "task_done", text: "Completed task", task: "Done one" },
        { at: new Date(now - 120e3).toISOString(), type: "check_in", text: "Started work" },
      ],
      tasks: {
        done: [{ id: "d", name: "Done one", statusLabel: "Complete", duedate: null, datefinished: new Date(now).toISOString(), overdue: false, project: null }],
        open: [{ id: "o", name: "Late one", statusLabel: "Not Started", duedate: new Date(now - 864e5 * 3).toISOString(), overdue: true, project: "CRM" }],
      },
      time: { sessions: [], tasks: [{ taskId: "t", task: "Fix invoice PDF", project: null, seconds: 1800, entries: 1 }] },
    });
    renderCard();
    const cards = await screen.findAllByTestId("team-member");
    fireEvent.click(cards[0]);
    const panel = await screen.findByTestId("team-member-panel");
    expect(await within(panel).findAllByTestId("timeline-item")).toHaveLength(2);
    expect(within(panel).getByText("Done one")).toBeTruthy();
    expect(teamMemberActivity).toHaveBeenLastCalledWith("Asha", { period: "today" });
    fireEvent.click(within(panel).getByRole("button", { name: "Yesterday" }));
    expect(teamMemberActivity).toHaveBeenLastCalledWith("Asha", { period: "yesterday" });
    // Leads / Chat / Browser are not loaded until one of those tabs is opened
    expect(teamMemberMore).not.toHaveBeenCalled();
  });

  it("period presets send a date range, Clear goes back to Today, Tasks tab shows only done / worked-on", async () => {
    const now = Date.now();
    teamMemberActivity.mockResolvedValue({
      range: { start: new Date(now - 3600e3).toISOString(), end: new Date(now).toISOString() },
      summary: { workedSeconds: 0, breakSeconds: 0, taskSeconds: 0, firstStart: null, tasksDone: 1, openTasks: 1, overdueTasks: 0 },
      timeline: [],
      tasks: {
        done: [{ id: "d", name: "Done one", statusLabel: "Complete", duedate: null, datefinished: new Date(now).toISOString(), overdue: false, project: null }],
        open: [{ id: "o", name: "Untouched open task", statusLabel: "Not Started", duedate: null, overdue: false, project: null }],
      },
      time: { sessions: [], tasks: [
        { taskId: "d", task: "Done one", project: null, seconds: 600, entries: 1 },
        { taskId: "w", task: "Half way task", project: null, seconds: 1200, entries: 1 },
      ] },
    });
    renderCard();
    fireEvent.click((await screen.findAllByTestId("team-member"))[0]);
    const panel = await screen.findByTestId("team-member-panel");
    const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const today = ymd(new Date());
    const sixAgo = new Date(); sixAgo.setDate(sixAgo.getDate() - 6);

    for (const label of ["Today", "Yesterday", "7 days", "9 days", "15 days", "30 days", "3 months", "6 months", "12 months", "Custom range"]) {
      expect(within(panel).getByRole("button", { name: label })).toBeTruthy();
    }
    expect(within(panel).queryByRole("button", { name: /Clear/ })).toBeNull();
    fireEvent.click(within(panel).getByRole("button", { name: "7 days" }));
    expect(teamMemberActivity).toHaveBeenLastCalledWith("Asha", { period: "custom", fromDate: ymd(sixAgo), toDate: today });
    fireEvent.click(within(panel).getByRole("button", { name: /Clear/ }));
    expect(teamMemberActivity).toHaveBeenLastCalledWith("Asha", { period: "today" });

    const tasksTab = await within(panel).findByRole("tab", { name: /Tasks/ });
    fireEvent.mouseDown(tasksTab); fireEvent.click(tasksTab);
    expect(await within(panel).findByText("Half way task")).toBeTruthy();
    expect(within(panel).queryByText("Untouched open task")).toBeNull();
  });

  it("Leads, Chat and Browser tabs load on demand", async () => {
    teamMemberActivity.mockResolvedValue({
      range: { start: new Date().toISOString(), end: new Date().toISOString() },
      summary: { workedSeconds: 0, breakSeconds: 0, taskSeconds: 0, firstStart: null, tasksDone: 0, openTasks: 0, overdueTasks: 0 },
      timeline: [], tasks: { done: [], open: [] }, time: { sessions: [], tasks: [] },
    });
    teamMemberMore.mockResolvedValue({
      leads: {
        assignedTotal: 5,
        created: [{ id: "l1", name: "Mehta", company: "Mehta Ent", status: "Contacted", color: null, dateadded: new Date().toISOString(), lastcontact: null }],
        contacted: [], actions: [],
      },
      chat: { sent: 12, received: 7, conversations: 3 },
      browser: { totalSeconds: 2400, domains: [{ domain: "github.com", seconds: 1800, visits: 4, last: null }, { domain: "youtube.com", seconds: 600, visits: 2, last: null }] },
    });
    renderCard();
    fireEvent.click((await screen.findAllByTestId("team-member"))[0]);
    const panel = await screen.findByTestId("team-member-panel");
    const openTab = async (name: string) => {
      const t = await within(panel).findByRole("tab", { name });
      fireEvent.mouseDown(t);
      fireEvent.click(t);
    };
    await openTab("Leads");
    expect(await within(panel).findAllByTestId("lead-row")).toHaveLength(1);
    expect(teamMemberMore).toHaveBeenCalledWith("Asha", { period: "today" });
    await openTab("Chat");
    expect(await within(panel).findByText("12")).toBeTruthy();
    await openTab("Browser");
    expect(await within(panel).findAllByTestId("domain-row")).toHaveLength(2);
  });
});
