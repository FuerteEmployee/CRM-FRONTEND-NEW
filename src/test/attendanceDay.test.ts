import { describe, it, expect } from "vitest";
import { isDayOpen, runningHours } from "@/hrms/utils/attendanceDay";

// Attendance dashboard: "Running" hours while a day is open, no Half Day label mid-day.
describe("isDayOpen", () => {
  it("open with no punch out, closed after it, open again while a later session runs", () => {
    expect(isDayOpen({ punchIn: { time: "09:30:00" } })).toBe(true);
    expect(isDayOpen({ punchIn: { time: "09:30:00" }, punchOut: { time: "18:00:00" } })).toBe(false);
    expect(isDayOpen({ punchIn: { time: "09:30:00" }, punchOut: { time: "13:00:00" }, sessions: [{ punchIn: { time: "14:00:00" }, punchOut: { time: null } }] })).toBe(true);
    expect(isDayOpen({})).toBe(false);
  });
});

describe("runningHours", () => {
  const now = new Date("2026-12-29T15:00:00");
  it("counts from punch in to now, minus a finished lunch", () => {
    expect(runningHours({ punchIn: { time: "09:00:00" }, lunchIn: { time: "13:00:00" }, lunchOut: { time: "13:30:00" } }, "2026-12-29", now)).toBeCloseTo(5.5);
  });
  it("a lunch still going stops the clock at lunch start", () => {
    expect(runningHours({ punchIn: { time: "09:00:00" }, lunchIn: { time: "14:00:00" } }, "2026-12-29", now)).toBeCloseTo(5);
  });
  it("adds a closed first session and the open second one", () => {
    expect(runningHours({ punchIn: { time: "09:00:00" }, punchOut: { time: "12:00:00" }, sessions: [{ punchIn: { time: "14:00:00" } }] }, "2026-12-29", now)).toBeCloseTo(4);
  });
  it("past days and no punch give null", () => {
    expect(runningHours({ punchIn: { time: "09:00:00" } }, "2026-12-28", now)).toBeNull();
    expect(runningHours({}, "2026-12-29", now)).toBeNull();
  });
});
