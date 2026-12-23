// "Filter" button (components/ui/rule-filter): rules -> ?filters=, saved filters, clear.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { useState } from "react";
import { RuleFilter, ruleFilterParams, ruleProblem, type FilterField, type FilterState } from "@/components/ui/rule-filter";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
beforeEach(() => localStorage.clear());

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

const pickRule = async (label: string) => {
  fireEvent.click(screen.getByText("Add Rule"));
  fireEvent.click(await screen.findByRole("option", { name: label }));
};

describe("RuleFilter", () => {
  it("New Filter -> Add Rule -> value -> Apply sends the rule; badge shows the count; Clear removes it", async () => {
    const onChange = vi.fn();
    render(<Host onChange={onChange} />);
    fireEvent.click(screen.getByTestId("rule-filter-t"));
    expect(screen.getByText("Clear Filter").closest("button")!.disabled).toBe(true);
    fireEvent.click(screen.getByText("New Filter"));
    expect(await screen.findByText("Create Filter")).toBeTruthy();

    await pickRule("Name");
    const row = screen.getByTestId("filter-rule");
    expect(within(row).getByText("contains")).toBeTruthy();
    fireEvent.change(within(row).getByPlaceholderText("Value"), { target: { value: "  website " } });
    await pickRule("Today's tasks");
    fireEvent.click(screen.getByText("Apply"));

    const state = onChange.mock.calls.at(-1)[0];
    expect(state.rules).toEqual([{ field: "name", op: "contains", value: "website" }, { field: "today" }]);
    expect(JSON.parse(ruleFilterParams(state).filters!)).toEqual({ match: "all", rules: state.rules });
    expect(screen.getByTestId("rule-filter-t").textContent).toContain("2");

    fireEvent.click(screen.getByTestId("rule-filter-t"));
    fireEvent.click(screen.getByText("Clear Filter"));
    expect(onChange.mock.calls.at(-1)[0]).toBeNull();
  });

  it("an incomplete rule is not applied", async () => {
    const onChange = vi.fn();
    render(<Host onChange={onChange} />);
    fireEvent.click(screen.getByTestId("rule-filter-t"));
    fireEvent.click(screen.getByText("New Filter"));
    await pickRule("Status");
    fireEvent.click(screen.getByText("Apply"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("Save & Apply keeps the filter under its name for next time", async () => {
    const onChange = vi.fn();
    render(<Host onChange={onChange} />);
    fireEvent.click(screen.getByTestId("rule-filter-t"));
    fireEvent.click(screen.getByText("New Filter"));
    await pickRule("Today's tasks");
    fireEvent.change(screen.getByLabelText("Filter name (to save it)"), { target: { value: "Today" } });
    fireEvent.click(screen.getByText("Save & Apply"));
    expect(JSON.parse(localStorage.getItem("crm.filters.t")!)[0]).toMatchObject({ name: "Today", rules: [{ field: "today" }] });
    expect(JSON.parse(localStorage.getItem("crm.filters.t.active") || "null")).toBeNull(); // Host keeps its own state
    fireEvent.click(screen.getByTestId("rule-filter-t"));
    expect(screen.getByText("Today")).toBeTruthy();
  });

  it("ruleProblem names what is missing", () => {
    expect(ruleProblem({ field: "name", op: "contains", value: "" }, FIELDS[0])).toBeTruthy();
    expect(ruleProblem({ field: "name", op: "empty" }, FIELDS[0])).toBe("");
    expect(ruleProblem({ field: "duedate", op: "between", value: "2026-12-01" }, FIELDS[1])).toBeTruthy();
    expect(ruleProblem({ field: "today" }, FIELDS[3])).toBe("");
    expect(ruleFilterParams(null)).toEqual({});
  });
});
