// The list date filter (components/ui/date-filter.tsx). Paged lists send it to
// the API (dateFilterParams); lists already loaded whole filter here
// (inDateFilter). Both use the company's calendar days — the same rules as
// Backend src/services/workScope.js rangeFor.

export const COMPANY_TZ = "Asia/Kolkata";

export type DatePeriod =
  | "all" | "today" | "yesterday"
  | "last_7_days" | "last_9_days" | "last_15_days" | "last_30_days"
  | "last_3_months" | "last_6_months" | "last_12_months"
  | "custom";
export interface DateFilterValue { period: DatePeriod; from?: string; to?: string }

export const ALL_DATES: DateFilterValue = { period: "all" };

export const DATE_PERIODS: { value: DatePeriod; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last_7_days", label: "7 days" },
  { value: "last_9_days", label: "9 days" },
  { value: "last_15_days", label: "15 days" },
  { value: "last_30_days", label: "30 days" },
  { value: "last_3_months", label: "3 months" },
  { value: "last_6_months", label: "6 months" },
  { value: "last_12_months", label: "12 months" },
  { value: "custom", label: "Custom range" },
];

const ymdFormat = new Intl.DateTimeFormat("en-CA", { timeZone: COMPANY_TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** The company's calendar day of a date ("YYYY-MM-DD"), or "" when there is none. */
export const companyYmd = (v: unknown): string => {
  if (!v) return "";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = v instanceof Date ? v : new Date(v as string);
  return isNaN(d.getTime()) ? "" : ymdFormat.format(d);
};

const back = (ymd: string, { days = 0, months = 0 }) => {
  const [y, m, d] = ymd.split("-").map(Number);
  if (days) return new Date(Date.UTC(y, m - 1, d - days)).toISOString().slice(0, 10);
  // Same date n months ago; a day that month lacks becomes its last day.
  const last = new Date(Date.UTC(y, m - months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 - months, Math.min(d, last))).toISOString().slice(0, 10);
};

/** First and last day of the filter (both included), or null for all dates. */
export const dateFilterDays = (f: DateFilterValue, now: Date = new Date()): { from: string; to: string } | null => {
  const today = companyYmd(now);
  if (f.period === "all") return null;
  if (f.period === "custom") return f.from && f.to ? { from: f.from, to: f.to } : null;
  if (f.period === "today") return { from: today, to: today };
  if (f.period === "yesterday") { const d = back(today, { days: 1 }); return { from: d, to: d }; }
  const [, n, unit] = f.period.split("_");
  return { from: unit === "months" ? back(today, { months: Number(n) }) : back(today, { days: Number(n) - 1 }), to: today };
};

/** Is this record's date inside the filter? A record without a date never is. */
export const inDateFilter = (date: unknown, f: DateFilterValue): boolean => {
  const r = dateFilterDays(f);
  if (!r) return true;
  const day = companyYmd(date);
  return !!day && day >= r.from && day <= r.to;
};

/** Query params for a paged list. */
export const dateFilterParams = (f: DateFilterValue) =>
  f.period === "all"
    ? {}
    : { date_period: f.period, ...(f.period === "custom" ? { date_from: f.from, date_to: f.to } : {}) };
