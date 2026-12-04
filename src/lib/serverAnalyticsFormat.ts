import { format, startOfMonth, subDays } from "date-fns";

export type DatePreset = "all" | "today" | "7d" | "30d" | "month" | "custom";

export const DATE_PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: "all", label: "All Time" },
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "month", label: "This Month" },
  { value: "custom", label: "Custom Range" },
];

export const resolveDatePreset = (preset: DatePreset, customFrom = "", customTo = "") => {
  const now = new Date();
  const ymd = (d: Date) => format(d, "yyyy-MM-dd");
  switch (preset) {
    case "today":
      return { from: ymd(now), to: ymd(now) };
    case "7d":
      return { from: ymd(subDays(now, 6)), to: ymd(now) };
    case "30d":
      return { from: ymd(subDays(now, 29)), to: ymd(now) };
    case "month":
      return { from: ymd(startOfMonth(now)), to: ymd(now) };
    case "custom":
      return { from: customFrom || undefined, to: customTo || undefined };
    case "all":
    default:
      return { from: undefined, to: undefined };
  }
};

// Default INR: the client servers' amounts are in rupees unless the server says otherwise.
export const formatCurrency = (amount: number | undefined | null, currency = "INR") => {
  const n = Number(amount) || 0;
  const code = String(currency || "INR").toUpperCase();
  const locale = code === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return `${code} ${n.toLocaleString(locale, { maximumFractionDigits: 2 })}`;
  }
};

export const formatUptime = (seconds?: number) => {
  const s = Math.max(0, Number(seconds) || 0);
  if (!s) return "—";
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
};

export const TASK_STATUS_MAP: Record<number, { label: string; cls: string }> = {
  1: { label: "Not Started", cls: "bg-gray-100 text-gray-700" },
  2: { label: "In Progress", cls: "bg-blue-50 text-blue-700" },
  3: { label: "Testing", cls: "bg-purple-50 text-purple-700" },
  4: { label: "Awaiting Feedback", cls: "bg-amber-50 text-amber-700" },
  5: { label: "Complete", cls: "bg-emerald-50 text-emerald-700" },
};

export const TASK_PRIORITY_MAP: Record<number, { label: string; cls: string }> = {
  1: { label: "Low", cls: "bg-gray-100 text-gray-600" },
  2: { label: "Medium", cls: "bg-sky-50 text-sky-700" },
  3: { label: "High", cls: "bg-orange-50 text-orange-700" },
  4: { label: "Urgent", cls: "bg-red-50 text-red-700" },
};

export const PROJECT_STATUS_MAP: Record<number, { label: string; cls: string }> = {
  1: { label: "Not Started", cls: "bg-gray-100 text-gray-700" },
  2: { label: "In Progress", cls: "bg-blue-50 text-blue-700" },
  3: { label: "On Hold", cls: "bg-amber-50 text-amber-700" },
  4: { label: "Finished", cls: "bg-emerald-50 text-emerald-700" },
  5: { label: "Cancelled", cls: "bg-red-50 text-red-700" },
};
