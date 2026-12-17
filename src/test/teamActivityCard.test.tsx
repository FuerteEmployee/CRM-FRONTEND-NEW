// Dashboard "Team Activity" card: status chips, search, status filter,
// 30-second refresh setting. API mocked.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

const teamActivity = vi.fn();
vi.mock("@/api/services/utility.service", () => ({ utilityService: { teamActivity: () => teamActivity() } }));
vi.mock("@/components/reports/StaffWorkReportDialog", () => ({
  StaffWorkReportDialog: ({ open, staffName }: any) => (open ? <div data-testid="report">{staffName}</div> : null),
}));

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

  it("opens the staff report when a member is clicked", async () => {
    renderCard();
    const cards = await screen.findAllByTestId("team-member");
    fireEvent.click(cards[0]);
    expect(screen.getByTestId("report").textContent).toBe("Asha");
  });
});
