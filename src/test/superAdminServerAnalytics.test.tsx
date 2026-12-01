import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  downloadCsv: vi.fn(),
}));

vi.mock("@/api/client", () => ({
  apiClient: {
    get: mocks.get,
    post: mocks.post,
  },
}));

vi.mock("@/lib/superAdminQueries", async (orig) => {
  const actual = await orig<typeof import("@/lib/superAdminQueries")>();
  return {
    ...actual,
    useSaSkeleton: () => false,
    downloadConnectedCsv: mocks.downloadCsv,
  };
});

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: any) => <div data-testid="chart">{children}</div>,
  BarChart: ({ children }: any) => <div>{children}</div>,
  Bar: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
  Legend: () => null,
}));

import SuperAdminServerAnalytics from "../pages/super-admin/SuperAdminServerAnalytics";
import SuperAdminServerDetails from "../pages/super-admin/SuperAdminServerDetails";

const SAMPLE_OVERVIEW = {
  cache_ttl_seconds: 180,
  period: null,
  generated_at: "2026-12-01T12:00:00.000Z",
  servers: { total: 2, online: 1, offline: 1, outdated: 0 },
  totals: {
    staff_total: 15,
    staff_active: 12,
    clients_total: 28,
    clients_active: 26,
    contacts_total: 35,
    leads_total: 70,
    leads_new_in_period: 14,
    leads_converted: 17,
    tasks_total: 42,
    tasks_open: 19,
    tasks_overdue: 5,
    tasks_completed_in_period: 7,
    projects_total: 9,
    projects_active: 6,
    projects_overdue: 1,
  },
  finance_by_currency: {
    INR: {
      server_count: 1,
      invoiced_total: 50000,
      invoiced_in_period: 12000,
      paid_total: 35000,
      unpaid_total: 10000,
      overdue_total: 5000,
      collected_total: 35000,
      collected_in_period: 10000,
      expenses_total: 5000,
      expenses_in_period: 1000,
      quotations_total: 20000,
      estimates_total: 8000,
    },
    USD: {
      server_count: 1,
      invoiced_total: 12000,
      invoiced_in_period: 3000,
      paid_total: 9000,
      unpaid_total: 3000,
      overdue_total: 0,
      collected_total: 9000,
      collected_in_period: 3000,
      expenses_total: 1500,
      expenses_in_period: 500,
      quotations_total: 4000,
      estimates_total: 0,
    },
  },
  items: [
    {
      tenant_id: "t1",
      company_name: "Alpha Co",
      status: "active",
      plan_name: "Pro",
      remote_url: "https://alpha.crm.test",
      remote_tenant_id: "r1",
      online: true,
      outdated: false,
      cached: false,
      fetched_at: "2026-12-01T12:00:00.000Z",
      last_success_at: "2026-12-01T12:00:00.000Z",
      last_error: "",
      currency: "INR",
      metrics: {
        server: { version: "1.0.0", uptime_seconds: 7200 },
        staff: { total: 10, active: 8, admins: 2, hrms_only: 1 },
        clients: { total: 20, active: 18, contacts_total: 25, new_in_period: 3 },
        leads: {
          total: 50, converted: 12, junk: 2, lost: 3, total_value: 100000, new_in_period: 10, value_in_period: 25000,
          by_status: [{ status_id: "s1", name: "New", color: "#3b82f6", count: 12 }],
        },
        tasks: { total: 30, open: 14, overdue: 4, created_in_period: 6, completed_in_period: 5 },
        projects: { total: 6, active: 4, overdue: 1 },
        finance: {
          invoices: { total_count: 10, total_amount: 50000, paid_amount: 35000, unpaid_amount: 10000, overdue_amount: 5000 },
          payments: { total_count: 6, total_amount: 35000 },
          expenses: { total_count: 4, total_amount: 5000 },
        },
      },
    },
    {
      tenant_id: "t2",
      company_name: "Beta Co",
      status: "active",
      remote_url: "https://beta.crm.test",
      remote_tenant_id: "r2",
      online: false,
      outdated: false,
      cached: true,
      fetched_at: "2026-12-01T12:00:00.000Z",
      last_success_at: "2026-12-01T11:50:00.000Z",
      last_error: "Timeout",
      currency: "USD",
      metrics: {
        staff: { total: 5, active: 4, admins: 1, hrms_only: 0 },
        clients: { total: 8, active: 8, contacts_total: 10, new_in_period: 2 },
        leads: { total: 20, converted: 5, junk: 0, lost: 1, total_value: 10000, new_in_period: 4, value_in_period: 2000 },
        tasks: { total: 12, open: 5, overdue: 1, created_in_period: 3, completed_in_period: 2 },
        projects: { total: 3, active: 2, overdue: 0 },
        finance: {
          invoices: { total_count: 4, total_amount: 12000 },
          payments: { total_count: 3, total_amount: 9000 },
          expenses: { total_count: 2, total_amount: 1500 },
        },
      },
    },
  ],
};

const wrap = (ui: React.ReactNode, initialPath = "/super-admin/server-analytics") => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
};

describe("Super Admin Connected Server Analytics UI (Step 3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.downloadCsv.mockResolvedValue(undefined);
  });
  afterEach(() => cleanup());

  it("renders combined KPIs, multi-currency finance, filters servers, syncs all, and exports summary CSV", async () => {
    mocks.get.mockResolvedValueOnce(SAMPLE_OVERVIEW);
    mocks.post.mockResolvedValueOnce(SAMPLE_OVERVIEW);

    wrap(<SuperAdminServerAnalytics />);

    expect(await screen.findByText("Alpha Co")).toBeInTheDocument();
    expect(screen.getByText("Beta Co")).toBeInTheDocument();
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    expect(screen.getByText("Finance Summary (INR)")).toBeInTheDocument();
    expect(screen.getByText("Finance Summary (USD)")).toBeInTheDocument();
    expect(screen.getByText("Offline (Cached)")).toBeInTheDocument();

    // Filter by search
    fireEvent.change(screen.getByPlaceholderText("Search company or host..."), {
      target: { value: "beta" },
    });
    expect(screen.queryByText("Alpha Co")).not.toBeInTheDocument();
    expect(screen.getByText("Beta Co")).toBeInTheDocument();

    // Sync All & Export CSV
    fireEvent.click(screen.getByRole("button", { name: /Sync All Servers/i }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/super-admin/connected-servers/sync-all", { from: undefined, to: undefined }));

    fireEvent.click(screen.getByRole("button", { name: /Export Summary CSV/i }));
    await waitFor(() =>
      expect(mocks.downloadCsv).toHaveBeenCalledWith(
        "/super-admin/connected-servers/export",
        { from: undefined, to: undefined },
        "connected-servers-summary.csv"
      )
    );
  });

  it("renders drill-down server page, switches tabs/sub-modules, and exports module CSV", async () => {
    mocks.get.mockImplementation(async (url: string, opts?: any) => {
      if (url === "/super-admin/connected-servers/t1/metrics") return SAMPLE_OVERVIEW.items[0];
      if (url === "/super-admin/connected-servers/t1/records") {
        const mod = opts?.params?.module;
        if (mod === "tasks") {
          return {
            module: "tasks", currency: "INR", page: 1, limit: 25, total: 1, total_pages: 1,
            rows: [{ _id: "tk1", name: "Follow Up Client", category: "To-Do", status: 2, priority: 3, assignees: [] }],
          };
        }
        if (mod === "expenses") {
          return {
            module: "expenses", currency: "INR", page: 1, limit: 25, total: 1, total_pages: 1,
            rows: [{ _id: "ex1", expense_name: "Flight Ticket", category: "Travel", amount: 4500 }],
          };
        }
        return {
          module: "leads", currency: "INR", page: 1, limit: 25, total: 1, total_pages: 1,
          rows: [{ _id: "l1", name: "Rajesh Mehta", company: "Mehta Corp", email: "rajesh@test.com", lead_value: "25000", status: { name: "New" } }],
        };
      }
      return {};
    });

    wrap(
      <Routes>
        <Route path="/super-admin/server-analytics/:id" element={<SuperAdminServerDetails />} />
      </Routes>,
      "/super-admin/server-analytics/t1"
    );

    expect(await screen.findByText("Alpha Co")).toBeInTheDocument();
    expect(await screen.findByText("Rajesh Mehta")).toBeInTheDocument();

    // Switch to Tasks tab
    fireEvent.click(screen.getByRole("button", { name: "Tasks" }));
    expect(await screen.findByText("Follow Up Client")).toBeInTheDocument();

    // Switch to Finance & Sales -> Expenses sub-tab
    fireEvent.click(screen.getByRole("button", { name: "Finance & Sales" }));
    fireEvent.click(await screen.findByRole("button", { name: "Expenses" }));
    expect(await screen.findByText("Flight Ticket")).toBeInTheDocument();

    // Export current module CSV
    fireEvent.click(screen.getByRole("button", { name: /Export expenses CSV/i }));
    await waitFor(() =>
      expect(mocks.downloadCsv).toHaveBeenCalledWith(
        "/super-admin/connected-servers/t1/export",
        expect.objectContaining({ module: "expenses" }),
        "Alpha Co-expenses.csv"
      )
    );
  });
});
