import { describe, expect, it } from "vitest";
import { applyRuleFilter } from "@/lib/ruleFilterLocal";
import type { FilterField } from "@/components/ui/rule-filter";

const fields: FilterField[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "amount", label: "Amount", type: "number" },
  { key: "date", label: "Date", type: "date" },
  { key: "staff", label: "Staff", type: "select" },
  { key: "dept", label: "Department", type: "text", get: (r) => r.department?.name },
  { key: "big", label: "Big", type: "preset", test: (r) => r.amount > 100 },
];
const rows = [
  { name: "Asha", amount: 50, date: "2026-12-01T10:00:00", staff: { _id: "s1" }, department: { name: "Sales" } },
  { name: "Bhavin", amount: 500, date: "2026-12-05", staff: "s2", department: { name: "Support" } },
  { name: "Chirag", amount: null, date: null, staff: null },
];
const names = (r: any[]) => r.map((x) => x.name);

describe("applyRuleFilter (browser-side lists)", () => {
  it("no filter → all rows", () => {
    expect(applyRuleFilter(rows, null, fields)).toHaveLength(3);
  });
  it("text, number, date, select, get, preset", () => {
    expect(names(applyRuleFilter(rows, { match: "all", rules: [{ field: "name", op: "begins_with", value: "b" }] }, fields))).toEqual(["Bhavin"]);
    expect(names(applyRuleFilter(rows, { match: "all", rules: [{ field: "amount", op: "gte", value: 50 }] }, fields))).toEqual(["Asha", "Bhavin"]);
    expect(names(applyRuleFilter(rows, { match: "all", rules: [{ field: "amount", op: "empty" }] }, fields))).toEqual(["Chirag"]);
    expect(names(applyRuleFilter(rows, { match: "all", rules: [{ field: "date", op: "between", value: "2026-12-01", value2: "2026-12-03" }] }, fields))).toEqual(["Asha"]);
    expect(names(applyRuleFilter(rows, { match: "all", rules: [{ field: "staff", op: "is", value: ["s1", "s2"] }] }, fields))).toEqual(["Asha", "Bhavin"]);
    expect(names(applyRuleFilter(rows, { match: "all", rules: [{ field: "staff", op: "is_not", value: ["s1"] }] }, fields))).toEqual(["Bhavin", "Chirag"]);
    expect(names(applyRuleFilter(rows, { match: "all", rules: [{ field: "dept", op: "equal", value: "support" }] }, fields))).toEqual(["Bhavin"]);
    expect(names(applyRuleFilter(rows, { match: "all", rules: [{ field: "big" }] }, fields))).toEqual(["Bhavin"]);
  });
  it("all vs any", () => {
    const rules = [{ field: "name", op: "equal", value: "asha" }, { field: "big" }];
    expect(names(applyRuleFilter(rows, { match: "all", rules }, fields))).toEqual([]);
    expect(names(applyRuleFilter(rows, { match: "any", rules }, fields))).toEqual(["Asha", "Bhavin"]);
  });
});
