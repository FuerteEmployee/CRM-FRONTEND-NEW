import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  Server, RefreshCw, Download, Search, Users, UserCheck, Target,
  CheckSquare, FolderKanban, ArrowRight, Wifi, WifiOff, AlertTriangle,
  IndianRupee, Calendar,
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from "recharts";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
  SA_KEY,
  useSaConnectedOverview,
  useSaSkeleton,
  syncAllConnectedServers,
  downloadConnectedCsv,
  type ConnectedServerItem,
} from "@/lib/superAdminQueries";
import {
  DATE_PRESETS,
  resolveDatePreset,
  formatCurrency,
  type DatePreset,
} from "@/lib/serverAnalyticsFormat";
import { serverHost } from "./SeparateServerPanel";
import { SuperAdminDashboardSkeleton } from "@/components/ui/page-skeleton";
import { Button } from "@/components/ui/button";

type StatusFilter = "all" | "online" | "offline" | "outdated";

export default function SuperAdminServerAnalytics() {
  const qc = useQueryClient();
  const [preset, setPreset] = useState<DatePreset>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [syncing, setSyncing] = useState(false);
  const [exporting, setExporting] = useState(false);

  const range = useMemo(
    () => resolveDatePreset(preset, customFrom, customTo),
    [preset, customFrom, customTo]
  );

  const { data, isPending, isFetching, error, refetch } = useSaConnectedOverview(range);
  const showSkeleton = useSaSkeleton(isPending);

  const handleSyncAll = async () => {
    setSyncing(true);
    try {
      const fresh = await syncAllConnectedServers(range);
      qc.setQueryData(
        [...SA_KEY, "connected-servers", "overview", range.from || "", range.to || ""],
        fresh
      );
      toast.success(
        `Synced ${fresh.servers.total} server(s): ${fresh.servers.online} online, ${fresh.servers.offline} offline`
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to sync connected servers");
    } finally {
      setSyncing(false);
    }
  };

  const handleExportOverview = async () => {
    setExporting(true);
    try {
      await downloadConnectedCsv(
        "/super-admin/connected-servers/export",
        { from: range.from, to: range.to },
        "connected-servers-summary.csv"
      );
      toast.success("Summary CSV downloaded");
    } catch (err: any) {
      toast.error(err?.message || "Failed to export summary CSV");
    } finally {
      setExporting(false);
    }
  };

  const filteredItems = useMemo(() => {
    const list = data?.items || [];
    const q = search.trim().toLowerCase();
    return list.filter((item) => {
      if (statusFilter === "online" && (!item.online || item.outdated)) return false;
      if (statusFilter === "offline" && item.online) return false;
      if (statusFilter === "outdated" && !item.outdated) return false;
      if (!q) return true;
      return (
        item.company_name.toLowerCase().includes(q) ||
        serverHost(item.remote_url).toLowerCase().includes(q)
      );
    });
  }, [data?.items, search, statusFilter]);

  const workloadChartData = useMemo(
    () =>
      filteredItems.slice(0, 10).map((item) => ({
        name:
          item.company_name.length > 14
            ? `${item.company_name.slice(0, 14)}…`
            : item.company_name,
        Leads: item.metrics?.leads?.total ?? 0,
        "Open Tasks": item.metrics?.tasks?.open ?? 0,
        Clients: item.metrics?.clients?.total ?? 0,
        Staff: item.metrics?.staff?.active ?? 0,
      })),
    [filteredItems]
  );

  const currencyEntries = useMemo(
    () => Object.entries(data?.finance_by_currency || {}),
    [data?.finance_by_currency]
  );
  const [chartCurrency, setChartCurrency] = useState<string>("");
  const activeChartCurrency =
    chartCurrency && data?.finance_by_currency?.[chartCurrency]
      ? chartCurrency
      : currencyEntries[0]?.[0] || "";

  const financeChartData = useMemo(() => {
    if (!activeChartCurrency) return [];
    return filteredItems
      .filter((i) => String(i.currency || "USD").toUpperCase() === activeChartCurrency)
      .slice(0, 10)
      .map((item) => ({
        name:
          item.company_name.length > 14
            ? `${item.company_name.slice(0, 14)}…`
            : item.company_name,
        Invoiced: item.metrics?.finance?.invoices?.total_amount ?? 0,
        Collected: item.metrics?.finance?.payments?.total_amount ?? 0,
        Expenses: item.metrics?.finance?.expenses?.total_amount ?? 0,
      }));
  }, [filteredItems, activeChartCurrency]);

  if (showSkeleton) return <SuperAdminDashboardSkeleton />;

  const servers = data?.servers ?? { total: 0, online: 0, offline: 0, outdated: 0 };
  const totals = data?.totals ?? {
    staff_total: 0, staff_active: 0, clients_total: 0, clients_active: 0, contacts_total: 0,
    leads_total: 0, leads_new_in_period: 0, leads_converted: 0,
    tasks_total: 0, tasks_open: 0, tasks_overdue: 0, tasks_completed_in_period: 0,
    projects_total: 0, projects_active: 0, projects_overdue: 0,
  };

  const kpiCards = [
    {
      title: "Connected Servers",
      value: `${servers.online} / ${servers.total}`,
      sub: `${servers.offline} offline · ${servers.outdated} outdated`,
      icon: Server,
      color: "from-blue-600 to-indigo-600",
    },
    {
      title: "Active Staff",
      value: totals.staff_active,
      sub: `${totals.staff_total} total across servers`,
      icon: UserCheck,
      color: "from-emerald-500 to-teal-500",
    },
    {
      title: "Total Leads",
      value: totals.leads_total,
      sub: `${totals.leads_new_in_period} in period · ${totals.leads_converted} converted`,
      icon: Target,
      color: "from-violet-500 to-purple-500",
    },
    {
      title: "Open Tasks",
      value: totals.tasks_open,
      sub: `${totals.tasks_overdue} overdue · ${totals.tasks_completed_in_period} completed`,
      icon: CheckSquare,
      color: "from-amber-500 to-orange-500",
    },
    {
      title: "Clients & Projects",
      value: `${totals.clients_total} / ${totals.projects_active}`,
      sub: `${totals.contacts_total} contacts · ${totals.projects_overdue} projects overdue`,
      icon: FolderKanban,
      color: "from-cyan-500 to-blue-500",
    },
  ];

  const renderStatusBadge = (item: ConnectedServerItem) => {
    if (!item.online) {
      return (
        <span
          title={item.last_error || "Server unreachable"}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200"
        >
          <WifiOff className="h-3 w-3" />
          Offline{item.metrics ? " (Cached)" : ""}
        </span>
      );
    }
    if (item.outdated) {
      return (
        <span
          title="Deploy Step 1 /api/control/tenants/:id/metrics update on this server"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200"
        >
          <AlertTriangle className="h-3 w-3" />
          Update Needed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <Wifi className="h-3 w-3" />
        Online
      </span>
    );
  };

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Connected Server Analytics</h1>
          <p className="text-gray-500 text-sm mt-1">
            Unified CRM data across all connected client servers (3 min snapshot cache
            {data?.generated_at ? ` · Updated ${formatDistanceToNow(new Date(data.generated_at), { addSuffix: true })}` : ""}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportOverview} disabled={exporting || !servers.total}>
            <Download className="h-3.5 w-3.5 mr-1.5" />
            {exporting ? "Exporting..." : "Export Summary CSV"}
          </Button>
          <Button size="sm" onClick={handleSyncAll} disabled={syncing || isFetching} className="bg-blue-600 hover:bg-blue-700 text-white">
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${syncing || isFetching ? "animate-spin" : ""}`} />
            {syncing ? "Syncing..." : "Sync All Servers"}
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wide">
          <Calendar className="h-3.5 w-3.5" />
          Period:
        </div>
        <div className="flex flex-wrap gap-1.5">
          {DATE_PRESETS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPreset(p.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                preset === p.value
                  ? "bg-blue-600 text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {preset === "custom" && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
            />
            <span className="text-xs text-gray-400">to</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
            />
          </div>
        )}

        <div className="flex-1" />

        <div className="relative min-w-[200px]">
          <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company or host..."
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="text-xs border border-gray-300 rounded-lg px-2.5 py-1.5 bg-white text-gray-700"
        >
          <option value="all">All Statuses</option>
          <option value="online">Online Only</option>
          <option value="offline">Offline Only</option>
          <option value="outdated">Update Needed</option>
        </select>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 p-4 rounded-xl border border-red-200 bg-red-50">
          <p className="text-sm font-medium text-red-700">
            Could not load connected server metrics: {(error as Error).message}
          </p>
          <button onClick={() => refetch()} className="text-sm font-semibold text-red-700 hover:underline shrink-0">
            Retry
          </button>
        </div>
      )}

      {/* Combined KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.title} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
              <div className={`inline-flex p-2 rounded-lg bg-gradient-to-br ${c.color} text-white mb-2.5`}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="text-2xl font-bold text-gray-900 tracking-tight">{c.value}</div>
              <div className="text-xs font-semibold text-gray-600 mt-0.5">{c.title}</div>
              <div className="text-[11px] text-gray-400 mt-0.5">{c.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Currency-wise Finance Summary */}
      {currencyEntries.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {currencyEntries.map(([cur, fin]) => (
            <div key={cur} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
                    <IndianRupee className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-gray-900">Finance Summary ({cur})</h3>
                </div>
                <span className="text-[11px] text-gray-400">{fin.server_count} server(s)</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-gray-400">Total Invoiced</p>
                  <p className="text-sm font-bold text-gray-900">{formatCurrency(fin.invoiced_total, cur)}</p>
                </div>
                <div>
                  <p className="text-gray-400">Collected</p>
                  <p className="text-sm font-bold text-emerald-700">{formatCurrency(fin.collected_total, cur)}</p>
                </div>
                <div>
                  <p className="text-gray-400">Unpaid / Overdue</p>
                  <p className="text-sm font-semibold text-amber-700">
                    {formatCurrency((fin.unpaid_total || 0) + (fin.overdue_total || 0), cur)}
                  </p>
                </div>
                <div>
                  <p className="text-gray-400">Expenses</p>
                  <p className="text-sm font-semibold text-red-600">{formatCurrency(fin.expenses_total, cur)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Charts */}
      {filteredItems.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Users className="h-4 w-4 text-blue-600" />
              CRM Volume by Server
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={workloadChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Leads" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Open Tasks" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Clients" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Staff" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                <IndianRupee className="h-4 w-4 text-emerald-600" />
                Finance Comparison ({activeChartCurrency || "—"})
              </h2>
              {currencyEntries.length > 1 && (
                <select
                  value={activeChartCurrency}
                  onChange={(e) => setChartCurrency(e.target.value)}
                  className="text-xs border border-gray-300 rounded-md px-2 py-1 bg-white"
                >
                  {currencyEntries.map(([cur]) => (
                    <option key={cur} value={cur}>{cur}</option>
                  ))}
                </select>
              )}
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financeChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Invoiced" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Collected" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Expenses" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Server Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Connected Client Servers ({filteredItems.length})</h2>
          <span className="text-xs text-gray-400">Click Inspect Data to view Leads, Tasks, Staff &amp; Finance records</span>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-10 text-center text-sm text-gray-500">
            {servers.total === 0 ? (
              <>
                No separate client servers are connected yet. Go to{" "}
                <Link to="/super-admin/companies" className="text-blue-600 font-semibold hover:underline">
                  Customer → Separate server
                </Link>{" "}
                to link a client server.
              </>
            ) : (
              "No connected servers match the selected filter."
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                  <th className="py-3 px-4 font-semibold">Client / Host</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-3 font-semibold text-right">Staff</th>
                  <th className="py-3 px-3 font-semibold text-right">Clients</th>
                  <th className="py-3 px-3 font-semibold text-right">Leads</th>
                  <th className="py-3 px-3 font-semibold text-right">Tasks (Open/Late)</th>
                  <th className="py-3 px-3 font-semibold text-right">Projects</th>
                  <th className="py-3 px-3 font-semibold text-right">Invoiced / Collected</th>
                  <th className="py-3 px-3 font-semibold">Last Sync</th>
                  <th className="py-3 px-4 font-semibold text-right sticky right-0 z-10 bg-gray-50 border-l border-gray-200 shadow-[-6px_0_10px_-4px_rgba(0,0,0,0.06)]">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredItems.map((item) => {
                  const m = item.metrics;
                  const syncTs = item.last_success_at || item.fetched_at;
                  return (
                    <tr key={item.tenant_id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <Link
                          to={`/super-admin/server-analytics/${item.tenant_id}`}
                          className="font-semibold text-gray-900 hover:text-blue-600 block"
                        >
                          {item.company_name}
                        </Link>
                        <span className="text-xs text-gray-400 font-mono">{serverHost(item.remote_url)}</span>
                      </td>
                      <td className="py-3 px-3">{renderStatusBadge(item)}</td>
                      <td className="py-3 px-3 text-right font-medium text-gray-800">{m?.staff?.active ?? "—"}</td>
                      <td className="py-3 px-3 text-right font-medium text-gray-800">{m?.clients?.total ?? "—"}</td>
                      <td className="py-3 px-3 text-right">
                        <span className="font-semibold text-gray-900">{m?.leads?.total ?? "—"}</span>
                        {m?.leads && range.from && (
                          <span className="block text-[11px] text-indigo-600">+{m.leads.new_in_period} period</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className="font-medium text-gray-900">{m?.tasks?.open ?? "—"}</span>
                        {(m?.tasks?.overdue ?? 0) > 0 && (
                          <span className="ml-1 text-xs font-semibold text-red-600">({m?.tasks?.overdue} late)</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-gray-800">{m?.projects?.active ?? "—"}</td>
                      <td className="py-3 px-3 text-right">
                        <div className="font-semibold text-gray-900">
                          {m?.finance ? formatCurrency(m.finance.invoices?.total_amount, item.currency) : "—"}
                        </div>
                        <div className="text-[11px] text-emerald-700">
                          {m?.finance ? formatCurrency(m.finance.payments?.total_amount, item.currency) : ""}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-gray-500 whitespace-nowrap">
                        {syncTs ? formatDistanceToNow(new Date(syncTs), { addSuffix: true }) : "Never"}
                      </td>
                      <td className="py-3 px-4 text-right sticky right-0 z-10 bg-white border-l border-gray-200 shadow-[-6px_0_10px_-4px_rgba(0,0,0,0.06)]">
                        <Link
                          to={`/super-admin/server-analytics/${item.tenant_id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors"
                        >
                          Inspect Data
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
