// Task marked Complete → the server stops its timer; the API client passes that
// on and the top-bar work timer refreshes and says how much time was saved.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, cleanup, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const toastSuccess = vi.fn();
vi.mock("sonner", () => ({ toast: { success: (...a: any[]) => toastSuccess(...a), error: vi.fn() } }));
vi.mock("@/context/PermissionContext", () => ({ usePermissionContext: () => ({ user: { _id: "me1" } }) }));
const workStatus = vi.fn();
vi.mock("@/api/services/utility.service", () => ({
  utilityService: { workStatus: () => workStatus(), workHeartbeat: () => Promise.resolve({}) },
}));

import { WorkTimerProvider } from "@/context/WorkTimerContext";

const status = (taskTimer: any) => ({
  serverNow: new Date().toISOString(),
  session: { _id: "s", start: new Date().toISOString(), status: "running", breakStart: null },
  today: { date: "2026-12-01", workedSeconds: 0, breakSeconds: 0, firstStart: null, lastEnd: null, sessions: [] },
  taskTimer,
});

beforeEach(() => {
  localStorage.setItem("crm_token", "tok");
  toastSuccess.mockReset();
  workStatus.mockReset();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("task timer stopped on complete", () => {
  it("API client announces timer_stopped from any response", async () => {
    const { apiClient } = await import("@/api/client");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ _id: "t1", status: 5, timer_stopped: [{ staff: "me1", hours: 1.5, taskName: "Home page" }] }), { status: 200, headers: { "Content-Type": "application/json" } }),
    ));
    const seen: any[] = [];
    const h = (e: Event) => seen.push((e as CustomEvent).detail);
    window.addEventListener("crm:task-timer-stopped", h);
    await apiClient.put("/tasks/t1", { status: 5 });
    window.removeEventListener("crm:task-timer-stopped", h);
    expect(seen).toEqual([[{ staff: "me1", hours: 1.5, taskName: "Home page" }]]);
  });

  it("top bar reloads (timer gone) and shows the hours saved for my timer", async () => {
    workStatus.mockResolvedValueOnce(status({ taskId: "t1", taskName: "Home page", project: "Website", start: new Date().toISOString() }));
    workStatus.mockResolvedValue(status(null));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><WorkTimerProvider><div /></WorkTimerProvider></QueryClientProvider>);
    await waitFor(() => expect(workStatus).toHaveBeenCalledTimes(1));
    act(() => {
      window.dispatchEvent(new CustomEvent("crm:task-timer-stopped", { detail: [{ staff: "me1", hours: 1.5, taskName: "Home page" }] }));
    });
    await waitFor(() => expect(workStatus).toHaveBeenCalledTimes(2));
    expect(qc.getQueryData<any>(["work-status"])?.taskTimer).toBeNull();
    expect(toastSuccess).toHaveBeenCalledWith("Task completed — timer stopped", { description: '"Home page": 1.50 hours saved' });
  });

  it("someone else's timer stopped: refresh, but no message for me", async () => {
    workStatus.mockResolvedValue(status(null));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><WorkTimerProvider><div /></WorkTimerProvider></QueryClientProvider>);
    await waitFor(() => expect(workStatus).toHaveBeenCalledTimes(1));
    act(() => {
      window.dispatchEvent(new CustomEvent("crm:task-timer-stopped", { detail: [{ staff: "other", hours: 2 }] }));
    });
    await waitFor(() => expect(workStatus).toHaveBeenCalledTimes(2));
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});
