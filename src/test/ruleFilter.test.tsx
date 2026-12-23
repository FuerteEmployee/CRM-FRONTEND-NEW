// "Filter" button (components/ui/rule-filter): rules -> ?filters=, saved
// filters on the server (name required to save, share, default), clear.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, within, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { RuleFilter, ruleFilterParams, ruleProblem, type FilterField, type FilterState } from "@/components/ui/rule-filter";
import { savedFilterService } from "@/api/services/savedFilter.service";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
beforeEach(() => sessionStorage.clear());

const FIELDS: FilterField[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "duedate", label: "Due Date", type: "date" },
  { key: "status", label: "Status", type: "select", options: [{ value: "1", label: "Not Started" }] },
  { key: "today", label: "Today's tasks", type: "preset" },
];

function Host({ onChange }: { onChange: (s: FilterState | null) => void }) {
  const [v, setV] = useState<FilterState | null>(null);
  return <RuleFilter moduleKey="t" fields={FIELDS} value={v} onChange={(s) => { setV(s); onChange(s); }} />;
}
const renderHost = (saved: any[] = []) => {
  vi.spyOn(savedFilterService, "list").mockResolvedValue(saved);
  const onChange = vi.fn();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><Host onChange={onChange} /></QueryClientProvider>);
  return onChange;
};
const openNew = async () => {
  fireEvent.click(screen.getByTestId("rule-filter-t"));
  fireEvent.click(screen.getByText("New Filter"));
  expect(await screen.findByText("Create Filter")).toBeTruthy();
};
const pickRule = async (label: string) => {
  fireEvent.click(screen.getByText("Add Rule"));
  fireEvent.click(await screen.findByRole("option", { name: label }));
};

describe("RuleFilter", () => {
  it("Save Filter is on: Apply and Save stays off until the name is typed, then saves and applies", async () => {
    const create = vi.spyOn(savedFilterService, "create").mockImplementation(async (b: any) => ({ _id: "f1", ...b, is_mine: true, is_default: !!b.is_default }));
    const onChange = renderHost();
    await openNew();
    await pickRule("Name");
    fireEvent.change(within(screen.getByTestId("filter-rule")).getByPlaceholderText("Value"), { target: { value: "  website " } });
    await pickRule("Today's tasks");
    const submit = screen.getByTestId("filter-submit") as HTMLButtonElement;
    expect(submit.textContent).toBe("Apply and Save");
    expect(submit.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/Filter name/), { target: { value: "My web" } });
    fireEvent.click(screen.getByLabelText("Share with other team members?"));
    fireEvent.click(screen.getByLabelText("Mark as default"));
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0]).toEqual({
      module: "t", name: "My web", match: "all", shared: true, is_default: true,
      rules: [{ field: "name", op: "contains", value: "website" }, { field: "today" }],
    });
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const state = onChange.mock.calls.at(-1)[0];
    expect(state).toMatchObject({ name: "My web", id: "f1" });
    expect(JSON.parse(ruleFilterParams(state).filters!)).toEqual({ match: "all", rules: state.rules });
  });

  it("Save Filter off: Apply without saving; Clear removes it", async () => {
    const create = vi.spyOn(savedFilterService, "create");
    const onChange = renderHost();
    await openNew();
    await pickRule("Today's tasks");
    fireEvent.click(screen.getByLabelText("Save Filter"));
    expect(screen.queryByLabelText(/Filter name/)).toBeNull();
    fireEvent.click(screen.getByTestId("filter-submit"));
    expect(create).not.toHaveBeenCalled();
    expect(onChange.mock.calls.at(-1)[0]).toEqual({ match: "all", rules: [{ field: "today" }] });
    expect(screen.getByTestId("rule-filter-t").textContent).toContain("1");
    fireEvent.click(screen.getByTestId("rule-filter-t"));
    fireEvent.click(screen.getByText("Clear Filter"));
    expect(onChange.mock.calls.at(-1)[0]).toBeNull();
  });

  it("an incomplete rule is not applied", async () => {
    const onChange = renderHost();
    await openNew();
    await pickRule("Status");
    fireEvent.click(screen.getByLabelText("Save Filter"));
    fireEvent.click(screen.getByTestId("filter-submit"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("opens with my default filter; the team's shared filters are listed", async () => {
    const onChange = renderHost([
      { _id: "a", name: "Mine", match: "all", rules: [{ field: "today" }], shared: false, is_mine: true, is_default: true },
      { _id: "b", name: "Team overdue", match: "all", rules: [{ field: "today" }], shared: true, is_mine: false, is_default: false, created_by_name: "Ann" },
    ]);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ match: "all", rules: [{ field: "today" }], name: "Mine", id: "a" }));
    fireEvent.click(screen.getByTestId("rule-filter-t"));
    const rows = await screen.findAllByTestId("saved-filter");
    expect(rows.map((r) => r.textContent)).toEqual(["Mine", "Team overdue· Ann"]);
    expect(within(rows[1]).queryByLabelText("Delete Team overdue")).toBeNull(); // not mine
  });

  it("ruleProblem names what is missing", () => {
    expect(ruleProblem({ field: "name", op: "contains", value: "" }, FIELDS[0])).toBeTruthy();
    expect(ruleProblem({ field: "name", op: "empty" }, FIELDS[0])).toBe("");
    expect(ruleProblem({ field: "duedate", op: "between", value: "2026-12-01" }, FIELDS[1])).toBeTruthy();
    expect(ruleProblem({ field: "today" }, FIELDS[3])).toBe("");
    expect(ruleFilterParams(null)).toEqual({});
  });
});
