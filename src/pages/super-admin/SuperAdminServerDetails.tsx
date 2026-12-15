import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, RefreshCw, Download, Search, WifiOff,
  ChevronLeft, ChevronRight, Server, Clock, Calendar, UserCheck, Building2,
  Target, CheckSquare, FolderKanban, IndianRupee, Wallet, Receipt, Package, Inbox, X,
} from "lucide-react";
import { ServerLiveStatus } from "./ServerLiveStatus";
import { format, formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
  SA_KEY,
  fetchConnectedServerDetails,
  useSaConnectedServerDetails,
  useSaConnectedServerRecords,
  downloadConnectedCsv,
  type ConnectedModuleKey,
  type ConnectedServerMetrics,
} from "@/lib/superAdminQueries";
import {
  DATE_PRESETS,
  resolveDatePreset,
  formatCurrency,
  formatUptime,
  TASK_STATUS_MAP,
  TASK_PRIORITY_MAP,
  PROJECT_STATUS_MAP,
  type DatePreset,
} from "@/lib/serverAnalyticsFormat";
import { serverHost } from "./SeparateServerPanel";
import { Button } from "@/components/ui/button";

type PrimaryTab = "leads" | "tasks" | "staff" | "clients" | "finance" | "items" | "projects";
type FinanceSubModule = "invoices" | "payments" | "expenses" | "quotations" | "estimates";

const PRIMARY_TABS: Array<{ key: PrimaryTab; label: string }> = [
  { key: "leads", label: "Leads" },
  { key: "tasks", label: "Tasks" },
  { key: "staff", label: "Staff" },
  { key: "clients", label: "Clients" },
  { key: "finance", label: "Finance & Sales" },
  { key: "items", label: "Items" },
  { key: "projects", label: "Projects" },
];

const FINANCE_SUBS: Array<{ key: FinanceSubModule; label: string }> = [
  { key: "invoices", label: "Invoices" },
  { key: "payments", label: "Payments" },
  { key: "expenses", label: "Expenses" },
  { key: "quotations", label: "Quotations" },
  { key: "estimates", label: "Estimates" },
];

const STATUS_OPTIONS: Partial<Record<ConnectedModuleKey, Array<{ value: string; label: string }>>> = {
  tasks: [
    { value: "1", label: "Not Started" },
    { value: "2", label: "In Progress" },
    { value: "3", label: "Testing" },
    { value: "4", label: "Awaiting Feedback" },
    { value: "5", label: "Complete" },
  ],
  staff: [
    { value: "active", label: "Active Only" },
    { value: "inactive", label: "Inactive Only" },
  ],
  clients: [
    { value: "active", label: "Active Only" },
    { value: "inactive", label: "Inactive Only" },
  ],
  invoices: [
    { value: "paid", label: "Paid" },
    { value: "unpaid", label: "Unpaid" },
    { value: "partially_paid", label: "Partially Paid" },
    { value: "overdue", label: "Overdue" },
    { value: "sent", label: "Sent" },
    { value: "draft", label: "Draft" },
  ],
  quotations: [
    { value: "draft", label: "Draft" },
    { value: "sent", label: "Sent" },
    { value: "pending", label: "Pending" },
    { value: "accepted", label: "Accepted" },
    { value: "rejected", label: "Rejected" },
    { value: "expired", label: "Expired" },
  ],
  estimates: [
    { value: "draft", label: "Draft" },
    { value: "sent", label: "Sent" },
    { value: "accepted", label: "Accepted" },
    { value: "declined", label: "Declined" },
    { value: "expired", label: "Expired" },
  ],
  projects: [
    { value: "1", label: "Not Started" },
    { value: "2", label: "In Progress" },
    { value: "3", label: "On Hold" },
    { value: "4", label: "Finished" },
    { value: "5", label: "Cancelled" },
  ],
};

// Status chips above the table: click = show only that status, click again = all.
export type StatusChip = { value: string; label: string; count?: number; color?: string };

const TASK_STATUS_KEYS: Record<string, string> = {
  "1": "not_started", "2": "in_progress", "3": "testing", "4": "awaiting_feedback", "5": "complete",
};
const PROJECT_STATUS_KEYS: Record<string, string> = {
  "1": "not_started", "2": "in_progress", "3": "on_hold", "4": "finished", "5": "cancelled",
};
const humanize = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Chips for one module, with counts from the server snapshot (all-time numbers). */
export const buildStatusChips = (
  module: ConnectedModuleKey,
  m: ConnectedServerMetrics | null | undefined,
): StatusChip[] => {
  const opts = STATUS_OPTIONS[module] || [];
  switch (module) {
    case "leads":
      // A lead without a status can't be filtered by id, so it has no chip.
      return (m?.leads?.by_status || [])
        .filter((s) => s.status_id)
        .map((s) => ({ value: String(s.status_id), label: s.name, count: s.count, color: s.color }));
    case "tasks":
      return opts.map((o) => ({ ...o, count: m?.tasks?.by_status?.[TASK_STATUS_KEYS[o.value]] }));
    case "projects":
      return opts.map((o) => ({ ...o, count: m?.projects?.by_status?.[PROJECT_STATUS_KEYS[o.value]] }));
    case "staff":
    case "clients": {
      const total = m?.[module]?.total;
      const active = m?.[module]?.active;
      return [
        { value: "active", label: "Active", count: active, color: "#10b981" },
        { value: "inactive", label: "Inactive", count: total != null && active != null ? total - active : undefined, color: "#ef4444" },
      ];
    }
    case "invoices": {
      const by = m?.finance?.invoices?.by_status;
      if (by && Object.keys(by).length) {
        const known = opts.map((o) => o.value);
        const keys = [...known.filter((k) => by[k]), ...Object.keys(by).filter((k) => !known.includes(k) && k !== "unknown")];
        return keys.map((k) => ({
          value: k,
          label: opts.find((o) => o.value === k)?.label || humanize(k),
          count: by[k]?.count ?? 0,
        }));
      }
      return opts.map((o) => ({ ...o }));
    }
    case "items":
      // Items have no status: their groups are the chips ("__none" = no group).
      return (m?.items?.by_group || []).map((g) => ({ value: g.value, label: g.name, count: g.count }));
    case "quotations":
    case "estimates":
      return opts.map((o) => ({
        ...o,
        count: o.value === "accepted" ? m?.finance?.[module]?.accepted_count : undefined,
      }));
    default:
      return [];
  }
};

const moduleTotal = (module: ConnectedModuleKey, m: ConnectedServerMetrics | null | undefined) => {
  switch (module) {
    case "leads": return m?.leads?.total;
    case "tasks": return m?.tasks?.total;
    case "projects": return m?.projects?.total;
    case "staff": return m?.staff?.total;
    case "clients": return m?.clients?.total;
    case "items": return m?.items?.total;
    default: return m?.finance?.[module]?.total_count;
  }
};

const fmtDate = (d?: string | null) => {
  if (!d) return "—";
  const dt = new Date(d);
  return Number.isNaN(dt.getTime()) ? "—" : format(dt, "dd MMM yyyy");
};

const fullName = (p: any) => (p ? `${p.firstname || ""} ${p.lastname || ""}`.trim() : "—");

const badge = (text: string, cls = "bg-gray-100 text-gray-700") => (
  <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${cls}`}>{text}</span>
);

type ColumnDef = {
  header: string;
  align?: "right";
  render: (row: any, currency: string) => React.ReactNode;
};

const MODULE_COLUMNS: Record<ConnectedModuleKey, ColumnDef[]> = {
  leads: [
    { header: "Lead", render: (r) => <div><div className="font-semibold text-gray-900">{r.name}</div><div className="text-xs text-gray-400">{r.company || "—"}</div></div> },
    { header: "Contact", render: (r) => <div className="text-xs text-gray-600"><div>{r.email || "—"}</div><div>{r.phonenumber || ""}</div></div> },
    { header: "Status", render: (r) => badge(r.status?.name || (r.converted ? "Converted" : "Open"), "bg-indigo-50 text-indigo-700") },
    { header: "Source", render: (r) => <span className="text-xs text-gray-600">{r.source?.name || "—"}</span> },
    { header: "Assigned", render: (r) => <span className="text-xs text-gray-700">{fullName(r.assigned)}</span> },
    { header: "Value", align: "right", render: (r, cur) => <span className="font-medium">{formatCurrency(Number(r.lead_value) || 0, cur)}</span> },
    { header: "Added", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.dateadded || r.createdAt)}</span> },
  ],
  tasks: [
    { header: "Task", render: (r) => <div><div className="font-semibold text-gray-900">{r.name}</div><div className="text-xs text-gray-400">{r.category || "To-Do"}</div></div> },
    {
      header: "Status",
      render: (r) => {
        const s = TASK_STATUS_MAP[r.status] || { label: String(r.status), cls: "bg-gray-100 text-gray-700" };
        return badge(s.label, s.cls);
      },
    },
    {
      header: "Priority",
      render: (r) => {
        const p = TASK_PRIORITY_MAP[r.priority] || { label: String(r.priority), cls: "bg-gray-100 text-gray-600" };
        return badge(p.label, p.cls);
      },
    },
    { header: "Assignees", render: (r) => <span className="text-xs text-gray-600">{(r.assignees || []).map(fullName).join(", ") || "—"}</span> },
    { header: "Due Date", render: (r) => <span className="text-xs text-gray-600">{fmtDate(r.duedate)}</span> },
    { header: "Added", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.dateadded)}</span> },
  ],
  staff: [
    { header: "Name", render: (r) => <div><div className="font-semibold text-gray-900">{fullName(r)}</div><div className="text-xs text-gray-400">{r.role?.name || (r.admin ? "Admin" : "Staff")}</div></div> },
    { header: "Email", render: (r) => <span className="text-xs text-gray-700">{r.email}</span> },
    { header: "Phone", render: (r) => <span className="text-xs text-gray-600">{r.phonenumber || "—"}</span> },
    { header: "Type", render: (r) => badge(r.admin ? "Admin" : r.is_hrms_staff ? "HRMS Only" : "CRM Staff", r.admin ? "bg-purple-50 text-purple-700" : "bg-blue-50 text-blue-700") },
    { header: "Status", render: (r) => badge(r.active === false ? "Inactive" : "Active", r.active === false ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700") },
    { header: "Last Login", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.last_login)}</span> },
  ],
  clients: [
    { header: "Company", render: (r) => <div><div className="font-semibold text-gray-900">{r.company}</div><div className="text-xs text-gray-400">{r.contact_person || "—"}</div></div> },
    { header: "Email", render: (r) => <span className="text-xs text-gray-700">{r.email || "—"}</span> },
    { header: "Phone", render: (r) => <span className="text-xs text-gray-600">{r.phonenumber || "—"}</span> },
    { header: "Location", render: (r) => <span className="text-xs text-gray-600">{[r.city, r.country].filter(Boolean).join(", ") || "—"}</span> },
    { header: "Status", render: (r) => badge(r.active === false ? "Inactive" : "Active", r.active === false ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700") },
    { header: "Created", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.datecreated)}</span> },
  ],
  invoices: [
    { header: "Number", render: (r) => <span className="font-semibold text-gray-900">{r.number}</span> },
    { header: "Client", render: (r) => <span className="text-sm text-gray-700">{r.client?.company || "—"}</span> },
    { header: "Status", render: (r) => badge(r.status || "—", r.status === "paid" ? "bg-emerald-50 text-emerald-700" : r.status === "overdue" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700") },
    { header: "Total", align: "right", render: (r, cur) => <span className="font-semibold">{formatCurrency(r.total, r.currency || cur)}</span> },
    { header: "Date", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.date)}</span> },
    { header: "Due Date", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.duedate)}</span> },
  ],
  payments: [
    { header: "Reference", render: (r) => <span className="font-semibold text-gray-900">{r.transactionid || r.voucherNumber || "Payment"}</span> },
    { header: "Client", render: (r) => <span className="text-sm text-gray-700">{r.client?.company || r.companyName || "—"}</span> },
    { header: "Invoice", render: (r) => <span className="text-xs text-gray-600">{r.invoice?.number || "—"}</span> },
    { header: "Mode", render: (r) => badge(r.paymentmode || r.paymentmethod || "—", "bg-blue-50 text-blue-700") },
    { header: "Amount", align: "right", render: (r, cur) => <span className="font-semibold text-emerald-700">{formatCurrency(r.amount, cur)}</span> },
    { header: "Date", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.date)}</span> },
  ],
  expenses: [
    { header: "Expense", render: (r) => <div><div className="font-semibold text-gray-900">{r.expense_name || r.category}</div><div className="text-xs text-gray-400">{r.reference_no || "—"}</div></div> },
    { header: "Category", render: (r) => badge(r.category || "General", "bg-gray-100 text-gray-700") },
    { header: "Client / Project", render: (r) => <span className="text-xs text-gray-600">{r.client?.company || r.project?.name || "—"}</span> },
    { header: "Amount", align: "right", render: (r, cur) => <span className="font-semibold text-red-600">{formatCurrency(r.amount, cur)}</span> },
    { header: "Date", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.date)}</span> },
  ],
  quotations: [
    { header: "Number", render: (r) => <span className="font-semibold text-gray-900">{r.number}</span> },
    { header: "Client", render: (r) => <span className="text-sm text-gray-700">{r.client?.company || "—"}</span> },
    { header: "Status", render: (r) => badge(r.status || "—", r.status === "accepted" ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-700") },
    { header: "Total", align: "right", render: (r, cur) => <span className="font-semibold">{formatCurrency(r.total, r.currency || cur)}</span> },
    { header: "Date", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.date)}</span> },
    { header: "Valid Till", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.valid_till)}</span> },
  ],
  estimates: [
    { header: "Number", render: (r) => <span className="font-semibold text-gray-900">{r.number}</span> },
    { header: "Client", render: (r) => <span className="text-sm text-gray-700">{r.client?.company || "—"}</span> },
    { header: "Status", render: (r) => badge(r.status || "—", r.status === "accepted" ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-700") },
    { header: "Total", align: "right", render: (r, cur) => <span className="font-semibold">{formatCurrency(r.total, r.currency || cur)}</span> },
    { header: "Date", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.date)}</span> },
    { header: "Expiry", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.expirydate)}</span> },
  ],
  items: [
    {
      header: "Item",
      render: (r) => (
        <div className="max-w-xs">
          <div className="font-semibold text-gray-900">{r.name}</div>
          {r.long_description && <div className="text-xs text-gray-400 line-clamp-2">{r.long_description}</div>}
        </div>
      ),
    },
    { header: "Group", render: (r) => (r.group ? badge(r.group, "bg-indigo-50 text-indigo-700") : <span className="text-xs text-gray-400">—</span>) },
    { header: "Rate", align: "right", render: (r, cur) => <span className="font-semibold">{formatCurrency(r.rate, cur)}</span> },
    { header: "Unit", render: (r) => <span className="text-xs text-gray-600">{r.unit || r.uom || "—"}</span> },
    {
      header: "Tax",
      render: (r) => {
        const taxes = [r.tax, r.tax2].filter((t: any) => t && t.name);
        return taxes.length ? (
          <span className="text-xs text-gray-700">
            {taxes.map((t: any) => `${t.name} ${t.taxrate}%`).join(" + ")}
            {r.tax_inclusive ? <span className="text-gray-400"> (incl.)</span> : null}
          </span>
        ) : (
          <span className="text-xs text-gray-400">No tax</span>
        );
      },
    },
    { header: "HSN/SAC", render: (r) => <span className="text-xs font-mono text-gray-600">{r.hsn_sac_code || r.hsn || "—"}</span> },
    { header: "Added", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.createdAt)}</span> },
  ],
  projects: [
    { header: "Project", render: (r) => <span className="font-semibold text-gray-900">{r.name}</span> },
    { header: "Client", render: (r) => <span className="text-sm text-gray-700">{r.clientid?.company || "—"}</span> },
    {
      header: "Status",
      render: (r) => {
        const p = PROJECT_STATUS_MAP[r.status] || { label: String(r.status), cls: "bg-gray-100 text-gray-700" };
        return badge(p.label, p.cls);
      },
    },
    { header: "Progress", render: (r) => <span className="text-xs font-semibold text-gray-700">{r.progress ?? 0}%</span> },
    { header: "Deadline", render: (r) => <span className="text-xs text-gray-500">{fmtDate(r.deadline)}</span> },
  ],
};

export default function SuperAdminServerDetails() {
  const { id = "" } = useParams();
  const qc = useQueryClient();

  const [preset, setPreset] = useState<DatePreset>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [primaryTab, setPrimaryTab] = useState<PrimaryTab>("leads");
  const [financeSub, setFinanceSub] = useState<FinanceSubModule>("invoices");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);

  const activeModule: ConnectedModuleKey =
    primaryTab === "finance" ? financeSub : primaryTab;

  const range = useMemo(
    () => resolveDatePreset(preset, customFrom, customTo),
    [preset, customFrom, customTo]
  );

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [activeModule, debouncedSearch, status, range.from, range.to, limit]);

  useEffect(() => {
    setStatus("");
    setSearchInput("");
    setDebouncedSearch("");
  }, [activeModule]);

  const { data: serverInfo, isPending: loadingServer, error: serverErr } =
    useSaConnectedServerDetails(id, range);

  const recordsEnabled = Boolean(id && serverInfo && !serverInfo.outdated);
  const {
    data: recordsData,
    isPending: loadingRecords,
    isFetching: fetchingRecords,
    error: recordsErr,
    refetch: refetchRecords,
  } = useSaConnectedServerRecords(
    id,
    {
      module: activeModule,
      page,
      limit,
      search: debouncedSearch || undefined,
      status: status || undefined,
      from: range.from,
      to: range.to,
    },
    recordsEnabled
  );

  const handleRefreshServer = async () => {
    setRefreshing(true);
    try {
      const fresh = await fetchConnectedServerDetails(id, { ...range, refresh: true });
      qc.setQueryData(
        [...SA_KEY, "connected-servers", "details", id, range.from || "", range.to || ""],
        fresh
      );
      if (recordsEnabled) await refetchRecords();
      toast.success("Server refreshed");
    } catch (err: any) {
      toast.error(err?.message || "Failed to refresh server");
    } finally {
      setRefreshing(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await downloadConnectedCsv(
        `/super-admin/connected-servers/${id}/export`,
        {
          module: activeModule,
          search: debouncedSearch || undefined,
          status: status || undefined,
          from: range.from,
          to: range.to,
        },
        `${serverInfo?.company_name || "server"}-${activeModule}.csv`
      );
      toast.success(`Exported ${activeModule} CSV (up to 2,000 rows)`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to export CSV");
    } finally {
      setExporting(false);
    }
  };

  if (loadingServer) {
    return (
      <div className="p-6 max-w-7xl mx-auto space-y-4">
        <div className="h-8 w-56 bg-gray-200 rounded animate-pulse" />
        <div className="h-28 bg-gray-100 rounded-xl animate-pulse" />
        <div className="h-72 bg-gray-100 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (serverErr || !serverInfo) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <Link
          to="/super-admin/server-analytics"
          className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900 mb-4"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Server Analytics
        </Link>
        <div className="p-5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-sm font-medium">
          {(serverErr as Error)?.message || "Connected server could not be loaded."}
        </div>
      </div>
    );
  }

  const m = serverInfo.metrics;
  // The company's own currency (INR unless its server says otherwise).
  const currency = serverInfo.currency || "INR";
  const recordsCurrency = recordsData?.currency || currency;
  const columns = MODULE_COLUMNS[activeModule];
  // A document's own currency is only trusted once the backend checked it
  // (old invoices carry "USD" from a schema default even for rupee amounts);
  // otherwise rows use the server's currency, like the totals above.
  const rows = recordsData?.row_currency_checked
    ? recordsData?.rows || []
    : (recordsData?.rows || []).map((r: any) => (r && "currency" in r ? { ...r, currency: undefined } : r));
  const statusChips = buildStatusChips(activeModule, m);
  const selectedChip = statusChips.find((c) => c.value === status);
  const allCount = moduleTotal(activeModule, m);
  // Snapshot counts are all-time: only show them when no period is picked.
  const showChipCounts = !range.from && !range.to;
  const toggleStatus = (value: string) => setStatus((prev) => (prev === value ? "" : value));
  const fin = m?.finance;
  const outstanding = (fin?.invoices?.unpaid_amount || 0) + (fin?.invoices?.overdue_amount || 0)
    + (fin?.invoices?.partially_paid_amount || 0);

  const openModule = (tab: PrimaryTab, sub?: FinanceSubModule) => {
    setPrimaryTab(tab);
    if (sub) setFinanceSub(sub);
  };

  // Clickable summary cards: each opens the matching tab below.
  const summaryCards: Array<{
    label: string; val: React.ReactNode; sub: string; icon: React.ElementType; color: string;
    tab: PrimaryTab; finSub?: FinanceSubModule;
  }> = [
    { label: "Active Staff", val: m?.staff?.active ?? "—", sub: `${m?.staff?.total ?? 0} total · ${m?.staff?.admins ?? 0} admins`, icon: UserCheck, color: "from-emerald-500 to-teal-500", tab: "staff" },
    { label: "Clients", val: m?.clients?.total ?? "—", sub: `${m?.clients?.contacts_total ?? 0} contacts`, icon: Building2, color: "from-cyan-500 to-blue-500", tab: "clients" },
    { label: "Leads", val: m?.leads?.total ?? "—", sub: `${m?.leads?.converted ?? 0} converted`, icon: Target, color: "from-violet-500 to-purple-500", tab: "leads" },
    { label: "Open Tasks", val: m?.tasks?.open ?? "—", sub: `${m?.tasks?.overdue ?? 0} overdue`, icon: CheckSquare, color: "from-amber-500 to-orange-500", tab: "tasks" },
    { label: "Active Projects", val: m?.projects?.active ?? "—", sub: `${m?.projects?.total ?? 0} total · ${m?.projects?.overdue ?? 0} overdue`, icon: FolderKanban, color: "from-blue-600 to-indigo-600", tab: "projects" },
    { label: "Invoiced", val: fin ? formatCurrency(fin.invoices?.total_amount, currency) : "—", sub: `${fin?.invoices?.total_count ?? 0} invoices`, icon: Receipt, color: "from-sky-500 to-blue-600", tab: "finance", finSub: "invoices" },
    { label: "Collected", val: fin ? formatCurrency(fin.payments?.total_amount, currency) : "—", sub: `${fin?.payments?.total_count ?? 0} payments`, icon: Wallet, color: "from-emerald-500 to-green-600", tab: "finance", finSub: "payments" },
    { label: "Outstanding", val: fin ? formatCurrency(outstanding, currency) : "—", sub: fin ? `Overdue ${formatCurrency(fin.invoices?.overdue_amount, currency)}` : "", icon: IndianRupee, color: "from-rose-500 to-red-500", tab: "finance", finSub: "invoices" },
  ];

  const tabCount: Partial<Record<PrimaryTab, number | undefined>> = {
    leads: m?.leads?.total,
    tasks: m?.tasks?.total,
    staff: m?.staff?.total,
    clients: m?.clients?.total,
    items: m?.items?.total,
    projects: m?.projects?.total,
  };
  const finCount: Record<FinanceSubModule, number | undefined> = {
    invoices: fin?.invoices?.total_count,
    payments: fin?.payments?.total_count,
    expenses: fin?.expenses?.total_count,
    quotations: fin?.quotations?.total_count,
    estimates: fin?.estimates?.total_count,
  };

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-5">
      <Link
        to="/super-admin/server-analytics"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All Connected Servers
      </Link>

      {/* Header card */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 md:p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center text-lg font-bold shrink-0">
            {serverInfo.company_name?.charAt(0)?.toUpperCase() || <Server className="h-5 w-5" />}
          </div>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl md:text-2xl font-bold text-gray-900 tracking-tight">{serverInfo.company_name}</h1>
              <ServerLiveStatus
                tenantId={id}
                remoteUrl={serverInfo.remote_url}
                online={serverInfo.online}
                outdated={serverInfo.outdated}
                hasSnapshot={Boolean(m)}
                lastError={serverInfo.last_error}
                lastSuccessAt={serverInfo.last_success_at}
                size="md"
              />
              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-gray-100 text-gray-600" title="Currency of this server's amounts">
                {currency}
              </span>
              {serverInfo.plan_name && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-blue-50 text-blue-700">
                  <Package className="h-3 w-3" /> {serverInfo.plan_name}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
              <span className="inline-flex items-center gap-1 font-mono">
                <Server className="h-3.5 w-3.5 text-gray-400" />
                {serverHost(serverInfo.remote_url)}
              </span>
              {m?.server?.uptime_seconds ? (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-gray-400" />
                  Uptime {formatUptime(m.server.uptime_seconds)}
                  {m.server.version ? ` · v${m.server.version}` : ""}
                </span>
              ) : null}
              <span>
                Last synced{" "}
                {serverInfo.last_success_at
                  ? formatDistanceToNow(new Date(serverInfo.last_success_at), { addSuffix: true })
                  : "never"}
              </span>
              <span className="text-gray-400">Click the status to check the server live</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={exporting || serverInfo.outdated}
          >
            <Download className="h-3.5 w-3.5 mr-1.5" />
            {exporting ? "Exporting..." : `Export ${activeModule} CSV`}
          </Button>
          <Button
            size="sm"
            onClick={handleRefreshServer}
            disabled={refreshing}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Refreshing..." : "Refresh Server"}
          </Button>
        </div>
      </div>

      {!serverInfo.online && (
        <div className="flex items-start gap-3 p-4 rounded-xl border border-red-200 bg-red-50 text-sm">
          <WifiOff className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
          <div className="text-red-700">
            <p className="font-semibold">This server could not be reached.</p>
            <p className="text-xs mt-0.5">
              {m
                ? `The numbers below are the last saved snapshot${serverInfo.last_success_at ? ` (${formatDistanceToNow(new Date(serverInfo.last_success_at), { addSuffix: true })})` : ""}. `
                : ""}
              {serverInfo.last_error ? `Error: ${serverInfo.last_error}` : ""}
            </p>
          </div>
        </div>
      )}

      {/* Summary cards (click → open that tab) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {summaryCards.map((k) => {
          const Icon = k.icon;
          const active = primaryTab === k.tab && (!k.finSub || financeSub === k.finSub);
          return (
            <button
              key={k.label}
              type="button"
              onClick={() => openModule(k.tab, k.finSub)}
              disabled={serverInfo.outdated}
              className={`text-left bg-white rounded-xl border p-3.5 shadow-sm transition-all hover:shadow-md hover:border-blue-300 disabled:hover:shadow-sm disabled:hover:border-gray-200 disabled:cursor-default flex items-start gap-3 ${
                active && !serverInfo.outdated ? "border-blue-400 ring-2 ring-blue-500/15" : "border-gray-200"
              }`}
            >
              <div className={`inline-flex p-2 rounded-lg bg-gradient-to-br ${k.color} text-white shrink-0`}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-gray-500">{k.label}</div>
                <div className="text-lg font-bold text-gray-900 leading-tight mt-0.5 break-words">{k.val}</div>
                <div className="text-[11px] text-gray-400 mt-0.5">{k.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Date Range Filter */}
      <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-sm flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 uppercase tracking-wide mr-1">
          <Calendar className="h-3.5 w-3.5" /> Period:
        </span>
        {DATE_PRESETS.map((p) => (
          <button
            key={p.value}
            onClick={() => setPreset(p.value)}
            className={`px-2.5 py-1 rounded-md text-xs font-medium ${
              preset === p.value ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {p.label}
          </button>
        ))}
        {preset === "custom" && (
          <div className="flex items-center gap-2 ml-2">
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="border border-gray-300 rounded px-2 py-1 text-xs"
            />
            <span className="text-xs text-gray-400">to</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="border border-gray-300 rounded px-2 py-1 text-xs"
            />
          </div>
        )}
      </div>

      {serverInfo.outdated && (
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-sm">
          This client server is running an older version without <code>/api/control/tenants/:id/metrics</code> and{" "}
          <code>/records</code>. Deploy the Step 1 backend update there to inspect Leads, Tasks, Staff, and Finance rows.
        </div>
      )}

      {/* Module Tabs + Records Table */}
      {!serverInfo.outdated && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-2 sm:px-4 border-b border-gray-200 overflow-x-auto">
            <div className="flex gap-1 min-w-max">
              {PRIMARY_TABS.map((t) => {
                const count = tabCount[t.key];
                const active = primaryTab === t.key;
                return (
                  <button
                    key={t.key}
                    onClick={() => setPrimaryTab(t.key)}
                    className={`px-3.5 py-3 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                      active ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-800"
                    }`}
                  >
                    {t.label}
                    {count !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          active ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        {count.toLocaleString()}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {primaryTab === "finance" && (
            <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50/70 flex flex-wrap gap-1.5">
              {FINANCE_SUBS.map((s) => {
                const count = finCount[s.key];
                const active = financeSub === s.key;
                return (
                  <button
                    key={s.key}
                    onClick={() => setFinanceSub(s.key)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      active
                        ? "bg-blue-600 text-white"
                        : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    {s.label}
                    {count !== undefined && (
                      <span className={`text-[10px] font-bold ${active ? "text-blue-100" : "text-gray-400"}`}>
                        {count.toLocaleString()}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Status chips: click = only that status, click again (or All) = everything */}
          {statusChips.length > 0 && (
            <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50/70">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 mr-0.5">Status</span>
                <button
                  type="button"
                  onClick={() => setStatus("")}
                  aria-pressed={!status}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                    !status ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-600 border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  All
                  {showChipCounts && allCount !== undefined && (
                    <span className={!status ? "text-gray-300" : "text-gray-400"}>{allCount.toLocaleString()}</span>
                  )}
                </button>
                {statusChips.map((chip) => {
                  const selected = status === chip.value;
                  const color = chip.color || "#3b82f6";
                  return (
                    <button
                      key={chip.value}
                      type="button"
                      onClick={() => toggleStatus(chip.value)}
                      aria-pressed={selected}
                      title={selected ? "Click again to show all" : `Show only ${chip.label}`}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        selected ? "text-white shadow-sm" : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                      }`}
                      style={selected ? { backgroundColor: color, borderColor: color } : undefined}
                    >
                      {!selected && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />}
                      {chip.label}
                      {showChipCounts && chip.count !== undefined && (
                        <span className={selected ? "text-white/80" : "text-gray-400"}>{chip.count.toLocaleString()}</span>
                      )}
                      {selected && <X className="h-3 w-3" />}
                    </button>
                  );
                })}
              </div>
              {status && (
                <p className="text-[11px] text-gray-500 mt-1.5">
                  Showing only <strong className="text-gray-700">{selectedChip?.label || status}</strong>
                  {" · "}
                  <button type="button" onClick={() => setStatus("")} className="text-blue-600 font-semibold hover:underline">
                    Show all
                  </button>
                </p>
              )}
              {!showChipCounts && (
                <p className="text-[11px] text-gray-400 mt-1.5">Counts are hidden while a period is selected (they are all-time numbers).</p>
              )}
            </div>
          )}

          {/* Search & Status Filters */}
          <div className="p-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={`Search ${activeModule}...`}
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div className="ml-auto flex items-center gap-2 text-xs text-gray-500">
              <span>Rows:</span>
              <select
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="border border-gray-300 rounded px-2 py-1 bg-white text-gray-700"
              >
                {[10, 25, 50].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>

          {recordsErr && /Unsupported module/i.test((recordsErr as Error).message || "") ? (
            <div className="m-4 p-4 rounded-lg border border-amber-200 bg-amber-50 text-sm text-amber-800">
              This client server runs older software that cannot list <strong>{activeModule}</strong> yet.
              Update its backend (<code>src/services/controlMetrics.js</code>) to see them here.
            </div>
          ) : recordsErr ? (
            <div className="p-6 text-sm text-red-600 flex items-center justify-between">
              <span>Failed to load {activeModule}: {(recordsErr as Error).message}</span>
              <button onClick={() => refetchRecords()} className="font-semibold underline">Retry</button>
            </div>
          ) : loadingRecords ? (
            <div className="p-4 space-y-2.5" aria-label={`Loading ${activeModule} records`}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-9 rounded-md bg-gray-100 animate-pulse" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="p-12 text-center">
              <Inbox className="h-8 w-8 text-gray-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-gray-500">No {activeModule} records match your filters.</p>
              {(debouncedSearch || status || range.from || range.to) && (
                <p className="text-xs text-gray-400 mt-1">Try another period, status or search.</p>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className={`w-full text-left border-collapse text-sm ${fetchingRecords ? "opacity-60" : ""}`}>
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                    {columns.map((col) => (
                      <th
                        key={col.header}
                        className={`py-2.5 px-4 font-semibold ${col.align === "right" ? "text-right" : ""}`}
                      >
                        {col.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map((row, idx) => (
                    <tr key={row._id || idx} className="hover:bg-gray-50/70">
                      {columns.map((col) => (
                        <td
                          key={col.header}
                          className={`py-3 px-4 ${col.align === "right" ? "text-right" : ""}`}
                        >
                          {col.render(row, recordsCurrency)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {recordsData && recordsData.total > 0 && (
            <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
              <span>
                Showing {(page - 1) * limit + 1}–{Math.min(page * limit, recordsData.total)} of {recordsData.total}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span>
                  Page {page} of {recordsData.total_pages || 1}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= (recordsData.total_pages || 1)}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
