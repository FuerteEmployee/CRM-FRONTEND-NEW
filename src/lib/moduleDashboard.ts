// Per-module dashboards (/admin/<module>/dashboard): types shared with the
// backend (services/moduleDashboard.js), the sidebar link switch, and opening
// a list with the exact filter behind a card.
import { storeRuleFilter, type FilterRule } from "@/components/ui/rule-filter";
import { dateFilterParams, type DateFilterValue, type DatePeriod } from "@/lib/dateRange";

export interface DashCard {
  key: string;
  label?: string;
  value?: number;
  /** "period" follows the date filter; "now" is the current state. */
  scope?: "period" | "now";
  /** The list filter that shows exactly these records (null = not clickable). */
  rules?: FilterRule[] | null;
  format?: "number" | "percent" | "money";
  /** Money cards: one amount per currency (never added together); value = record count. */
  money?: { currency: string; value: number }[];
  error?: boolean;
}
export interface DashPoint { name: string; value?: number; color?: string; rules?: FilterRule[] | null; [series: string]: unknown }
export interface DashChart {
  key: string;
  title: string;
  type: "bar" | "pie";
  scope?: "period" | "now";
  /** Bar charts with several bars per point (e.g. Invoiced vs Received). */
  series?: { key: string; name: string }[];
  data?: DashPoint[];
  error?: boolean;
}
export interface DashAttentionRow { id: string; title: string; subtitle?: string; date?: string; [extra: string]: unknown }
export interface DashAttention {
  key: string;
  title: string;
  /** "info" = a plain list (e.g. Latest Payments), not a warning. */
  tone?: "warning" | "info";
  total?: number;
  /** null = the list has no matching filter (no "View all"). */
  rules?: FilterRule[] | null;
  rows?: DashAttentionRow[];
  error?: boolean;
}
export interface ModuleDashboardData {
  range: { period: string; from: string | null; to: string | null };
  cards: DashCard[];
  charts: DashChart[];
  attention?: DashAttention;
}

export const DEFAULT_DASHBOARD_PERIOD: DateFilterValue = { period: "last_30_days" };

/** Query params for GET /api/<module>/dashboard. "all" is sent (the server's default is 30 days). */
export const dashboardParams = (f: DateFilterValue) => ({
  ...(f.period === "all" ? { date_period: "all" } : dateFilterParams(f)),
  tz: -new Date().getTimezoneOffset(),
});

const PERIOD_VALUES: DatePeriod[] = [
  "all", "today", "yesterday", "last_7_days", "last_9_days", "last_15_days", "last_30_days",
  "last_3_months", "last_6_months", "last_12_months", "custom",
];
const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** Date filter kept in the URL (?period=&from=&to=) so refresh and Back keep it. */
export const periodFromSearch = (sp: URLSearchParams): DateFilterValue => {
  const p = sp.get("period") as DatePeriod | null;
  if (!p || !PERIOD_VALUES.includes(p)) return DEFAULT_DASHBOARD_PERIOD;
  if (p === "custom") {
    const from = sp.get("from") || "";
    const to = sp.get("to") || "";
    return YMD.test(from) && YMD.test(to) ? { period: p, from, to } : DEFAULT_DASHBOARD_PERIOD;
  }
  return { period: p };
};
export const periodToSearch = (sp: URLSearchParams, f: DateFilterValue) => {
  const next = new URLSearchParams(sp);
  ["period", "from", "to"].forEach((k) => next.delete(k));
  if (f.period !== DEFAULT_DASHBOARD_PERIOD.period) next.set("period", f.period);
  if (f.period === "custom" && f.from && f.to) {
    next.set("from", f.from);
    next.set("to", f.to);
  }
  return next;
};

/**
 * Sidebar: list link -> its dashboard, only for modules whose dashboard is
 * built. The saved sidebar (DB) keeps the list link; old links elsewhere
 * (notifications, cards, bookmarks) still open the list.
 */
const DASHBOARDS: Record<string, string> = {
  "/admin/leads": "/admin/leads/dashboard",
  "/admin/invoices": "/admin/invoices/dashboard",
  "/admin/payments": "/admin/payments/dashboard",
  "/admin/projects": "/admin/projects/dashboard",
  "/admin/tasks": "/admin/tasks/dashboard",
  "/admin/customers": "/admin/customers/dashboard",
  "/admin/proposals": "/admin/proposals/dashboard",
  "/admin/estimates": "/admin/estimates/dashboard",
  "/admin/quotations": "/admin/quotations/dashboard",
  "/admin/estimate-request": "/admin/estimate-request/dashboard",
  "/admin/credit-notes": "/admin/credit-notes/dashboard",
  "/admin/support": "/admin/support/dashboard",
  "/admin/meetings": "/admin/meetings/dashboard",
  "/admin/goals": "/admin/goals/dashboard",
  "/admin/hrms/employees": "/admin/hrms/dashboard",
  "/admin/expenses": "/admin/expenses/dashboard",
  "/admin/purchases": "/admin/purchases/dashboard",
  "/admin/purchase-orders": "/admin/purchase-orders/dashboard",
  "/admin/vendors": "/admin/vendors/dashboard",
  "/admin/items": "/admin/items/dashboard",
  "/admin/subscriptions": "/admin/subscriptions/dashboard",
  "/admin/contracts": "/admin/contracts/dashboard",
};
export const dashboardUrlFor = (url: string | undefined): string | undefined => {
  if (!url) return url;
  const [path, query] = url.split("?");
  const clean = path.replace(/\/+$/, "");
  const hit = DASHBOARDS[clean];
  return hit && !query ? hit : url;
};

/** Same page for the staff portal: /admin/... -> /staff/... */
export const portalUrl = (url: string, pathname: string) =>
  pathname.startsWith("/staff") && url.startsWith("/admin") ? url.replace("/admin", "/staff") : url;

/** Opens a list with exactly the filter behind a card / chart bar / list. */
export const openListWithRules = (
  navigate: (to: string) => void,
  filterKey: string,
  listUrl: string,
  rules: FilterRule[] | null | undefined,
) => {
  storeRuleFilter(filterKey, rules && rules.length ? { match: "all", rules } : null);
  navigate(listUrl);
};
