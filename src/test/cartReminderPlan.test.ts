/** The examples on the cart reminder screen. The expected times are those of the server's own tests. */
import { describe, it, expect } from "vitest";
import { reminderPlan, type ReminderSettings } from "@/lib/cartReminderPlan";

const at = (day: number, h: number, m = 0) => day * 1440 + h * 60 + m;
const base: ReminderSettings = { delay: 15, days: 1, perDay: 3, gapHours: 4, times: ["10:00", "14:00", "19:00"], firstNow: true };

describe("reminderPlan", () => {
  it("first soon after leaving, the others at the chosen times", () => {
    expect(reminderPlan(base, at(0, 15))).toEqual([at(0, 15, 30), at(0, 19), at(1, 10), at(1, 14)]);
  });
  it("left at night: the chosen times of the next day", () => {
    expect(reminderPlan(base, at(0, 23))).toEqual([at(1, 10), at(1, 14), at(1, 19)]);
  });
  it("a chosen time right after the first message is left out; close ones are kept", () => {
    expect(reminderPlan(base, at(0, 9))).toEqual([at(0, 9, 30), at(0, 14), at(0, 19)]);
    expect(reminderPlan({ ...base, times: ["10:00", "10:30", "11:00"] }, at(0, 23))).toEqual([at(1, 10), at(1, 10, 30), at(1, 11)]);
  });
  it("only at the chosen times", () => {
    expect(reminderPlan({ ...base, firstNow: false }, at(0, 15))).toEqual([at(0, 19), at(1, 10), at(1, 14)]);
  });
  it("with a gap: the day's limit starts again at midnight", () => {
    expect(reminderPlan({ ...base, times: null, days: 2 }, at(0, 9))).toEqual([at(0, 9, 30), at(0, 13, 30), at(0, 17, 30), at(1, 0), at(1, 4), at(1, 8), at(2, 0), at(2, 4), at(2, 8)]);
    expect(reminderPlan({ ...base, times: null, perDay: 1, gapHours: 24 }, at(0, 15))).toEqual([at(0, 15, 30)]);
  });
});
