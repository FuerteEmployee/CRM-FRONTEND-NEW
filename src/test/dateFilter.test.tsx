// The shared date filter: periods in India time, the dropdown, and Projects list wiring.
import { useState } from "react";
import { readFileSync } from "node:fs";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { DateFilter } from "@/components/ui/date-filter";
import { ALL_DATES, DATE_PERIODS, companyYmd, dateFilterDays, dateFilterParams, inDateFilter, type DateFilterValue, type DatePeriod } from "@/lib/dateRange";

const now = new Date("2026-12-25T20:00:00Z"); // 26 Dec 01:30 in India
const days = (period: DatePeriod, at = now) => Object.values(dateFilterDays({ period }, at) || {});

describe("date periods (same results as Backend tests/dateFilter.test.js)", () => {
  it("counts today and uses India's day", () => {
    expect(days("today")).toEqual(["2026-12-26", "2026-12-26"]);
    expect(days("yesterday")).toEqual(["2026-12-25", "2026-12-25"]);
    expect(days("last_7_days")).toEqual(["2026-12-20", "2026-12-26"]);
    expect(days("last_9_days")).toEqual(["2026-12-18", "2026-12-26"]);
    expect(days("last_15_days")).toEqual(["2026-12-12", "2026-12-26"]);
    expect(days("last_30_days")).toEqual(["2026-11-27", "2026-12-26"]);
    expect(days("last_3_months")).toEqual(["2026-09-26", "2026-12-26"]);
    expect(days("last_12_months")).toEqual(["2025-12-26", "2026-12-26"]);
    expect(days("last_3_months", new Date("2026-05-31T06:00:00Z"))[0]).toBe("2026-02-28");
  });

  it("custom includes both end days; a record without a date never matches", () => {
    const f: DateFilterValue = { period: "custom", from: "2026-01-10", to: "2026-01-12" };
    expect(inDateFilter("2026-01-09T18:30:00Z", f)).toBe(true); // 10 Jan 00:00 in India
    expect(inDateFilter("2026-01-09T18:29:59Z", f)).toBe(false);
    expect(inDateFilter("2026-01-12T18:29:59Z", f)).toBe(true);
    expect(inDateFilter("2026-01-12", f)).toBe(true);
    expect(inDateFilter(null, f)).toBe(false);
    expect(inDateFilter("rubbish", f)).toBe(false);
    expect(inDateFilter(null, ALL_DATES)).toBe(true);
    expect(companyYmd("")).toBe("");
  });

  it("params for the API", () => {
    expect(dateFilterParams(ALL_DATES)).toEqual({});
    expect(dateFilterParams({ period: "last_9_days" })).toEqual({ date_period: "last_9_days" });
    expect(dateFilterParams({ period: "custom", from: "a", to: "b" })).toEqual({ date_period: "custom", date_from: "a", date_to: "b" });
  });
});

describe("DateFilter", () => {
  const Harness = ({ onChange }: { onChange: (v: DateFilterValue) => void }) => {
    const [v, set] = useState<DateFilterValue>(ALL_DATES);
    return <DateFilter value={v} onChange={(x) => { set(x); onChange(x); }} field="Invoice date" />;
  };
  const trigger = () => screen.getByRole("button", { name: /^Date filter/ });

  it("lists the periods in order; picking one applies it, shows it on the icon, and Clear removes it", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    expect(trigger().textContent).toBe("");
    fireEvent.click(trigger());
    const labels = DATE_PERIODS.map((p) => p.label);
    expect(labels).toEqual(["Today", "Yesterday", "7 days", "9 days", "15 days", "30 days", "3 months", "6 months", "12 months", "Custom range"]);
    labels.forEach((l) => expect(screen.getByRole("button", { name: l })).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
    expect(screen.queryByLabelText("From")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "9 days" }));
    expect(onChange).toHaveBeenLastCalledWith({ period: "last_9_days" });
    expect(trigger()).toHaveTextContent("9 days");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onChange).toHaveBeenLastCalledWith({ period: "all" });
  });

  it("Custom range: nothing is applied until both dates are right and Apply is pressed", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: "Custom range" }));
    const apply = screen.getByRole("button", { name: "Apply" });
    expect(apply).toBeDisabled();
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-01-10" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-01-09" } });
    expect(screen.getByText("To date can't be before From date")).toBeInTheDocument();
    expect(apply).toBeDisabled();
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-01-10" } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(apply);
    expect(onChange).toHaveBeenCalledWith({ period: "custom", from: "2026-01-10", to: "2026-01-10" });
  });
});

it("every project tab with dated rows shows the filter", () => {
  const src = readFileSync("src/components/projects/ProjectTabs.tsx", "utf8");
  expect(src.match(/dateField="/g)).toHaveLength(10);
  expect(src.match(/f\.inDate\(/g)).toHaveLength(10);
});
