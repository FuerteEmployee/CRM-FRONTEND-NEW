// Table header arrow sort on the list pages that load their whole list in the
// browser (Goals, Meetings, Expenses, Support): the arrow sorts the WHOLE
// filtered list before the page is cut, export follows the same order, and
// each column sorts by what it shows.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import React from "react";

const goalService = vi.hoisted(() => ({
  getGoals: vi.fn(), getGoalOptions: vi.fn(), getGoalById: vi.fn(), createGoal: vi.fn(), updateGoal: vi.fn(), deleteGoal: vi.fn(),
}));
const meetingService = vi.hoisted(() => ({
  getMeetings: vi.fn(), createMeeting: vi.fn(), updateMeeting: vi.fn(), deleteMeeting: vi.fn(), importMeetings: vi.fn(),
  summarizeMeeting: vi.fn(), scribeTurn: vi.fn(), scribeDiagnostic: vi.fn(), setRecordingConsent: vi.fn(),
  uploadRecording: vi.fn(), getRecordingUrl: vi.fn(), deleteRecording: vi.fn(), getMeeting: vi.fn(),
}));
const exportProps = vi.hoisted(() => ({ last: null as any }));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/goal.service", () => ({ goalService }));
vi.mock("@/api/services/meeting.service", () => ({ meetingService }));
vi.mock("@/api/services/staff.service", () => ({ staffService: { getAll: vi.fn(async () => []) } }));
vi.mock("@/hrms/services/hrmsbranchService", () => ({ hrmsbranchService: { getAll: vi.fn(async () => ({ data: [] })) } }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/layout/DashboardLayout", () => ({ DashboardLayout: ({ children }: any) => <div>{children}</div> }));
vi.mock("@/components/ui/export-button", () => ({
  ExportButton: (p: any) => { exportProps.last = p; return <button>Export</button>; },
}));
vi.mock("react-speech-recognition", () => ({
  default: { startListening: vi.fn(), stopListening: vi.fn(), browserSupportsSpeechRecognition: () => false },
  useSpeechRecognition: () => ({ finalTranscript: "", listening: false, resetTranscript: vi.fn(), browserSupportsSpeechRecognition: false }),
}));
vi.mock("@/lib/speechControl", () => ({ startListening: vi.fn(async () => {}), stopListening: vi.fn(async () => {}) }));
vi.mock("@/lib/dictation", async (importOriginal) => ({ ...(await importOriginal<any>()), onDictationBusyChange: () => () => {} }));
vi.mock("@/context/SettingsContext", () => ({ useSettings: () => ({ getSetting: (_k: string, d: any) => d }) }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    user: { _id: "u1", email: "admin@crm-test.local", admin: true },
    isAdmin: true,
    isModuleEnabled: () => true,
    can: () => true,
    canView: () => true,
    permissions: {},
  }),
}));

import Goals from "@/pages/Goals";
import Meetings from "@/pages/Meetings";
import { expenseSortValue } from "@/pages/Expenses";
import { ticketSortValue } from "@/pages/Support";
import { sortRows } from "@/lib/tableSort";

const renderAt = (url: string, el: React.ReactNode) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>{el}</MemoryRouter>
    </QueryClientProvider>,
  );
};
const header = (name: RegExp) => screen.getByRole("button", { name });
const arrowOf = (name: RegExp) => header(name).querySelector("[data-sort-arrow]")?.getAttribute("data-sort-arrow");

beforeEach(() => { vi.clearAllMocks(); exportProps.last = null; });
afterEach(cleanup);

describe("Goals list arrows", () => {
  const mkGoals = (n: number) => Array.from({ length: n }, (_, i) => ({
    _id: `g${i + 1}`, subject: `Goal ${i + 1}`, goal_type: "total_income",
    staff_member: { firstname: "Pick", lastname: "One" }, achievement: String((i + 1) * 100),
    start_date: "2026-11-01T00:00:00.000Z", end_date: "2026-12-31T00:00:00.000Z", progress: i,
  }));
  const subjects = () => screen.queryAllByText(/^Goal \d+$/).map((e) => e.textContent);

  it("Subject ▼ sorts all 30 goals (numbers in number order) before the 25-row page is cut; export follows", async () => {
    goalService.getGoals.mockResolvedValue(mkGoals(30));
    renderAt("/admin/goals", <Goals />);
    await screen.findByText("Goal 1");
    fireEvent.click(header(/^Subject/));
    expect(arrowOf(/^Subject/)).toBe("asc");
    expect(subjects().slice(0, 3)).toEqual(["Goal 1", "Goal 2", "Goal 3"]);
    fireEvent.click(header(/^Subject/));
    expect(arrowOf(/^Subject/)).toBe("desc");
    expect(subjects()).toHaveLength(25);
    expect(subjects()[0]).toBe("Goal 30"); // was on page 2 before sorting
    expect(exportProps.last.data[0].subject).toBe("Goal 30");
  });

  it("Achievement sorts as a number; Actions/checkbox get no arrow", async () => {
    goalService.getGoals.mockResolvedValue(mkGoals(12));
    renderAt("/admin/goals?sort=achievement&dir=desc", <Goals />);
    await screen.findByText("Goal 12");
    expect(subjects()[0]).toBe("Goal 12"); // 1200 > 900 (text order would put "900" first)
    expect(screen.queryByRole("button", { name: /^Options/ })).toBeNull();
  });
});

describe("Meetings list arrows", () => {
  const MEETINGS = [
    { _id: "m1", topic: "Weekly Sync", date: "2026-12-15T00:00:00.000Z", time: "11:00", status: "Completed", members: [], summary: "", recordings: [] },
    { _id: "m2", topic: "Alpha Kickoff", date: "2026-12-15T00:00:00.000Z", time: "09:30", status: "Cancelled", members: [], summary: "", recordings: [] },
    { _id: "m3", topic: "Budget Call", date: "2026-12-01T00:00:00.000Z", time: "", status: "Scheduled", members: [], summary: "", recordings: [] },
  ];
  const topics = (container: HTMLElement) =>
    Array.from(container.querySelectorAll("tbody tr")).map((tr) => within(tr as HTMLElement).queryByText(/Sync|Kickoff|Call/)?.textContent);

  it("Status ▲ follows Scheduled → Completed → Cancelled; Date & Time uses date then time; Summary has no arrow", async () => {
    meetingService.getMeetings.mockResolvedValue(MEETINGS);
    const { container } = renderAt("/admin/meetings", <Meetings />);
    await screen.findByText("Weekly Sync");
    fireEvent.click(header(/^Status/));
    expect(topics(container)).toEqual(["Budget Call", "Weekly Sync", "Alpha Kickoff"]);
    fireEvent.click(header(/^Date & Time/));
    expect(topics(container)).toEqual(["Budget Call", "Alpha Kickoff", "Weekly Sync"]);
    expect(screen.queryByRole("button", { name: /^Summary/ })).toBeNull();
    expect(exportProps.last.data.map((m: any) => m.topic)).toEqual(["Budget Call", "Alpha Kickoff", "Weekly Sync"]);
  });
});

describe("sort values = what the column shows", () => {
  it("Expenses: amount as number, project/invoice names, defaults shown on screen", () => {
    const rows = [
      { amount: 900, project: { name: "Zeta" }, invoiceid: { number: "INV-2" } },
      { amount: 1200, project: "Alpha", invoiceid: null },
    ];
    expect(sortRows(rows, (e) => expenseSortValue(e, "amount"), "desc").map((e) => e.amount)).toEqual([1200, 900]);
    expect(sortRows(rows, (e) => expenseSortValue(e, "project"), "asc").map((e) => expenseSortValue(e, "project"))).toEqual(["Alpha", "Zeta"]);
    expect(expenseSortValue(rows[1], "invoice")).toBeNull(); // N/A goes last both ways
    expect(expenseSortValue({}, "paymentmode")).toBe("Cash");
    expect(expenseSortValue({}, "category")).toBe("General");
  });

  it("Support: department/status/priority names from objects or text", () => {
    expect(ticketSortValue({ department: { name: "Sales" } }, "department")).toBe("Sales");
    expect(ticketSortValue({ status: "Answered" }, "status")).toBe("Answered");
    expect(ticketSortValue({}, "priority")).toBe("Medium");
    expect(ticketSortValue({ tags: ["b", "a"] }, "tags")).toBe("b");
  });
});
