// "Filter" button rules applied in the browser, for lists that load all their
// rows at once (Setup lists, Support, Meetings …). Same rules and ops as the
// server (Backend/src/utils/ruleFilter.js), so saved filters behave the same.
import type { FilterField, FilterRule, FilterState } from "@/components/ui/rule-filter";

const isEmpty = (v: any) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

/** Local calendar day "YYYY-MM-DD" of a date value (or "" when not a date). */
const ymd = (v: any): string => {
  if (!v) return "";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = new Date(v);
  if (isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** Text of a value for text rules: names of populated refs, lists joined. */
const textOf = (v: any): string => {
  if (isEmpty(v)) return "";
  if (Array.isArray(v)) return v.map(textOf).join(", ");
  if (typeof v === "object") return String(v.name ?? v.company ?? v.title ?? [v.firstname, v.lastname].filter(Boolean).join(" ") ?? "");
  return String(v);
};

/** Id-ish value(s) for select rules: populated refs give their _id. */
const idsOf = (v: any): string[] => {
  if (isEmpty(v)) return [];
  const arr = Array.isArray(v) ? v : [v];
  return arr.map((x) => (x && typeof x === "object" ? String(x._id ?? x.id ?? x.value ?? "") : String(x)));
};

export function ruleMatches(row: any, rule: FilterRule, field?: FilterField): boolean {
  if (!field) return true; // a field this list no longer has: ignore the rule
  if (field.type === "preset") return field.test ? !!field.test(row) : true;
  const raw = field.get ? field.get(row) : row?.[field.key];
  const op = rule.op || "";
  if (op === "empty") return isEmpty(raw);
  if (op === "not_empty") return !isEmpty(raw);

  if (field.type === "text") {
    const v = textOf(raw).toLowerCase();
    const q = String(rule.value ?? "").trim().toLowerCase();
    switch (op) {
      case "equal": return v === q;
      case "not_equal": return v !== q;
      case "begins_with": return v.startsWith(q);
      case "not_begins_with": return !v.startsWith(q);
      case "contains": return v.includes(q);
      case "not_contains": return !v.includes(q);
      case "ends_with": return v.endsWith(q);
      case "not_ends_with": return !v.endsWith(q);
      default: return true;
    }
  }
  if (field.type === "number") {
    if (isEmpty(raw)) return op === "ne";
    const v = Number(raw);
    const q = Number(rule.value);
    switch (op) {
      case "eq": return v === q;
      case "ne": return v !== q;
      case "gt": return v > q;
      case "gte": return v >= q;
      case "lt": return v < q;
      case "lte": return v <= q;
      default: return true;
    }
  }
  if (field.type === "date") {
    const v = ymd(raw);
    const q = String(rule.value || "");
    if (!v) return op === "not_on";
    switch (op) {
      case "on": return v === q;
      case "not_on": return v !== q;
      case "before": return v < q;
      case "after": return v > q;
      case "between": return v >= q && v <= String(rule.value2 || "");
      default: return true;
    }
  }
  if (field.type === "select") {
    const want = (Array.isArray(rule.value) ? rule.value : [rule.value]).filter((x) => x !== undefined && x !== "").map(String);
    const have = idsOf(raw);
    const hit = have.some((h) => want.includes(h));
    return op === "is_not" ? !hit : hit;
  }
  return true;
}

/** Rows that pass the filter (all rules, or any rule). No filter → rows unchanged. */
export function applyRuleFilter<T>(rows: T[], state: FilterState | null | undefined, fields: FilterField[]): T[] {
  if (!state || !state.rules.length) return rows;
  const byKey = new Map(fields.map((f) => [f.key, f]));
  return rows.filter((row) =>
    state.match === "any"
      ? state.rules.some((r) => ruleMatches(row, r, byKey.get(r.field)))
      : state.rules.every((r) => ruleMatches(row, r, byKey.get(r.field)))
  );
}
