// Projects list — Bulk Actions > Assign Staff. Renders the REAL Projects page with API
// services mocked (no network). SearchableSelect swapped for checkboxes for jsdom.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const sonner = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), sonner) }));
vi.mock("@/components/layout/DashboardLayout", () => ({ DashboardLayout: ({ children }: any) => <div>{children}</div> }));
vi.mock("@/context/CurrencyContext", () => ({ useCurrency: () => ({ symbol: "₹" }) }));
vi.mock("@/context/SettingsContext", () => ({ useSettings: () => ({ getSetting: (_k: string, d: any) => d, settings: {} }) }));
vi.mock("@/components/ui/searchable-select", () => ({
  SearchableSelect: ({ options, value = [], onValueChange, placeholder }: any) => (
    <div data-testid={`ss-${placeholder}`}>
      {options.map((o: any) => (
        <label key={o.value}>
          <input
            type="checkbox"
            checked={value.includes(o.value)}
            onChange={(e) => onValueChange(e.target.checked ? [...value, o.value] : value.filter((v: string) => v !== o.value))}
          />
          {o.label}
        </label>
      ))}
    </div>
  ),
}));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ user: { _id: "admin", admin: true, email: "a@x.test" }, isAdmin: true, isStaff: false, can: () => true, isModuleEnabled: () => true }),
}));

const api = vi.hoisted(() => ({ getAll: vi.fn(), bulkAssign: vi.fn(), bulkDelete: vi.fn(), update: vi.fn(), assignable: vi.fn() }));
vi.mock("@/api/services/project.service", () => ({
  projectService: { getAll: api.getAll, bulkAssign: api.bulkAssign, bulkDelete: api.bulkDelete, update: api.update, delete: vi.fn() },
}));
vi.mock("@/api/services/staff.service", () => ({ staffService: { getAssignable: api.assignable, getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock("@/hrms/services/hrmsbranchService", () => ({ hrmsbranchService: { getAll: vi.fn().mockResolvedValue({ data: [] }) } }));

import Projects from "@/pages/Projects";

const PROJECTS = [
  { _id: "p1", name: "Website Revamp", status: 2, clientid: { _id: "c1", company: "Acme" }, team: ["s1"], progress: 0, tags: [] },
  { _id: "p2", name: "Office Fitout", status: 3, clientid: { _id: "c2", company: "Zenith" }, team: [], progress: 0, tags: [] },
];

const wrap = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/admin/projects"]}>
        <Routes><Route path="/admin/projects" element={<Projects />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
};

const openBulkWithBothRows = async () => {
  for (const name of ["Website Revamp", "Office Fitout"]) {
    const row = (await screen.findByText(name)).closest("tr")!;
    fireEvent.click(within(row).getByRole("checkbox"));
  }
  fireEvent.click(screen.getByText("Bulk Actions"));
  return screen.findByTestId("ss-Select staff to add as members");
};

beforeEach(() => {
  api.getAll.mockReset().mockResolvedValue({ data: PROJECTS, total: 2, page: 1, pages: 1, limit: 25, statusAgg: [] });
  api.bulkAssign.mockReset().mockResolvedValue({ updated: 2 });
  api.assignable.mockReset().mockResolvedValue([
    { _id: "s1", firstname: "Ravi", lastname: "Kumar", active: true },
    { _id: "s2", firstname: "Priya", lastname: "Shah" },
    { _id: "s3", firstname: "Old", lastname: "Staff", active: false },
  ]);
  sonner.success.mockReset();
  sonner.error.mockReset();
});
afterEach(cleanup);

describe("Projects Bulk Actions > Assign Staff", () => {
  it("hides inactive staff and adds the chosen staff (replace off by default)", async () => {
    wrap();
    const picker = await openBulkWithBothRows();
    await within(picker).findByText("Ravi Kumar");
    expect(within(picker).queryByText("Old Staff")).toBeNull();

    fireEvent.click(within(picker).getByLabelText("Ravi Kumar"));
    fireEvent.click(within(picker).getByLabelText("Priya Shah"));
    expect(screen.getByLabelText("Replace existing members")).toHaveAttribute("aria-checked", "false");
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(api.bulkAssign).toHaveBeenCalledWith(["p1", "p2"], ["s1", "s2"], false));
    expect(sonner.success).toHaveBeenCalledWith("Assigned 2 staff to 2 projects");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Confirm" })).toBeNull());
    await waitFor(() => expect(api.getAll).toHaveBeenCalledTimes(2)); // list refreshed
    expect(api.bulkDelete).not.toHaveBeenCalled();
    expect(api.update).not.toHaveBeenCalled();
  });

  it("sends replace: true when 'Replace existing members' is ticked", async () => {
    wrap();
    const picker = await openBulkWithBothRows();
    fireEvent.click(await within(picker).findByLabelText("Priya Shah"));
    fireEvent.click(screen.getByLabelText("Replace existing members"));
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(api.bulkAssign).toHaveBeenCalledWith(["p1", "p2"], ["s2"], true));
  });
});
