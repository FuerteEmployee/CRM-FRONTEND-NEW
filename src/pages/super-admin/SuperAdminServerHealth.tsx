import React, { useMemo, useState } from "react";
import {
  Activity, AlertTriangle, CheckCircle2, Clock, Cpu, Database, HardDrive,
  MemoryStick, Plug, RefreshCw, Timer, XCircle, Gauge, Server,
} from "lucide-react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from "recharts";
import { format, formatDistanceToNow } from "date-fns";
import {
  useSaServerHealth,
  useSaSkeleton,
  SERVER_HEALTH_REFRESH_MS,
  type ServerHealthRange,
  type ServerHealthResponse,
} from "@/lib/superAdminQueries";
import { formatUptime } from "@/lib/serverAnalyticsFormat";
import { SuperAdminDashboardSkeleton } from "@/components/ui/page-skeleton";
import { Button } from "@/components/ui/button";

const RANGES: Array<{ value: ServerHealthRange; label: string }> = [
  { value: "1h", label: "Last 1 hour" },
  { value: "6h", label: "Last 6 hours" },
  { value: "24h", label: "Last 24 hours" },
];

export const formatBytes = (bytes?: number | null) => {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const v = n / Math.pow(1024, i);
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
};

const formatMs = (ms?: number | null) => {
  if (ms == null) return "—";
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  return `${Math.round(ms)} ms`;
};

const pct = (v?: number | null) => (v == null ? "—" : `${Math.round(v)}%`);

// Same thresholds as the backend status (90 % = problem); 75 % = watch it.
const levelText = (v?: number | null) =>
  v == null ? "text-gray-900" : v >= 90 ? "text-red-600" : v >= 75 ? "text-amber-600" : "text-gray-900";

const tick = (t: string) => {
  try {
    return format(new Date(t), "HH:mm");
  } catch {
    return t;
  }
};
const tooltipLabel = (t: any) => {
  try {
    return format(new Date(t), "dd MMM, HH:mm");
  } catch {
    return String(t);
  }
};

const STATUS_STYLE: Record<ServerHealthResponse["status"], { label: string; cls: string; icon: React.ElementType }> = {
  healthy: { label: "Healthy", cls: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: CheckCircle2 },
  degraded: { label: "Needs attention", cls: "bg-amber-50 text-amber-700 border-amber-200", icon: AlertTriangle },
  down: { label: "Down", cls: "bg-red-50 text-red-700 border-red-200", icon: XCircle },
};

const METHOD_CLS: Record<string, string> = {
  GET: "bg-blue-50 text-blue-700",
  POST: "bg-emerald-50 text-emerald-700",
  PUT: "bg-amber-50 text-amber-700",
  PATCH: "bg-amber-50 text-amber-700",
  DELETE: "bg-red-50 text-red-700",
};

function ChartCard({
  title, icon: Icon, iconCls, empty, children,
}: { title: string; icon: React.ElementType; iconCls: string; empty: string | null; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
        <Icon className={`h-4 w-4 ${iconCls}`} />
        {title}
      </h2>
      <div className="h-64">
        {empty ? (
          <div className="h-full flex items-center justify-center text-sm text-gray-400 text-center px-6">{empty}</div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <dt className="text-gray-400 shrink-0">{label}</dt>
      <dd className="font-medium text-gray-800 text-right break-all">{value}</dd>
    </div>
  );
}

export default function SuperAdminServerHealth() {
  const [range, setRange] = useState<ServerHealthRange>("1h");
  const { data, isPending, isFetching, error, refetch } = useSaServerHealth(range);
  const showSkeleton = useSaSkeleton(isPending);

  const systemData = data?.system_series ?? [];
  const requestData = data?.requests.series ?? [];
  const hasRequests = useMemo(() => requestData.some((p) => p.requests_per_min > 0), [requestData]);

  if (showSkeleton) return <SuperAdminDashboardSkeleton />;

  const status = data ? STATUS_STYLE[data.status] : null;
  const StatusIcon = status?.icon;
  const s = data?.requests.summary;
  const disk = data?.disk;

  const kpiCards = data
    ? [
        {
          title: "Uptime",
          value: formatUptime(data.process.uptime_seconds),
          valueCls: "text-gray-900",
          sub: `Since ${format(new Date(data.process.started_at), "dd MMM, HH:mm")}`,
          icon: Clock,
          color: "from-blue-600 to-indigo-600",
        },
        {
          title: "CPU",
          value: pct(data.cpu.used_pct),
          valueCls: levelText(data.cpu.used_pct),
          sub: `CRM process ${pct(data.cpu.process_pct)} · ${data.host.cpu_cores} cores`,
          icon: Cpu,
          color: "from-violet-500 to-purple-500",
        },
        {
          title: "RAM",
          value: pct(data.memory.used_pct),
          valueCls: levelText(data.memory.used_pct),
          sub: `${formatBytes(data.memory.used_bytes)} of ${formatBytes(data.memory.total_bytes)} · CRM ${formatBytes(data.memory.process_rss_bytes)}`,
          icon: MemoryStick,
          color: "from-emerald-500 to-teal-500",
        },
        {
          title: "Disk",
          value: disk?.available ? pct(disk.used_pct) : "—",
          valueCls: disk?.available ? levelText(disk.used_pct) : "text-gray-900",
          sub: disk?.available
            ? `${formatBytes(disk.free_bytes)} free of ${formatBytes(disk.total_bytes)}`
            : (disk as any)?.reason || "Not available",
          icon: HardDrive,
          color: "from-cyan-500 to-blue-500",
        },
        {
          title: "Requests / min",
          value: s ? s.requests_per_min.toLocaleString() : "—",
          valueCls: "text-gray-900",
          sub: s ? `${s.requests.toLocaleString()} API requests in range` : "",
          icon: Activity,
          color: "from-indigo-500 to-blue-600",
        },
        {
          title: "Server Errors",
          value: s ? s.errors.toLocaleString() : "—",
          valueCls: s && s.errors > 0 ? "text-red-600" : "text-gray-900",
          sub: s ? `${s.error_rate_pct}% of requests · ${data.requests.errors_24h} in 24h` : "",
          icon: AlertTriangle,
          color: "from-rose-500 to-red-500",
        },
        {
          title: "Response Time",
          value: formatMs(s?.avg_ms),
          valueCls: "text-gray-900",
          sub: s?.p95_ms != null ? `p95 ${formatMs(s.p95_ms)} · p99 ${formatMs(s.p99_ms)}` : "No requests in range",
          icon: Timer,
          color: "from-amber-500 to-orange-500",
        },
        {
          title: "Active Connections",
          value: data.connections.live_sockets ?? "—",
          valueCls: "text-gray-900",
          sub: `${data.connections.in_flight_requests} request(s) in progress`,
          icon: Plug,
          color: "from-slate-500 to-gray-600",
        },
      ]
    : [];

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Server Health</h1>
          <p className="text-gray-500 text-sm mt-1">
            Live health of this CRM backend · refreshes every {SERVER_HEALTH_REFRESH_MS / 1000} s
            {data?.generated_at ? ` · Updated ${formatDistanceToNow(new Date(data.generated_at), { addSuffix: true })}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            {RANGES.map((r) => (
              <button
                key={r.value}
                onClick={() => setRange(r.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  range === r.value ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <Button size="sm" onClick={() => refetch()} disabled={isFetching} className="bg-blue-600 hover:bg-blue-700 text-white">
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isFetching ? "animate-spin" : ""}`} />
            {isFetching ? "Refreshing..." : "Refresh"}
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 p-4 rounded-xl border border-red-200 bg-red-50">
          <p className="text-sm font-medium text-red-700">
            Could not load server health: {(error as Error).message}
          </p>
          <button onClick={() => refetch()} className="text-sm font-semibold text-red-700 hover:underline shrink-0">
            Retry
          </button>
        </div>
      )}

      {data && status && StatusIcon && (
        <>
          {/* Status strip */}
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border w-fit ${status.cls}`}>
              <StatusIcon className="h-3.5 w-3.5" />
              {status.label}
            </span>
            <p className="text-sm text-gray-600 flex-1">
              {data.problems.length ? data.problems.join(" · ") : "All checks are within normal limits."}
            </p>
            <span className="text-xs text-gray-400 font-mono">
              {data.host.hostname}
              {data.process.pm2_name ? ` · ${data.process.pm2_name}` : ""} · pid {data.process.pid}
            </span>
          </div>

          {/* KPI cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {kpiCards.map((c) => {
              const Icon = c.icon;
              return (
                <div key={c.title} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                  <div className={`inline-flex p-2 rounded-lg bg-gradient-to-br ${c.color} text-white mb-2.5`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className={`text-2xl font-bold tracking-tight ${c.valueCls}`}>{c.value}</div>
                  <div className="text-xs font-semibold text-gray-600 mt-0.5">{c.title}</div>
                  <div className="text-[11px] text-gray-400 mt-0.5">{c.sub}</div>
                </div>
              );
            })}
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <ChartCard
              title="CPU & RAM Usage (%)"
              icon={Cpu}
              iconCls="text-violet-600"
              empty={systemData.length ? null : "The first CPU/RAM reading is taken about a minute after the server starts."}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={systemData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="t" tickFormatter={tick} tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                  <Tooltip labelFormatter={tooltipLabel} formatter={(v: any) => `${v}%`} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="cpu" name="Server CPU" stroke="#6366f1" strokeWidth={2} dot={false} connectNulls />
                  <Line type="monotone" dataKey="process_cpu" name="CRM process CPU" stroke="#a78bfa" strokeWidth={1.5} strokeDasharray="4 3" dot={false} connectNulls />
                  <Line type="monotone" dataKey="mem" name="RAM" stroke="#10b981" strokeWidth={2} dot={false} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Requests & Server Errors"
              icon={Activity}
              iconCls="text-blue-600"
              empty={hasRequests ? null : "No API requests in this period yet."}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={requestData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="t" tickFormatter={tick} tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip labelFormatter={tooltipLabel} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="requests_per_min" name="Requests / min" stroke="#3b82f6" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="errors" name="Server errors (5xx)" stroke="#ef4444" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="client_errors" name="Client errors (4xx)" stroke="#f59e0b" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="API Response Time (ms)"
              icon={Timer}
              iconCls="text-amber-600"
              empty={hasRequests ? null : "No API requests in this period yet."}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={requestData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="t" tickFormatter={tick} tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip labelFormatter={tooltipLabel} formatter={(v: any) => formatMs(v)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="avg_ms" name="Average" stroke="#f59e0b" strokeWidth={2} dot={false} connectNulls />
                  <Line type="monotone" dataKey="p95_ms" name="p95 (slowest 5%)" stroke="#ef4444" strokeWidth={1.5} strokeDasharray="4 3" dot={false} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="CRM Process Memory (MB)"
              icon={Gauge}
              iconCls="text-emerald-600"
              empty={systemData.length ? null : "The first memory reading is taken about a minute after the server starts."}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={systemData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="t" tickFormatter={tick} tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip labelFormatter={tooltipLabel} formatter={(v: any) => `${v} MB`} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="rss_mb" name="Total (RSS)" stroke="#10b981" strokeWidth={2} dot={false} connectNulls />
                  <Line type="monotone" dataKey="heap_mb" name="JS heap" stroke="#06b6d4" strokeWidth={1.5} dot={false} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          {/* Recent errors */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">Recent Server Errors ({data.recent_errors.length})</h2>
              <span className="text-xs text-gray-400">{data.requests.since_start.errors} since the last restart</span>
            </div>
            {data.recent_errors.length === 0 ? (
              <div className="p-10 text-center text-sm text-gray-500">No server errors since the last restart.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                      <th className="py-3 px-4 font-semibold">Time</th>
                      <th className="py-3 px-3 font-semibold">Request</th>
                      <th className="py-3 px-3 font-semibold">Status</th>
                      <th className="py-3 px-3 font-semibold">Message</th>
                      <th className="py-3 px-4 font-semibold text-right">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.recent_errors.map((e, i) => (
                      <tr key={`${e.at}-${i}`} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-3 px-4 text-xs text-gray-500 whitespace-nowrap" title={e.at}>
                          {formatDistanceToNow(new Date(e.at), { addSuffix: true })}
                        </td>
                        <td className="py-3 px-3">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold mr-2 ${METHOD_CLS[e.method] || "bg-gray-100 text-gray-700"}`}>
                            {e.method}
                          </span>
                          <span className="font-mono text-xs text-gray-800">{e.path}</span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
                            {e.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-xs text-gray-600 max-w-md">{e.message || "—"}</td>
                        <td className="py-3 px-4 text-right text-xs text-gray-500 whitespace-nowrap">{formatMs(e.duration_ms)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Slowest routes */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">Slowest API Routes</h2>
              <span className="text-xs text-gray-400">Average since the last restart (routes with 3+ calls)</span>
            </div>
            {data.slowest_routes.length === 0 ? (
              <div className="p-10 text-center text-sm text-gray-500">Not enough API traffic yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                      <th className="py-3 px-4 font-semibold">Route</th>
                      <th className="py-3 px-3 font-semibold text-right">Calls</th>
                      <th className="py-3 px-3 font-semibold text-right">Average</th>
                      <th className="py-3 px-3 font-semibold text-right">Slowest</th>
                      <th className="py-3 px-4 font-semibold text-right">Errors</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.slowest_routes.map((r) => (
                      <tr key={`${r.method} ${r.route}`} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold mr-2 ${METHOD_CLS[r.method] || "bg-gray-100 text-gray-700"}`}>
                            {r.method}
                          </span>
                          <span className="font-mono text-xs text-gray-800">{r.route}</span>
                        </td>
                        <td className="py-3 px-3 text-right font-medium text-gray-800">{r.count.toLocaleString()}</td>
                        <td className="py-3 px-3 text-right font-semibold text-gray-900">{formatMs(r.avg_ms)}</td>
                        <td className="py-3 px-3 text-right text-gray-600">{formatMs(r.max_ms)}</td>
                        <td className={`py-3 px-4 text-right font-medium ${r.errors ? "text-red-600" : "text-gray-400"}`}>{r.errors}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Details */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                <Server className="h-4 w-4 text-blue-600" /> Server
              </h3>
              <dl className="text-xs divide-y divide-gray-50">
                <DetailRow label="Host" value={data.host.hostname} />
                <DetailRow label="System" value={`${data.host.platform} (${data.host.arch})`} />
                <DetailRow label="CPU" value={`${data.host.cpu_model || "—"} · ${data.host.cpu_cores} cores`} />
                <DetailRow label="Load (1/5/15 min)" value={data.host.load_avg.join(" / ")} />
                <DetailRow label="Machine uptime" value={formatUptime(data.host.uptime_seconds)} />
                {data.disk.available && <DetailRow label="Disk checked" value={data.disk.path} />}
              </dl>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                <Activity className="h-4 w-4 text-violet-600" /> CRM Process
              </h3>
              <dl className="text-xs divide-y divide-gray-50">
                <DetailRow label="Node.js" value={data.process.node_version} />
                <DetailRow label="PM2" value={data.process.pm2_name ? `${data.process.pm2_name} (id ${data.process.pm2_id})` : "Not under PM2"} />
                <DetailRow label="Process id" value={data.process.pid} />
                <DetailRow label="Environment" value={data.process.env || "—"} />
                <DetailRow label="Heap" value={`${formatBytes(data.memory.process_heap_used_bytes)} of ${formatBytes(data.memory.process_heap_total_bytes)}`} />
                <DetailRow label="Requests since start" value={data.requests.since_start.requests.toLocaleString()} />
              </dl>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                <Database className="h-4 w-4 text-emerald-600" /> Database
              </h3>
              <dl className="text-xs divide-y divide-gray-50">
                <DetailRow
                  label="Status"
                  value={
                    <span className={data.database.state === "connected" ? "text-emerald-700" : "text-red-600"}>
                      {data.database.state}
                    </span>
                  }
                />
                <DetailRow label="Name" value={data.database.name || "—"} />
                <DetailRow label="Ping" value={formatMs(data.database.ping_ms)} />
                {data.database.stats && (
                  <>
                    <DetailRow label="Collections" value={data.database.stats.collections.toLocaleString()} />
                    <DetailRow label="Documents" value={data.database.stats.objects.toLocaleString()} />
                    <DetailRow label="Data / Storage" value={`${formatBytes(data.database.stats.data_bytes)} / ${formatBytes(data.database.stats.storage_bytes)}`} />
                    <DetailRow label="Indexes" value={formatBytes(data.database.stats.index_bytes)} />
                  </>
                )}
                {data.database.error && <DetailRow label="Error" value={<span className="text-red-600">{data.database.error}</span>} />}
              </dl>
            </div>
          </div>

          <p className="text-[11px] text-gray-400">
            Request and CPU/RAM history is kept in this backend's memory for {data.notes.keep_hours} hours
            (one reading every {data.notes.sample_every_seconds} s). It starts again after a restart, and
            covers only this server — not separately hosted client servers.
          </p>
        </>
      )}
    </div>
  );
}
