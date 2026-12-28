import { describe, expect, it } from "vitest";
import { autoFilterFields } from "@/lib/autoFilterFields";
import { applyRuleFilter } from "@/lib/ruleFilterLocal";

describe("DataTablePage auto filter fields", () => {
  const rows = [
    { _id: "1", name: "GST 18", rate: 18, active: true, createdAt: "2026-12-01T10:00:00Z" },
    { _id: "2", name: "GST 5", rate: 5, active: false, createdAt: "2026-12-20T10:00:00Z" },
  ];
  const fields = autoFilterFields(
    [{ key: "_id", label: "ID" }, { key: "name", label: "Name" }, { key: "rate", label: "Rate" }, { key: "active", label: "Active" }, { key: "actions", label: "Actions" }],
    rows,
  );
  it("makes text / number / yes-no fields from columns, skips id + actions, adds Created Date", () => {
    expect(fields.map((f) => [f.key, f.type])).toEqual([["name", "text"], ["rate", "number"], ["active", "select"], ["createdAt", "date"]]);
  });
  it("the fields filter rows", () => {
    expect(applyRuleFilter(rows, { match: "all", rules: [{ field: "rate", op: "gt", value: 10 }] }, fields).map((r) => r._id)).toEqual(["1"]);
    expect(applyRuleFilter(rows, { match: "all", rules: [{ field: "active", op: "is", value: ["false"] }] }, fields).map((r) => r._id)).toEqual(["2"]);
    expect(applyRuleFilter(rows, { match: "all", rules: [{ field: "createdAt", op: "after", value: "2026-12-10" }] }, fields).map((r) => r._id)).toEqual(["2"]);
  });
});
