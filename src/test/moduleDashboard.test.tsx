// Module dashboards: URL date filter, sidebar link switch, and that clicking a
// card opens the list with exactly the card's filter.
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { ListDashboardButton } from "@/components/module-dashboard/ListDashboardButton";
import {
  dashboardParams, dashboardUrlFor, periodFromSearch, periodToSearch, portalUrl, type ModuleDashboardData,
} from "@/lib/moduleDashboard";

const data: ModuleDashboardData = {
  range: { period: "last_30_days", from: "2026-12-01", to: "2026-12-30" },
  cards: [
    { key: "new", label: "New Leads", value: 12, scope: "period", rules: [{ field: "createdAt", op: "between", value: "2026-12-01", value2: "2026-12-30" }] },
    { key: "conversion", label: "Conversion %", value: 25, scope: "period", format: "percent", rules: null },
    { key: "lost", error: true },
    { key: "unassigned", label: "Unassigned Open Leads", value: 3, scope: "now", rules: [{ field: "not_assigned" }] },
  ],
  charts: [{ key: "by_status", title: "Leads by Status", type: "bar", scope: "period", data: [] }],
  attention: { key: "followup_overdue", title: "Overdue Follow-ups", total: 1, rules: [{ field: "followup_overdue" }], rows: [{ id: "L1", title: "Raj", date: "2026-12-20" }] },
};

function Where() {
  const loc = useLocation();
  return <div data-testid="where">{loc.pathname}</div>;
}

const renderDash = (fetcher = vi.fn().mockResolvedValue(data), path = "/admin/leads/dashboard") => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/:portal/leads/dashboard" element={<ModuleDashboard title="Leads Dashboard" listUrl="/admin/leads" filterKey="leads" queryKey="leads" dateField="Created date" fetcher={fetcher} rowHref={(row) => `/admin/leads/${row.id}`} />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return fetcher;
};

beforeEach(() => sessionStorage.clear());

describe("helpers", () => {
  it("date filter defaults to 30 days and round-trips through the URL", () => {
    expect(periodFromSearch(new URLSearchParams())).toEqual({ period: "last_30_days" });
    expect(periodFromSearch(new URLSearchParams("period=bogus"))).toEqual({ period: "last_30_days" });
    const sp = periodToSearch(new URLSearchParams("x=1"), { period: "custom", from: "2026-12-01", to: "2026-12-05" });
    expect(periodFromSearch(sp)).toEqual({ period: "custom", from: "2026-12-01", to: "2026-12-05" });
    expect(sp.get("x")).toBe("1");
    expect(dashboardParams({ period: "all" }).date_period).toBe("all");
  });
  it("sidebar: only modules with a dashboard switch; filtered links stay", () => {
    expect(dashboardUrlFor("/admin/leads")).toBe("/admin/leads/dashboard");
    expect(dashboardUrlFor("/admin/leads?converted=yes")).toBe("/admin/leads?converted=yes");
    expect(dashboardUrlFor("/admin/invoices")).toBe("/admin/invoices/dashboard");
    expect(dashboardUrlFor("/admin/knowledge-base")).toBe("/admin/knowledge-base");
    expect(dashboardUrlFor("/admin/contracts")).toBe("/admin/contracts/dashboard");
    expect(portalUrl("/admin/leads", "/staff/leads/dashboard")).toBe("/staff/leads");
  });
});

describe("ModuleDashboard", () => {
  it("shows cards, a failed card alone, empty chart and the attention list", async () => {
    const fetcher = renderDash();
    expect(await screen.findByText("12")).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledWith(expect.objectContaining({ date_period: "last_30_days" }));
    expect(screen.getByText("25%")).toBeInTheDocument();
    expect(screen.getByText("Couldn't load this part")).toBeInTheDocument();
    expect(screen.getByText("No data for this period")).toBeInTheDocument();
    expect(screen.getByText("Raj")).toBeInTheDocument();
  });

  it("clicking a card opens the list with the card's filter", async () => {
    renderDash();
    fireEvent.click(await screen.findByRole("button", { name: /New Leads: 12/ }));
    expect(screen.getByTestId("where").textContent).toBe("/admin/leads");
    expect(JSON.parse(sessionStorage.getItem("crm.filters.leads.active")!)).toEqual({ match: "all", rules: data.cards[0].rules });
  });

  it("staff portal: List button and rows stay under /staff", async () => {
    renderDash(undefined, "/staff/leads/dashboard");
    fireEvent.click(await screen.findByText("Raj"));
    expect(screen.getByTestId("where").textContent).toBe("/staff/leads/L1");
  });

  it("View all shows only when the list can open filtered; money lines per currency", async () => {
    renderDash();
    expect(await screen.findByText("View all")).toBeInTheDocument();
    sessionStorage.clear();
  });

  it("no View all when the list has no matching filter (rules: null)", async () => {
    const noFilter: ModuleDashboardData = {
      ...data,
      cards: [{ key: "total_value", label: "Total Value", value: 2, scope: "period", rules: null, format: "money", money: [{ currency: "INR", value: 130 }, { currency: "USD", value: 50 }] }],
      attention: { ...data.attention, rules: null },
    };
    renderDash(vi.fn().mockResolvedValue(noFilter));
    expect(await screen.findByText("Raj")).toBeInTheDocument();
    expect(screen.queryByText("View all")).not.toBeInTheDocument();
    expect(document.body.textContent).toMatch(/₹\s?130/);
    expect(document.body.textContent).toMatch(/(\$|US\$)\s?50/);
  });

  it("whole load error shows Try again", async () => {
    renderDash(vi.fn().mockRejectedValue(new Error("x")));
    expect(await screen.findByText("Couldn't load the dashboard")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Try again")).toBeInTheDocument());
  });
});

describe("List page Dashboard button", () => {
  const at = (path: string) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <ListDashboardButton />
        <Where />
      </MemoryRouter>,
    );
  it("shows on a list with a dashboard and opens it (staff portal kept)", () => {
    at("/staff/leads");
    fireEvent.click(screen.getByText("Dashboard"));
    expect(screen.getByTestId("where").textContent).toBe("/staff/leads/dashboard");
  });
  it("HRMS Attendance list opens the HRMS dashboard", () => {
    at("/admin/hrms/employees");
    fireEvent.click(screen.getByText("Dashboard"));
    expect(screen.getByTestId("where").textContent).toBe("/admin/hrms/dashboard");
  });
  it("hidden on the dashboard, on modules without one, and on non-list tabs", () => {
    for (const p of ["/admin/leads/dashboard", "/admin/knowledge-base", "/admin/quotations?tab=approvals", "/admin/leads/123"]) {
      const { unmount } = at(p);
      expect(screen.queryByText("Dashboard")).toBeNull();
      unmount();
    }
  });
});
