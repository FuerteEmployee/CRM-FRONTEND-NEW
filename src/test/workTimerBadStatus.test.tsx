// "Cannot read properties of undefined (reading 'workedSeconds')" crashed every
// screen when /work/status answered without today{} (older backend, or an HTML
// page from a proxy). The top-bar timer must just hide instead.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, cleanup, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/context/PermissionContext", () => ({ usePermissionContext: () => ({ user: { _id: "me1" } }) }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ canView: () => true, isAdmin: true, can: () => true }) }));
const workStatus = vi.fn();
vi.mock("@/api/services/utility.service", () => ({
  utilityService: { workStatus: () => workStatus(), workHeartbeat: () => Promise.resolve({}) },
}));

import { WorkTimerProvider, useWorkTimer } from "@/context/WorkTimerContext";
import { WorkTimerWidget } from "@/components/layout/WorkTimerWidget";

function Probe() {
  const w = useWorkTimer();
  return <span data-testid="worked">{w.workedToday()}</span>;
}

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <WorkTimerProvider>
          <WorkTimerWidget />
          <Probe />
        </WorkTimerProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  localStorage.setItem("crm_token", "tok");
  workStatus.mockReset();
});
afterEach(() => cleanup());

describe("work timer with a bad /work/status answer", () => {
  for (const [label, answer] of [
    ["HTML page", "<!DOCTYPE html><html></html>"],
    ["object without today", { ok: true, serverNow: new Date().toISOString() }],
  ] as const) {
    it(`${label}: no crash, timer hidden`, async () => {
      workStatus.mockResolvedValue(answer);
      show();
      await waitFor(() => expect(workStatus).toHaveBeenCalled());
      expect(screen.getByTestId("worked")).toHaveTextContent("0");
      expect(screen.queryByRole("button", { name: /Start/i })).toBeNull();
    });
  }

  it("a good answer still shows the timer", async () => {
    workStatus.mockResolvedValue({
      serverNow: new Date().toISOString(),
      session: null,
      today: { date: "2026-12-17", workedSeconds: 3600, breakSeconds: 0, firstStart: null, lastEnd: null, sessions: [] },
      taskTimer: null,
    });
    show();
    expect(await screen.findByTitle(/Worked today/)).toBeInTheDocument();
  });
});
