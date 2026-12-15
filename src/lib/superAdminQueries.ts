// Cached data for the Super Admin panel (React Query). Pages that need the
// same data share one request, revisiting a page shows the cached copy at
// once while it refreshes quietly, and a save invalidates everything under
// SA_KEY so every page picks up the change.
import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { apiClient as api } from "@/api/client";
import { getAccessToken, fetchWithTimeout, REQUEST_TIMEOUT_MS } from "@/lib/session";

export const SA_KEY = ["super-admin"] as const;
const STALE_MS = 60 * 1000;

export type TenantListParams = { page: number; limit: number; search?: string; status?: string };

export type ConnectedRangeParams = { from?: string; to?: string; refresh?: boolean };
export type ConnectedModuleKey =
  | "leads"
  | "tasks"
  | "staff"
  | "clients"
  | "invoices"
  | "payments"
  | "expenses"
  | "quotations"
  | "estimates"
  | "projects"
  | "items";

export type ConnectedRecordsParams = {
  module: ConnectedModuleKey;
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  from?: string;
  to?: string;
};

export interface ConnectedServerMetrics {
  tenant?: { _id: string; company_name: string; status: string; currency: string };
  server?: { version?: string; uptime_seconds?: number; server_time?: string | null };
  staff?: { total: number; active: number; admins: number; hrms_only: number };
  clients?: { total: number; active: number; contacts_total: number; new_in_period: number };
  leads?: {
    total: number;
    converted: number;
    junk: number;
    lost: number;
    total_value: number;
    new_in_period: number;
    value_in_period: number;
    by_status?: Array<{ status_id?: string | null; name: string; color: string; count: number }>;
  };
  tasks?: {
    total: number;
    open: number;
    overdue: number;
    created_in_period: number;
    completed_in_period: number;
    by_status?: Record<string, number>;
  };
  projects?: {
    total: number;
    active: number;
    overdue: number;
    by_status?: Record<string, number>;
  };
  items?: { total: number; by_group?: Array<{ value: string; name: string; count: number }> };
  finance?: {
    invoices?: {
      total_count: number;
      total_amount: number;
      in_period_count: number;
      in_period_amount: number;
      paid_count: number;
      paid_amount: number;
      unpaid_count: number;
      unpaid_amount: number;
      partially_paid_count: number;
      partially_paid_amount: number;
      overdue_count: number;
      overdue_amount: number;
      by_status?: Record<string, { count: number; amount: number }>;
    };
    payments?: { total_count: number; total_amount: number; in_period_count: number; in_period_amount: number };
    expenses?: { total_count: number; total_amount: number; in_period_count: number; in_period_amount: number };
    quotations?: { total_count: number; total_amount: number; accepted_count: number; in_period_count: number; in_period_amount: number };
    estimates?: { total_count: number; total_amount: number; accepted_count: number; in_period_count: number; in_period_amount: number };
  };
}

export interface ConnectedServerItem {
  tenant_id: string;
  company_name: string;
  status: string;
  plan_name?: string | null;
  remote_url: string;
  remote_tenant_id: string;
  online: boolean;
  outdated: boolean;
  cached: boolean;
  fetched_at?: string | null;
  last_success_at?: string | null;
  last_error?: string;
  currency: string;
  metrics: ConnectedServerMetrics | null;
}

export interface ConnectedOverviewResponse {
  cache_ttl_seconds: number;
  period: { from: string | null; to: string | null } | null;
  generated_at: string;
  servers: { total: number; online: number; offline: number; outdated: number };
  totals: {
    staff_total: number;
    staff_active: number;
    clients_total: number;
    clients_active: number;
    contacts_total: number;
    leads_total: number;
    leads_new_in_period: number;
    leads_converted: number;
    tasks_total: number;
    tasks_open: number;
    tasks_overdue: number;
    tasks_completed_in_period: number;
    projects_total: number;
    projects_active: number;
    projects_overdue: number;
  };
  finance_by_currency: Record<string, {
    server_count: number;
    invoiced_total: number;
    invoiced_in_period: number;
    paid_total: number;
    unpaid_total: number;
    overdue_total: number;
    collected_total: number;
    collected_in_period: number;
    expenses_total: number;
    expenses_in_period: number;
    quotations_total: number;
    estimates_total: number;
  }>;
  items: ConnectedServerItem[];
}

export interface ConnectedServerRecordsResponse {
  module: ConnectedModuleKey;
  currency: string;
  /** Set when each row's own `currency` was checked against the company's currencies. */
  row_currency_checked?: boolean;
  page: number;
  limit: number;
  total: number;
  total_pages: number;
  rows: Record<string, any>[];
}

export type ServerHealthRange = "1h" | "6h" | "24h";

export interface ServerHealthResponse {
  generated_at: string;
  range: ServerHealthRange;
  status: "healthy" | "degraded" | "down";
  problems: string[];
  process: {
    pid: number;
    node_version: string;
    uptime_seconds: number;
    started_at: string;
    pm2_name: string | null;
    pm2_id: string | null;
    env: string | null;
  };
  host: {
    hostname: string;
    platform: string;
    arch: string;
    cpu_model: string | null;
    cpu_cores: number;
    load_avg: number[];
    uptime_seconds: number;
  };
  cpu: { used_pct: number | null; process_pct: number | null };
  memory: {
    total_bytes: number;
    free_bytes: number;
    used_bytes: number;
    used_pct: number;
    process_rss_bytes: number;
    process_heap_used_bytes: number;
    process_heap_total_bytes: number;
  };
  disk:
    | { available: true; path: string; total_bytes: number; free_bytes: number; used_bytes: number; used_pct: number }
    | { available: false; reason: string };
  database: {
    state: string;
    name: string | null;
    ping_ms: number | null;
    error: string | null;
    stats: { collections: number; objects: number; data_bytes: number; storage_bytes: number; index_bytes: number } | null;
  };
  connections: { in_flight_requests: number; live_sockets: number | null };
  requests: {
    summary: {
      minutes_covered: number;
      requests: number;
      errors: number;
      client_errors: number;
      error_rate_pct: number;
      requests_per_min: number;
      avg_ms: number | null;
      p50_ms: number | null;
      p95_ms: number | null;
      p99_ms: number | null;
      max_ms: number | null;
    };
    last_5_min: { requests: number; errors: number; error_rate_pct: number };
    errors_24h: number;
    since_start: { requests: number; errors: number; client_errors: number };
    series: Array<{
      t: string;
      requests_per_min: number;
      errors: number;
      client_errors: number;
      avg_ms: number | null;
      p95_ms: number | null;
    }>;
  };
  system_series: Array<{
    t: string;
    cpu: number | null;
    process_cpu: number | null;
    mem: number | null;
    rss_mb: number | null;
    heap_mb: number | null;
    loop_ms: number | null;
  }>;
  slowest_routes: Array<{ method: string; route: string; count: number; errors: number; avg_ms: number; max_ms: number }>;
  recent_errors: Array<{ at: string; method: string; path: string; status: number; duration_ms: number; message: string }>;
  notes: { in_memory: boolean; sample_every_seconds: number; keep_hours: number };
}

export const fetchServerHealth = async (range: ServerHealthRange = "1h"): Promise<ServerHealthResponse> => {
  const res: any = await api.get("/super-admin/server-health", { params: { range } });
  if (!res || Array.isArray(res)) throw new Error("No response from server");
  return res;
};

const fetchDashboard = async () => {
  const res: any = await api.get("/super-admin/dashboard");
  // The api client turns a 404/network failure into [] — that's not data.
  if (!res || Array.isArray(res)) throw new Error("No response from server");
  return res;
};
const fetchAllTenants = async () => {
  const res: any = await api.get("/super-admin/tenants");
  return Array.isArray(res) ? res : [];
};
const fetchTenantPage = (params: TenantListParams) => api.get("/super-admin/tenants", { params }) as Promise<any>;
const fetchPlans = async () => {
  const res: any = await api.get("/super-admin/plans");
  return Array.isArray(res) ? res : [];
};
const fetchDismissedAlerts = async () => {
  const res: any = await api.get("/super-admin/alerts/dismissed");
  return Array.isArray(res) ? (res as string[]) : [];
};
export const fetchConnectedOverview = async (params: ConnectedRangeParams = {}): Promise<ConnectedOverviewResponse> => {
  const res: any = await api.get("/super-admin/connected-servers/overview", { params });
  if (!res || Array.isArray(res)) throw new Error("No response from server");
  return res;
};
export const syncAllConnectedServers = async (params: ConnectedRangeParams = {}): Promise<ConnectedOverviewResponse> => {
  return api.post("/super-admin/connected-servers/sync-all", { from: params.from, to: params.to }) as Promise<ConnectedOverviewResponse>;
};
export const fetchConnectedServerDetails = async (id: string, params: ConnectedRangeParams = {}): Promise<ConnectedServerItem> => {
  return api.get(`/super-admin/connected-servers/${id}/metrics`, { params }) as Promise<ConnectedServerItem>;
};
export const fetchConnectedServerRecords = async (id: string, params: ConnectedRecordsParams): Promise<ConnectedServerRecordsResponse> => {
  return api.get(`/super-admin/connected-servers/${id}/records`, { params }) as Promise<ConnectedServerRecordsResponse>;
};

export interface ConnectedServerLiveCheck {
  tenant_id: string;
  company_name: string;
  remote_url: string;
  checked_at: string;
  online: boolean;
  response_ms: number;
  version: string | null;
  uptime_seconds: number;
  server_time: string | null;
  company_found: boolean;
  remote_company: { company_name: string; status: string; staff_count: number } | null;
  error: string;
}
/** Live check of one client server (click on its status badge). */
export const checkConnectedServerLive = async (id: string): Promise<ConnectedServerLiveCheck> => {
  const res: any = await api.post(`/super-admin/connected-servers/${id}/live-check`, {});
  if (!res || Array.isArray(res) || typeof res.online !== "boolean") throw new Error("No response from server");
  return res;
};

export const downloadConnectedCsv = async (
  endpoint: string,
  params: Record<string, string | number | undefined>,
  fallbackFilename: string,
) => {
  const baseUrl = (import.meta as any).env?.VITE_API_URL || "/api";
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v) !== "") qs.set(k, String(v));
  });
  const query = qs.toString();
  const url = `${baseUrl}${endpoint}${query ? `?${query}` : ""}`;
  const token = getAccessToken();
  const res = await fetchWithTimeout(
    url,
    {
      method: "GET",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
    },
    REQUEST_TIMEOUT_MS,
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const disp = res.headers.get("content-disposition") || "";
  const match = disp.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
};

export const saQueries = {
  dashboard: { queryKey: [...SA_KEY, "dashboard"], queryFn: fetchDashboard, staleTime: STALE_MS },
  allTenants: { queryKey: [...SA_KEY, "tenants", "all"], queryFn: fetchAllTenants, staleTime: STALE_MS },
  plans: { queryKey: [...SA_KEY, "plans"], queryFn: fetchPlans, staleTime: STALE_MS },
  dismissedAlerts: { queryKey: [...SA_KEY, "alerts", "dismissed"], queryFn: fetchDismissedAlerts, staleTime: STALE_MS },
};

export const useSaDashboard = () => useQuery(saQueries.dashboard);
export const useSaAllTenants = () => useQuery(saQueries.allTenants);
export const useSaPlans = () => useQuery(saQueries.plans);
export const useSaDismissedAlerts = () => useQuery(saQueries.dismissedAlerts);
export const useSaConnectedOverview = (params: ConnectedRangeParams = {}) =>
  useQuery({
    queryKey: [...SA_KEY, "connected-servers", "overview", params.from || "", params.to || ""],
    queryFn: () => fetchConnectedOverview(params),
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
  });
export const useSaConnectedServerDetails = (id: string, params: ConnectedRangeParams = {}) =>
  useQuery({
    queryKey: [...SA_KEY, "connected-servers", "details", id, params.from || "", params.to || ""],
    queryFn: () => fetchConnectedServerDetails(id, params),
    enabled: Boolean(id),
    staleTime: STALE_MS,
  });
export const useSaConnectedServerRecords = (id: string, params: ConnectedRecordsParams, enabled = true) =>
  useQuery({
    queryKey: [...SA_KEY, "connected-servers", "records", id, params],
    queryFn: () => fetchConnectedServerRecords(id, params),
    enabled: Boolean(id && enabled),
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
  });

// Server Health refreshes itself every 30 s while the page is open.
export const SERVER_HEALTH_REFRESH_MS = 30 * 1000;
export const serverHealthQuery = (range: ServerHealthRange) => ({
  queryKey: [...SA_KEY, "server-health", range],
  queryFn: () => fetchServerHealth(range),
  staleTime: 15 * 1000,
});
export const useSaServerHealth = (range: ServerHealthRange) =>
  useQuery({
    ...serverHealthQuery(range),
    refetchInterval: SERVER_HEALTH_REFRESH_MS,
    placeholderData: keepPreviousData,
  });

// Customer table: keeps the previous page's rows on screen while the next
// page/search loads, instead of blanking the table.
export const useSaTenantPage = (params: TenantListParams) =>
  useQuery({
    queryKey: [...SA_KEY, "tenants", "page", params],
    queryFn: () => fetchTenantPage(params),
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
  });

/** Refetch every Super Admin query (after a create/edit/renew/suspend/dismiss). */
export const useInvalidateSa = () => {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: SA_KEY });
};

/** Start loading a page's data when its sidebar link is hovered. */
export const prefetchSaPage = (qc: QueryClient, path: string) => {
  const first: TenantListParams = { page: 1, limit: 25 };
  const byPath: Record<string, () => unknown> = {
    "/super-admin/dashboard": () => qc.prefetchQuery(saQueries.dashboard),
    "/super-admin/companies": () => {
      qc.prefetchQuery({ queryKey: [...SA_KEY, "tenants", "page", first], queryFn: () => fetchTenantPage(first), staleTime: STALE_MS });
      qc.prefetchQuery(saQueries.plans);
    },
    "/super-admin/plans": () => qc.prefetchQuery(saQueries.plans),
    "/super-admin/billing": () => {
      qc.prefetchQuery(saQueries.allTenants);
      qc.prefetchQuery(saQueries.dashboard);
    },
    "/super-admin/alerts": () => {
      qc.prefetchQuery(saQueries.allTenants);
      qc.prefetchQuery(saQueries.dismissedAlerts);
    },
    "/super-admin/server-analytics": () =>
      qc.prefetchQuery({
        queryKey: [...SA_KEY, "connected-servers", "overview", "", ""],
        queryFn: () => fetchConnectedOverview({}),
        staleTime: STALE_MS,
      }),
    "/super-admin/server-health": () => qc.prefetchQuery(serverHealthQuery("1h")),
  };
  byPath[path]?.();
};

// One skeleton rule for every Super Admin page: shown only while the page's
// data is actually loading (never for cached data), and for at least
// SKELETON_MIN_MS so a fast load doesn't flicker.
const SKELETON_MIN_MS = 300;
export const useSaSkeleton = (pending: boolean) => {
  const [show, setShow] = useState(pending);
  const startedAt = useRef(pending ? Date.now() : 0);
  useEffect(() => {
    if (pending) {
      if (!startedAt.current) startedAt.current = Date.now();
      setShow(true);
      return;
    }
    if (!startedAt.current) {
      setShow(false);
      return;
    }
    const left = Math.max(0, SKELETON_MIN_MS - (Date.now() - startedAt.current));
    const t = setTimeout(() => {
      startedAt.current = 0;
      setShow(false);
    }, left);
    return () => clearTimeout(t);
  }, [pending]);
  return show;
};
