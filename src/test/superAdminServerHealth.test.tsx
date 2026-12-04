import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("@/api/client", () => ({ apiClient: { get: mocks.get } }));

vi.mock("@/lib/superAdminQueries", async (orig) => {
  const actual = await orig<typeof import("@/lib/superAdminQueries")>();
  return { ...actual, useSaSkeleton: () => false };
});

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: any) => <div data-testid="chart">{children}</div>,
  LineChart: ({ children }: any) => <div>{children}</div>,
  Line: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
  Legend: () => null,
}));

import SuperAdminServerHealth, { formatBytes } from "../pages/super-admin/SuperAdminServerHealth";

const NOW = new Date().toISOString();

const SAMPLE = {
  generated_at: NOW,
  range: "1h",
  status: "degraded",
  problems: ["RAM at 92%"],
  process: { pid: 4242, node_version: "v20.11.0", uptime_seconds: 90061, started_at: NOW, pm2_name: "crm-backend", pm2_id: "0", env: "production" },
  host: { hostname: "ip-10-0-0-5", platform: "Linux 6.1", arch: "x64", cpu_model: "Intel Xeon", cpu_cores: 2, load_avg: [0.5, 0.4, 0.3], uptime_seconds: 864000 },
  cpu: { used_pct: 37.2, process_pct: 12.4 },
  memory: {
    total_bytes: 4 * 1024 ** 3, free_bytes: 0.32 * 1024 ** 3, used_bytes: 3.68 * 1024 ** 3, used_pct: 92,
    process_rss_bytes: 300 * 1024 ** 2, process_heap_used_bytes: 150 * 1024 ** 2, process_heap_total_bytes: 200 * 1024 ** 2,
  },
  disk: { available: true, path: "/var/www", total_bytes: 50 * 1024 ** 3, free_bytes: 20 * 1024 ** 3, used_bytes: 30 * 1024 ** 3, used_pct: 60 },
  database: { state: "connected", name: "crmdb", ping_ms: 4.2, error: null, stats: { collections: 120, objects: 50000, data_bytes: 1024 ** 3, storage_bytes: 512 * 1024 ** 2, index_bytes: 64 * 1024 ** 2 } },
  connections: { in_flight_requests: 3, live_sockets: 17 },
  requests: {
    summary: { minutes_covered: 60, requests: 1200, errors: 6, client_errors: 30, error_rate_pct: 0.5, requests_per_min: 20, avg_ms: 85, p50_ms: 40, p95_ms: 410, p99_ms: 1250, max_ms: 3000 },
    last_5_min: { requests: 100, errors: 0, error_rate_pct: 0 },
    errors_24h: 9,
    since_start: { requests: 5000, errors: 9, client_errors: 80 },
    series: [{ t: NOW, requests_per_min: 20, errors: 1, client_errors: 2, avg_ms: 85, p95_ms: 410 }],
  },
  system_series: [{ t: NOW, cpu: 37, process_cpu: 12, mem: 92, rss_mb: 300, heap_mb: 150, loop_ms: 12 }],
  slowest_routes: [{ method: "GET", route: "/api/reports/sales", count: 40, errors: 1, avg_ms: 1450, max_ms: 3000 }],
  recent_errors: [{ at: NOW, method: "POST", path: "/api/invoices/:id/email", status: 500, duration_ms: 230, message: "SMTP timeout" }],
  notes: { in_memory: true, sample_every_seconds: 60, keep_hours: 24 },
};

const wrap = (ui: React.ReactNode) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/super-admin/server-health"]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
};

describe("Super Admin Server Health", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it("shows status, stat cards, charts, errors, slow routes and details", async () => {
    mocks.get.mockResolvedValue(SAMPLE);
    wrap(<SuperAdminServerHealth />);

    expect(await screen.findByText("Needs attention")).toBeInTheDocument();
    expect(screen.getByText("RAM at 92%")).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith("/super-admin/server-health", { params: { range: "1h" } });

    // Stat cards
    expect(screen.getByText("1d 1h")).toBeInTheDocument(); // uptime 90061 s
    expect(screen.getByText("37%")).toBeInTheDocument(); // CPU
    expect(screen.getByText("92%")).toHaveClass("text-red-600"); // RAM over 90 %
    expect(screen.getByText("60%")).toBeInTheDocument(); // disk
    expect(screen.getByText("85 ms")).toBeInTheDocument(); // avg response
    expect(screen.getByText("p95 410 ms · p99 1.25 s")).toBeInTheDocument();
    expect(screen.getByText("17")).toBeInTheDocument(); // live sockets

    // 4 charts rendered
    expect(screen.getAllByTestId("chart")).toHaveLength(4);

    // Error + slow route tables
    expect(screen.getByText("/api/invoices/:id/email")).toBeInTheDocument();
    expect(screen.getByText("SMTP timeout")).toBeInTheDocument();
    expect(screen.getByText("/api/reports/sales")).toBeInTheDocument();
    expect(screen.getByText("1.45 s")).toBeInTheDocument();

    // Details
    expect(screen.getByText("crm-backend (id 0)")).toBeInTheDocument();
    expect(screen.getByText("crmdb")).toBeInTheDocument();
  });

  it("switches range and refreshes", async () => {
    mocks.get.mockResolvedValue(SAMPLE);
    wrap(<SuperAdminServerHealth />);
    await screen.findByText("Needs attention");

    fireEvent.click(screen.getByRole("button", { name: "Last 24 hours" }));
    await waitFor(() =>
      expect(mocks.get).toHaveBeenCalledWith("/super-admin/server-health", { params: { range: "24h" } })
    );

    // The button is disabled while a fetch is running.
    const refresh = await screen.findByRole("button", { name: "Refresh" });
    await waitFor(() => expect(refresh).not.toBeDisabled());
    const before = mocks.get.mock.calls.length;
    fireEvent.click(refresh);
    await waitFor(() => expect(mocks.get.mock.calls.length).toBeGreaterThan(before));
  });

  it("shows empty states before the first sample and with no traffic", async () => {
    mocks.get.mockResolvedValue({
      ...SAMPLE,
      status: "healthy",
      problems: [],
      system_series: [],
      recent_errors: [],
      slowest_routes: [],
      requests: { ...SAMPLE.requests, series: [{ ...SAMPLE.requests.series[0], requests_per_min: 0 }] },
    });
    wrap(<SuperAdminServerHealth />);
    expect(await screen.findByText("Healthy")).toBeInTheDocument();
    expect(screen.getByText("All checks are within normal limits.")).toBeInTheDocument();
    expect(screen.getByText("No server errors since the last restart.")).toBeInTheDocument();
    expect(screen.getByText("Not enough API traffic yet.")).toBeInTheDocument();
    expect(screen.queryAllByTestId("chart")).toHaveLength(0);
  });

  it("shows the error banner when the API fails", async () => {
    mocks.get.mockRejectedValue(new Error("Access denied. Super Admin only."));
    wrap(<SuperAdminServerHealth />);
    expect(await screen.findByText(/Could not load server health: Access denied/)).toBeInTheDocument();
  });

  it("formats bytes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(4 * 1024 ** 3)).toBe("4.0 GB");
  });
});
