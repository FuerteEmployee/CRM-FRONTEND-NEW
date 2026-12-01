// After login the work timer starts by itself — no "Start your work day?" popup.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";

const timer: any = {};
vi.mock("@/context/WorkTimerContext", () => ({
  useWorkTimer: () => timer,
  useTick: () => {},
  clock: () => "00:00:00",
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { WorkStartPrompt } from "@/components/layout/WorkTimerWidget";
import { __resetStartupPopups, tourMayStart } from "@/lib/startupPopups";

const setTimer = (over: any) => {
  Object.assign(timer, {
    enabled: true,
    loading: false,
    busy: false,
    status: { session: null, today: { workedSeconds: 0 } },
    start: vi.fn().mockResolvedValue(undefined),
    ...over,
  });
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("crm_token", "token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1");
  __resetStartupPopups();
  for (const k of Object.keys(timer)) delete timer[k];
});
afterEach(() => cleanup());

describe("work timer at login", () => {
  it("starts the timer by itself and shows no popup", async () => {
    setTimer({});
    render(<WorkStartPrompt />);
    expect(screen.queryByText(/Start your work day/i)).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(timer.start).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(tourMayStart()).toBe(true)); // the next opening popups can go on
  });

  it("starts only once per login (a refresh after Stop Work does not restart it)", async () => {
    setTimer({});
    const { unmount } = render(<WorkStartPrompt />);
    await waitFor(() => expect(timer.start).toHaveBeenCalledTimes(1));
    unmount();
    render(<WorkStartPrompt />);
    await new Promise((r) => setTimeout(r, 20));
    expect(timer.start).toHaveBeenCalledTimes(1);
  });

  it("a new login starts it again", async () => {
    setTimer({});
    const { unmount } = render(<WorkStartPrompt />);
    await waitFor(() => expect(timer.start).toHaveBeenCalledTimes(1));
    unmount();
    localStorage.setItem("crm_token", "token-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb2");
    render(<WorkStartPrompt />);
    await waitFor(() => expect(timer.start).toHaveBeenCalledTimes(2));
  });

  it("does nothing when work is already running or the account has no work timer", async () => {
    setTimer({ status: { session: { status: "running" }, today: { workedSeconds: 60 } } });
    const { unmount } = render(<WorkStartPrompt />);
    unmount();
    setTimer({ enabled: false });
    render(<WorkStartPrompt />);
    await new Promise((r) => setTimeout(r, 20));
    expect(timer.start).not.toHaveBeenCalled();
  });
});
