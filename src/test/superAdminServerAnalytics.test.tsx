import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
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
import SuperAdminServerDetails, { buildStatusChips } from "../pages/super-admin/SuperAdminServerDetails";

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

    // Switch to Tasks tab (tabs show their record count: "Tasks 30")
    fireEvent.click(screen.getByRole("button", { name: /^Tasks\b/ }));
    expect(await screen.findByText("Follow Up Client")).toBeInTheDocument();

    // Switch to Finance & Sales -> Expenses sub-tab
    fireEvent.click(screen.getByRole("button", { name: "Finance & Sales" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Expenses\b/ }));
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

  it("shows rupee amounts, opens a tab from a summary card, and checks the server live from the status badge", async () => {
    mocks.get.mockImplementation(async (url: string, opts?: any) => {
      if (url === "/super-admin/connected-servers/t1/metrics") return SAMPLE_OVERVIEW.items[0];
      if (url === "/super-admin/connected-servers/t1/records") {
        const mod = opts?.params?.module;
        if (mod === "payments") {
          return {
            module: "payments", currency: "INR", page: 1, limit: 25, total: 1, total_pages: 1,
            rows: [{ _id: "p1", transactionid: "UTR-778", amount: 35000, client: { company: "Mehta Corp" } }],
          };
        }
        return { module: mod, currency: "INR", page: 1, limit: 25, total: 0, total_pages: 1, rows: [] };
      }
      return {};
    });
    mocks.post.mockResolvedValue({
      tenant_id: "t1", company_name: "Alpha Co", remote_url: "https://alpha.crm.test",
      checked_at: "2026-12-03T10:00:00.000Z", online: true, response_ms: 182, version: "1.2.0",
      uptime_seconds: 7200, server_time: null, company_found: true,
      remote_company: { company_name: "Alpha Remote", status: "active", staff_count: 10 }, error: "",
    });

    wrap(
      <Routes>
        <Route path="/super-admin/server-analytics/:id" element={<SuperAdminServerDetails />} />
      </Routes>,
      "/super-admin/server-analytics/t1"
    );
    expect(await screen.findByText("Alpha Co")).toBeInTheDocument();

    // INR → ₹ with Indian grouping, never $
    expect(screen.getByText("₹50,000.00")).toBeInTheDocument();
    expect(screen.getByText("₹35,000.00")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("$");

    // "Collected" card opens Finance & Sales → Payments
    fireEvent.click(screen.getByRole("button", { name: /^Collected/ }));
    expect(await screen.findByText("UTR-778")).toBeInTheDocument();

    // Click the live status badge → live check popover
    fireEvent.click(screen.getByRole("button", { name: /Online - check live status/ }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/super-admin/connected-servers/t1/live-check", {}));
    expect(await screen.findByText("Server is reachable")).toBeInTheDocument();
    expect(screen.getByText("182 ms")).toBeInTheDocument();
    expect(screen.getByText("v1.2.0")).toBeInTheDocument();
    expect(screen.getByText(/Found · active · 10 staff/)).toBeInTheDocument();
  });

  it("status chips: select shows only that status, select again shows all", async () => {
    mocks.get.mockReset();
    mocks.get.mockImplementation(async (url: string, opts?: any) => {
      if (url === "/super-admin/connected-servers/t1/metrics") return SAMPLE_OVERVIEW.items[0];
      if (url === "/super-admin/connected-servers/t1/records") {
        const st = opts?.params?.status;
        const rows = st === "s1"
          ? [{ _id: "l1", name: "Only New Lead", status: { name: "New" } }]
          : [
              { _id: "l1", name: "Only New Lead", status: { name: "New" } },
              { _id: "l2", name: "Won Lead", status: { name: "Won" } },
            ];
        return { module: opts?.params?.module, currency: "INR", page: 1, limit: 25, total: rows.length, total_pages: 1, rows };
      }
      return {};
    });
    const recordCalls = () =>
      mocks.get.mock.calls.filter(([u]: any[]) => u === "/super-admin/connected-servers/t1/records");

    wrap(
      <Routes>
        <Route path="/super-admin/server-analytics/:id" element={<SuperAdminServerDetails />} />
      </Routes>,
      "/super-admin/server-analytics/t1"
    );
    expect(await screen.findByText("Won Lead")).toBeInTheDocument();

    const group = screen.getByRole("group", { name: "Filter by status" });
    const allChip = within(group).getByRole("button", { name: /^All/ });
    const newChip = within(group).getByRole("button", { name: /^New/ });
    expect(allChip).toHaveAttribute("aria-pressed", "true");
    expect(newChip).toHaveTextContent("12"); // count from the snapshot

    // Select "New" → only New leads
    fireEvent.click(newChip);
    await waitFor(() => expect(screen.queryByText("Won Lead")).not.toBeInTheDocument());
    expect(recordCalls().at(-1)?.[1]?.params?.status).toBe("s1");
    expect(within(group).getByRole("button", { name: /^New/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/Showing only/)).toBeInTheDocument();

    // Click "New" again (deselect) → everything back (served from cache, no status filter)
    fireEvent.click(within(group).getByRole("button", { name: /^New/ }));
    expect(await screen.findByText("Won Lead")).toBeInTheDocument();
    expect(screen.getByText("Only New Lead")).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true");
    expect(within(group).getByRole("button", { name: /^New/ })).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByText(/Showing only/)).not.toBeInTheDocument();

    // Tasks tab: chips with counts from the snapshot; "Show all" link also clears
    fireEvent.click(screen.getByRole("button", { name: /^Tasks\b/ }));
    const taskGroup = await screen.findByRole("group", { name: "Filter by status" });
    fireEvent.click(within(taskGroup).getByRole("button", { name: /^In Progress/ }));
    await waitFor(() => expect(recordCalls().at(-1)?.[1]?.params).toMatchObject({ module: "tasks", status: "2" }));
    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
    await waitFor(() =>
      expect(within(taskGroup).getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true")
    );
  });

  it("Items tab: lists items with rate in ₹, tax and group chips (select / deselect)", async () => {
    mocks.get.mockReset();
    const withItems = {
      ...SAMPLE_OVERVIEW.items[0],
      metrics: {
        ...SAMPLE_OVERVIEW.items[0].metrics,
        items: {
          total: 3,
          by_group: [
            { value: "Raw Material", name: "Raw Material", count: 2 },
            { value: "__none", name: "No group", count: 1 },
          ],
        },
      },
    };
    mocks.get.mockImplementation(async (url: string, opts?: any) => {
      if (url === "/super-admin/connected-servers/t1/metrics") return withItems;
      if (url === "/super-admin/connected-servers/t1/records") {
        const p = opts?.params || {};
        if (p.module !== "items") return { module: p.module, currency: "INR", page: 1, limit: 25, total: 0, total_pages: 1, rows: [] };
        const all = [
          { _id: "i1", name: "Steel Pipe", group: "Raw Material", rate: 450, unit: "kg", hsn_sac_code: "7306", tax: { name: "GST", taxrate: 18 } },
          { _id: "i2", name: "Copper Wire", group: "Raw Material", rate: 900, unit: "m" },
          { _id: "i3", name: "Loose Bolt", rate: 2 },
        ];
        const rows = p.status === "Raw Material" ? all.slice(0, 2) : p.status === "__none" ? all.slice(2) : all;
        return { module: "items", currency: "INR", page: 1, limit: 25, total: rows.length, total_pages: 1, rows };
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

    const itemsTab = screen.getByRole("button", { name: /^Items\b/ });
    expect(itemsTab).toHaveTextContent("3");
    fireEvent.click(itemsTab);

    expect(await screen.findByText("Steel Pipe")).toBeInTheDocument();
    expect(screen.getByText("₹450.00")).toBeInTheDocument();
    expect(screen.getByText("GST 18%")).toBeInTheDocument();
    expect(screen.getByText("7306")).toBeInTheDocument();
    expect(screen.getByText("Loose Bolt")).toBeInTheDocument();

    const group = screen.getByRole("group", { name: "Filter by status" });
    fireEvent.click(within(group).getByRole("button", { name: /^No group/ }));
    await waitFor(() => expect(screen.queryByText("Steel Pipe")).not.toBeInTheDocument());
    expect(screen.getByText("Loose Bolt")).toBeInTheDocument();

    fireEvent.click(within(group).getByRole("button", { name: /^No group/ })); // deselect → all
    expect(await screen.findByText("Steel Pipe")).toBeInTheDocument();
  });

  it("Items tab on an old client server explains that it needs the update", async () => {
    mocks.get.mockReset();
    mocks.get.mockImplementation(async (url: string, opts?: any) => {
      if (url === "/super-admin/connected-servers/t1/metrics") return SAMPLE_OVERVIEW.items[0];
      if (url === "/super-admin/connected-servers/t1/records") {
        if (opts?.params?.module === "items") throw new Error("Unsupported module 'items'. Allowed: leads, tasks");
        return { module: opts?.params?.module, currency: "INR", page: 1, limit: 25, total: 0, total_pages: 1, rows: [] };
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
    fireEvent.click(screen.getByRole("button", { name: /^Items\b/ }));
    expect(await screen.findByText(/runs older software that cannot list/)).toBeInTheDocument();
  });

  it("buildStatusChips gives counts per module", () => {
    const m: any = {
      staff: { total: 10, active: 8 },
      tasks: { by_status: { not_started: 4, in_progress: 10, testing: 0, awaiting_feedback: 0, complete: 16 } },
      finance: { invoices: { by_status: { paid: { count: 6, amount: 35000 }, sent_later: { count: 1, amount: 100 } } } },
      leads: { by_status: [{ status_id: null, name: "Unassigned", count: 2 }, { status_id: "s1", name: "New", count: 5 }] },
    };
    expect(buildStatusChips("staff", m).map((c) => [c.value, c.count])).toEqual([["active", 8], ["inactive", 2]]);
    expect(buildStatusChips("tasks", m).find((c) => c.value === "2")?.count).toBe(10);
    expect(buildStatusChips("invoices", m).map((c) => [c.label, c.count])).toEqual([["Paid", 6], ["Sent Later", 1]]);
    expect(buildStatusChips("leads", m)).toEqual([{ value: "s1", label: "New", count: 5, color: undefined }]);
    expect(buildStatusChips("payments", m)).toEqual([]);
  });

  it("live check on the list shows an unreachable server", async () => {
    // Always the overview: the list refetches after a live check.
    mocks.get.mockReset();
    mocks.get.mockResolvedValue(SAMPLE_OVERVIEW);
    mocks.post.mockResolvedValue({
      tenant_id: "t2", company_name: "Beta Co", remote_url: "https://beta.crm.test",
      checked_at: "2026-12-03T10:00:00.000Z", online: false, response_ms: 10000, version: null,
      uptime_seconds: 0, server_time: null, company_found: false, remote_company: null,
      error: "Could not reach the server (timeout)",
    });

    wrap(<SuperAdminServerAnalytics />);
    expect(await screen.findByText("Beta Co")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Offline \(Cached\) - check live status/ }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/super-admin/connected-servers/t2/live-check", {}));
    expect(await screen.findByText("Server is not reachable")).toBeInTheDocument();
    expect(screen.getByText("Could not reach the server (timeout)")).toBeInTheDocument();
  });
});
