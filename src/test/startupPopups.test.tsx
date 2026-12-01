// Opening popups come one after another: work-timer popup → demo tour → notifications.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act, cleanup } from "@testing-library/react";
import {
  __resetStartupPopups, claimTour, isTourRunning, notificationsMayShow, releaseTour, tourMayStart,
  useStartupPopups, workPromptDone, workPromptShowing,
} from "@/lib/startupPopups";

const login = (t = "token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1") => localStorage.setItem("crm_token", t);

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  sessionStorage.clear();
  login();
  __resetStartupPopups();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("opening popups order", () => {
  it("tour and notifications wait while the work popup is open", () => {
    workPromptShowing();
    expect(tourMayStart()).toBe(false);
    expect(notificationsMayShow()).toBe(false);
    vi.advanceTimersByTime(60000); // an open popup is never timed out
    expect(tourMayStart()).toBe(false);
    workPromptDone();
    expect(tourMayStart()).toBe(true);
    expect(notificationsMayShow()).toBe(true);
  });

  it("a tour waiting for its turn, then running, holds the notifications back", () => {
    claimTour();
    workPromptDone();
    expect(tourMayStart()).toBe(true);
    expect(notificationsMayShow()).toBe(false); // tour about to start
    sessionStorage.setItem("crm_full_tour", JSON.stringify({ i: -1, prefix: "/admin" })); // tour started
    releaseTour();
    expect(isTourRunning()).toBe(true);
    expect(notificationsMayShow()).toBe(false);
    sessionStorage.removeItem("crm_full_tour"); // tour finished / closed
    expect(notificationsMayShow()).toBe(true);
  });

  it("never blocks the rest when the work step can't decide (10 s safety)", () => {
    expect(notificationsMayShow()).toBe(false);
    vi.advanceTimersByTime(10001);
    expect(notificationsMayShow()).toBe(true);
  });

  it("a new login starts the order again", () => {
    workPromptDone();
    expect(notificationsMayShow()).toBe(true);
    login("token-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb2");
    expect(notificationsMayShow()).toBe(false);
  });

  it("the hook re-renders when the order moves on", () => {
    const Probe = () => {
      const s = useStartupPopups();
      return <output>{s.notificationsMayShow ? "notifications" : "waiting"}</output>;
    };
    render(<Probe />);
    expect(screen.getByText("waiting")).toBeInTheDocument();
    act(() => workPromptDone());
    expect(screen.getByText("notifications")).toBeInTheDocument();
  });
});
