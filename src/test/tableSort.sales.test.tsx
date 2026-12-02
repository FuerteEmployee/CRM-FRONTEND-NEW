// Table header arrow sort on the Invoices, Estimates, Proposals and Credit
// Notes lists: clicking a header asks the server for that order (sort/dir in
// the list request, back to page 1), the arrow follows the URL, columns
// without a sort (checkbox, Tags, Actions) get no arrow, and "All" mode sorts
// the full list in the browser.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// The big list pages load slowly on the first render when the whole suite runs.
vi.setConfig({ testTimeout: 20000 });
import { render, screen, fireEvent, waitFor, cleanup, within, configure } from "@testing-library/react";
// These list pages are heavy to render; give async checks more than the 1 s default (flaky under a full run).
configure({ asyncUtilTimeout: 5000 });
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  getInvoices: vi.fn(),
  getProposals: vi.fn(),
  getEstimates: vi.fn(),
  getCreditNotes: vi.fn(),
}));

vi.mock("@/components/layout/DashboardLayout", () => ({ DashboardLayout: ({ children }: any) => <div>{children}</div> }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ user: { _id: "me", email: "me@x.test" }, can: () => true, isAdmin: true, isModuleEnabled: () => true }),
}));
vi.mock("@/context/SettingsContext", () => ({ useSettings: () => ({ getSetting: (_k: string, d: any) => d, settings: {} }) }));
vi.mock("@/context/CurrencyContext", () => ({ useCurrency: () => ({ symbol: "₹", formatAmount: (n: number) => `₹${n}` }) }));
vi.mock("@/api/services/finance.service", () => ({ financeService: { getCurrencies: async () => [] } }));
vi.mock("@/api/services/sales.service", () => ({
  salesService: { getInvoices: h.getInvoices, getProposals: h.getProposals, getInvoiceBranches: async () => [] },
}));
vi.mock("@/api/services/estimate.service", () => ({ estimateService: { getEstimates: h.getEstimates } }));
vi.mock("@/api/services/credit_note.service", () => ({ creditNoteService: { getAll: h.getCreditNotes } }));

import Invoices from "@/pages/Invoices";
import Estimates from "@/pages/Estimates";
import Proposals from "@/pages/Proposals";
import CreditNotes from "@/pages/CreditNotes";

const renderPage = (el: React.ReactNode, url = "/admin/x") => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>{el}</MemoryRouter>
    </QueryClientProvider>,
  );
};
const header = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}$`) });
const arrowOf = (name: string) => header(name).querySelector("[data-sort-arrow]")?.getAttribute("data-sort-arrow");
const lastParams = (fn: any) => fn.mock.calls[fn.mock.calls.length - 1]?.[0];
const page = (data: any[]) => ({ data, total: data.length, page: 1, pages: 1, limit: 10 });

beforeEach(() => {
  try { localStorage.clear(); } catch { /* ignore */ }
  h.getInvoices.mockReset().mockImplementation(async (p: any) => (p ? { ...page([]), statusAgg: [] } : []));
  h.getProposals.mockReset().mockImplementation(async (p: any) => (p ? page([]) : []));
  h.getEstimates.mockReset().mockImplementation(async (p: any) => (p && Object.keys(p).length ? page([]) : []));
  h.getCreditNotes.mockReset().mockImplementation(async (p: any) => (p ? { ...page([]), creditsAvailable: 0 } : []));
});
afterEach(() => cleanup());

describe("Invoices", () => {
  it("header click sends sort/dir and cycles ▲ → ▼ → off", async () => {
    renderPage(<Invoices />);
    await waitFor(() => expect(h.getInvoices).toHaveBeenCalled());
    expect(lastParams(h.getInvoices).sort).toBeUndefined();
    fireEvent.click(header("Party Name"));
    await waitFor(() => expect(lastParams(h.getInvoices)).toMatchObject({ sort: "party", dir: "asc", page: 1 }));
    expect(arrowOf("Party Name")).toBe("asc");
    fireEvent.click(header("Party Name"));
    await waitFor(() => expect(lastParams(h.getInvoices)).toMatchObject({ sort: "party", dir: "desc" }));
    fireEvent.click(header("Total"));
    await waitFor(() => expect(lastParams(h.getInvoices)).toMatchObject({ sort: "total", dir: "asc" }));
    expect(arrowOf("Party Name")).toBe("none");
  });

  it("a sort in the URL is used on load; no arrow on Actions", async () => {
    renderPage(<Invoices />, "/admin/invoices?sort=number&dir=desc");
    await waitFor(() => expect(lastParams(h.getInvoices)).toMatchObject({ sort: "number", dir: "desc" }));
    expect(screen.queryByRole("button", { name: /^Actions/ })).toBeNull();
  });

  it("a column the user can't see (Branch for non-pilot) is ignored", async () => {
    renderPage(<Invoices />, "/admin/invoices?sort=branch&dir=asc");
    await waitFor(() => expect(h.getInvoices).toHaveBeenCalled());
    expect(lastParams(h.getInvoices).sort).toBeUndefined();
  });
});

describe("Estimates", () => {
  it("header click sends sort/dir", async () => {
    renderPage(<Estimates />);
    await waitFor(() => expect(h.getEstimates).toHaveBeenCalled());
    fireEvent.click(header("Company Name"));
    await waitFor(() => expect(lastParams(h.getEstimates)).toMatchObject({ sort: "company", dir: "asc", page: 1 }));
    fireEvent.click(header("Amount"));
    await waitFor(() => expect(lastParams(h.getEstimates)).toMatchObject({ sort: "amount", dir: "asc" }));
  });
});

describe("Proposals", () => {
  it("header click sends sort/dir; Tags has no arrow; To shows the name", async () => {
    h.getProposals.mockImplementation(async (p: any) =>
      p ? page([{ _id: "p1", subject: "Site", rel_id: "665f00000000000000000001", proposal_to: "Acme Ltd", status: 2, total: 10 }]) : [],
    );
    renderPage(<Proposals />);
    expect(await screen.findByText("Acme Ltd")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Tags/ })).toBeNull();
    fireEvent.click(header("Status"));
    await waitFor(() => expect(lastParams(h.getProposals)).toMatchObject({ sort: "status", dir: "asc", page: 1 }));
    fireEvent.click(header("To"));
    await waitFor(() => expect(lastParams(h.getProposals)).toMatchObject({ sort: "to", dir: "asc" }));
  });
});

describe("Credit Notes", () => {
  it("header click sends sort/dir", async () => {
    renderPage(<CreditNotes />);
    await waitFor(() => expect(h.getCreditNotes).toHaveBeenCalled());
    fireEvent.click(header("Remaining Amount"));
    await waitFor(() => expect(lastParams(h.getCreditNotes)).toMatchObject({ sort: "remaining", dir: "asc", page: 1 }));
  });

  it('"All" mode sorts the full list in the browser (numbers in number order, empty last)', async () => {
    h.getCreditNotes.mockImplementation(async (p: any) =>
      p
        ? { ...page([]), creditsAvailable: 0 }
        : [
            { _id: "a", number: "CN-10", client: { company: "Zeta" }, total: 5, status: 1 },
            { _id: "b", number: "CN-9", client: { company: "alpha" }, total: 50, status: 2 },
            { _id: "c", number: "CN-100", client: null, total: 500, status: 3 },
          ],
    );
    renderPage(<CreditNotes />, "/admin/credit-notes?sort=number&dir=asc");
    await waitFor(() => expect(h.getCreditNotes).toHaveBeenCalled());
    const trigger = screen.getAllByRole("combobox")[0];
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "All" }));
    await screen.findByText("CN-100");
    const firstCells = () =>
      screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0].textContent);
    expect(firstCells()).toEqual(["CN-9", "CN-10", "CN-100"]);
    fireEvent.click(header("Customer"));
    await waitFor(() => expect(firstCells()).toEqual(["CN-9", "CN-10", "CN-100"])); // alpha, Zeta, (none) last
    fireEvent.click(header("Customer"));
    await waitFor(() => expect(firstCells()).toEqual(["CN-10", "CN-9", "CN-100"]));
  });
});
