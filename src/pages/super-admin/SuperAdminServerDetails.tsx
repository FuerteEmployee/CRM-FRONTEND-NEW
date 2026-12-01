import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, RefreshCw, Download, Search, Wifi, WifiOff, AlertTriangle,
  ChevronLeft, ChevronRight, Server, Clock, Calendar,
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
  SA_KEY,
  fetchConnectedServerDetails,
  useSaConnectedServerDetails,
  useSaConnectedServerRecords,
  downloadConnectedCsv,
  type ConnectedModuleKey,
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

type PrimaryTab = "leads" | "tasks" | "staff" | "clients" | "finance" | "projects";
type FinanceSubModule = "invoices" | "payments" | "expenses" | "quotations" | "estimates";

const PRIMARY_TABS: Array<{ key: PrimaryTab; label: string }> = [
  { key: "leads", label: "Leads" },
  { key: "tasks", label: "Tasks" },
  { key: "staff", label: "Staff" },
  { key: "clients", label: "Clients" },
  { key: "finance", label: "Finance & Sales" },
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
  const currency = serverInfo.currency || "USD";
  const columns = MODULE_COLUMNS[activeModule];
  const rows = recordsData?.rows || [];
  const statusOptions = STATUS_OPTIONS[activeModule] || [];

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            to="/super-admin/server-analytics"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Connected Servers
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-gray-900">{serverInfo.company_name}</h1>
            {serverInfo.online ? (
              serverInfo.outdated ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                  <AlertTriangle className="h-3 w-3" /> Update Needed
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <Wifi className="h-3 w-3" /> Online
                </span>
              )
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
                <WifiOff className="h-3 w-3" /> Offline{m ? " (Cached Snapshot)" : ""}
              </span>
            )}
            <span className="px-2 py-0.5 rounded text-xs font-mono bg-gray-100 text-gray-600">
              {currency}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
            <span className="inline-flex items-center gap-1 font-mono">
              <Server className="h-3.5 w-3.5 text-gray-400" />
              {serverHost(serverInfo.remote_url)}
            </span>
            {m?.server?.uptime_seconds ? (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-gray-400" />
                Uptime: {formatUptime(m.server.uptime_seconds)} · v{m.server.version || "1.0.0"}
              </span>
            ) : null}
            {serverInfo.last_success_at && (
              <span>
                Last synced {formatDistanceToNow(new Date(serverInfo.last_success_at), { addSuffix: true })}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

      {/* Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Active Staff", val: m?.staff?.active ?? "—", sub: `${m?.staff?.total ?? 0} total` },
          { label: "Clients", val: m?.clients?.total ?? "—", sub: `${m?.clients?.contacts_total ?? 0} contacts` },
          { label: "Leads", val: m?.leads?.total ?? "—", sub: `${m?.leads?.converted ?? 0} converted` },
          { label: "Open Tasks", val: m?.tasks?.open ?? "—", sub: `${m?.tasks?.overdue ?? 0} overdue` },
          { label: "Active Projects", val: m?.projects?.active ?? "—", sub: `${m?.projects?.total ?? 0} total` },
          {
            label: "Invoiced / Collected",
            val: m?.finance ? formatCurrency(m.finance.invoices?.total_amount, currency) : "—",
            sub: m?.finance ? `Paid: ${formatCurrency(m.finance.payments?.total_amount, currency)}` : "",
          },
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-sm">
            <div className="text-[11px] font-medium text-gray-500">{k.label}</div>
            <div className="text-lg font-bold text-gray-900 mt-0.5 truncate">{k.val}</div>
            <div className="text-[11px] text-gray-400 mt-0.5 truncate">{k.sub}</div>
          </div>
        ))}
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

      {/* Lead Pipeline Pills when on Leads tab */}
      {primaryTab === "leads" && m?.leads?.by_status && m.leads.by_status.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {m.leads.by_status.map((st) => (
            <span
              key={String(st.status_id || st.name)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-white border border-gray-200 shadow-sm"
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: st.color || "#64748b" }} />
              {st.name}: <strong className="text-gray-900">{st.count}</strong>
            </span>
          ))}
        </div>
      )}

      {/* Module Tabs + Records Table */}
      {!serverInfo.outdated && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-4 pt-3 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1">
              {PRIMARY_TABS.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setPrimaryTab(t.key)}
                  className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
                    primaryTab === t.key
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-gray-500 hover:text-gray-800"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {primaryTab === "finance" && (
              <div className="flex flex-wrap gap-1 pb-2">
                {FINANCE_SUBS.map((s) => (
                  <button
                    key={s.key}
                    onClick={() => setFinanceSub(s.key)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                      financeSub === s.key
                        ? "bg-blue-50 text-blue-700 border border-blue-200"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>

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

            {statusOptions.length > 0 && (
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="text-xs border border-gray-300 rounded-lg px-2.5 py-1.5 bg-white text-gray-700"
              >
                <option value="">All Statuses</option>
                {statusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            )}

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

          {recordsErr ? (
            <div className="p-6 text-sm text-red-600 flex items-center justify-between">
              <span>Failed to load {activeModule}: {(recordsErr as Error).message}</span>
              <button onClick={() => refetchRecords()} className="font-semibold underline">Retry</button>
            </div>
          ) : loadingRecords ? (
            <div className="p-8 text-center text-sm text-gray-400">Loading {activeModule} records...</div>
          ) : rows.length === 0 ? (
            <div className="p-10 text-center text-sm text-gray-400">
              No {activeModule} records match your filters.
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
                          {col.render(row, currency)}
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
