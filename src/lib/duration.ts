// One time format for the whole CRM: "3h 05m 20s" (hours, minutes, seconds).
// Stored time is either seconds (work-day timer) or decimal hours (time
// entries / task timer: 1.5 = 1h 30m 00s).

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** 12320 → "3h 25m 20s"; 0 → "0h 00m 00s". */
export const formatDuration = (seconds: unknown): string => {
  const s = Math.round(num(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}h ${String(m).padStart(2, "0")}m ${String(sec).padStart(2, "0")}s`;
};

/** Decimal hours → "1h 30m 00s" (1.5). */
export const formatHours = (hours: unknown): string => formatDuration(num(hours) * 3600);
