import { describe, it, expect } from "vitest";
import { formatDuration, formatHours } from "@/lib/duration";

describe("CRM time format (h m s)", () => {
  it("seconds → hours, minutes, seconds", () => {
    expect(formatDuration(0)).toBe("0h 00m 00s");
    expect(formatDuration(59)).toBe("0h 00m 59s");
    expect(formatDuration(3725)).toBe("1h 02m 05s");
    expect(formatDuration(36 * 3600 + 1)).toBe("36h 00m 01s");
  });
  it("decimal hours (time entries) → same format", () => {
    expect(formatHours(1.5)).toBe("1h 30m 00s");
    expect(formatHours(0.6619)).toBe("0h 39m 43s");
  });
  it("bad or negative values show zero", () => {
    expect(formatDuration(undefined)).toBe("0h 00m 00s");
    expect(formatHours("x")).toBe("0h 00m 00s");
    expect(formatDuration(-20)).toBe("0h 00m 00s");
  });
});
