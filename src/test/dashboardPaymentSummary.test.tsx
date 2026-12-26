// Dashboard "Payments" cards (Outstanding / Past Due / Paid) — figures come from
// GET /invoices/payment-summary; shown with the same Invoices permission and
// finance module as the invoice money cards.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, within } from "@testing-library/react";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/components/dashboard/DashboardCalendar", () => ({ DashboardCalendar: () => null })); // has its own test (phase2)
vi.mock("@/hooks/useMinimumLoading", () => ({ useMinimumLoading: () => false }));
vi.mock("@/components/layout/DashboardLayout", () => ({
  DashboardLayout: ({ children }: any) => <div data-testid="layout">{children}</div>,
}));
vi.mock("driver.js", () => ({ driver: () => ({ drive: vi.fn() }) }));
vi.mock("@/context/CurrencyContext", () => ({
  useCurrency: () => ({ symbol: "₹", formatAmount: (n: number) => `₹${Number(n || 0).toFixed(2)}` }),
}));
vi.mock("react-router-dom", async (orig) => ({ ...(await orig<typeof import("react-router-dom")>()), useNavigate: () => vi.fn() }));

let ctx: any;
vi.mock("@/context/PermissionContext", () => ({ usePermissionContext: () => ctx }));

const svc = vi.hoisted(() => ({
  getInvoices: vi.fn(), getInvoicePaymentSummary: vi.fn(), empty: vi.fn(),
}));
vi.mock("@/api/services/sales.service", () => ({
  salesService: { getInvoices: svc.getInvoices, getInvoicePaymentSummary: svc.getInvoicePaymentSummary, getProposals: svc.empty, getExpenses: svc.empty },
}));
vi.mock("@/api/services/estimate.service", () => ({ estimateService: { getEstimates: svc.empty } }));
vi.mock("@/api/services/task.service", () => ({ taskService: { getAll: svc.empty } }));
vi.mock("@/api/services/project.service", () => ({ projectService: { getAll: svc.empty } }));
vi.mock("@/api/services/support.service", () => ({ supportService: { getTickets: svc.empty } }));
vi.mock("@/api/services/utility.service", () => ({ utilityService: {
  getAnnouncements: svc.empty, getTodos: svc.empty, createTodo: svc.empty, updateTodo: svc.empty, getActivityLogs: svc.empty,
} }));
vi.mock("@/api/services/lead.service", () => ({ leadService: { getAll: svc.empty } }));
vi.mock("@/api/services/quotation.service", () => ({ quotationService: { getQuotations: svc.empty } }));
vi.mock("@/api/services/reminder.service", () => ({ reminderService: { getAll: svc.empty } }));

import Dashboard from "../pages/Dashboard";

const ADMIN = { _id: "user-1", firstname: "Asha", admin: true, tenant: { status: "active" } };
function setCtx({ admin = true, perms = {} as Record<string, any>, off = [] as string[] } = {}) {
  ctx = {
    user: { ...ADMIN, admin },
    isAdmin: admin,
    isStaff: !admin,
    permissions: perms,
    canView: (f: string) => admin || !!(perms[f]?.["View(Global)"] || perms[f]?.["View (Own)"]),
    can: (f: string, c: string) => admin || perms[f]?.[c] === true,
    isModuleEnabled: (m: string) => !off.includes(m),
  };
}

const renderDash = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter><Dashboard /></MemoryRouter>
    </QueryClientProvider>,
  );
};
const cardOf = (label: string) => screen.getByText(label).parentElement as HTMLElement;

beforeEach(() => {
  vi.clearAllMocks();
  setCtx();
  svc.empty.mockResolvedValue([]);
  svc.getInvoices.mockResolvedValue([]);
  svc.getInvoicePaymentSummary.mockResolvedValue({
    outstanding: { amount: 3550, count: 5 },
    pastDue: { amount: 2200.5, count: 1 },
    paid: { amount: 1250, count: 4 },
  });
});
afterEach(cleanup);

describe("Dashboard Payments cards", () => {
  it("shows Outstanding / Past Due / Paid amount and count from the server summary", async () => {
    renderDash();
    await waitFor(() => expect(within(cardOf("Money Still Owed")).getByText("₹3550.00")).toBeInTheDocument());
    expect(within(cardOf("Money Still Owed")).getByText("5 invoices")).toBeInTheDocument();
    expect(within(cardOf("Past Due Payment")).getByText("₹2200.50")).toBeInTheDocument();
    expect(within(cardOf("Past Due Payment")).getByText("1 invoice")).toBeInTheDocument();
    expect(within(cardOf("Payments Received")).getByText("₹1250.00")).toBeInTheDocument();
    expect(within(cardOf("Payments Received")).getByText("4 payments")).toBeInTheDocument();
    expect(svc.getInvoicePaymentSummary).toHaveBeenCalledTimes(1);
  });

  it("shows zeros (no NaN / undefined) when the summary fails to load", async () => {
    svc.getInvoicePaymentSummary.mockRejectedValue(new Error("boom"));
    renderDash();
    await screen.findByText("Money Still Owed");
    await waitFor(() => expect(svc.getInvoicePaymentSummary).toHaveBeenCalled());
    const box = screen.getByTestId("payment-summary");
    expect(within(box).getAllByText("₹0.00")).toHaveLength(3);
    expect(box.textContent).not.toMatch(/NaN|undefined|null/);
  });

  it("is hidden and not fetched for staff without Invoices view", async () => {
    setCtx({ admin: false, perms: { Tasks: { "View (Own)": true } } });
    renderDash();
    await screen.findByText("Tasks Not Finished");
    expect(screen.queryByText("Money Still Owed")).toBeNull();
    expect(svc.getInvoicePaymentSummary).not.toHaveBeenCalled();
  });

  it("is hidden and not fetched when the finance module is off", async () => {
    setCtx({ off: ["finance"] });
    renderDash();
    await screen.findByText("Tasks Not Finished");
    expect(screen.queryByText("Payments Received")).toBeNull();
    expect(svc.getInvoicePaymentSummary).not.toHaveBeenCalled();
  });
});
