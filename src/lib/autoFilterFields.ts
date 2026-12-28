import type { FilterField } from "@/components/ui/rule-filter";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T|$)/;
type Col = { key: string; label?: any };

const SKIP_KEYS = new Set(["actions", "action", "select", "options", "_id", "id", "index", "sr", "sno"]);

/**
 * "Filter" button fields made from the table columns when a page does not pass
 * its own: each column becomes a text / number / date / Yes-No rule, judged
 * from the loaded rows. Plus "Created Date" when the rows have it.
 */
export function autoFilterFields(columns: Col[], rows: Record<string, any>[]): FilterField[] {
  const sample = (key: string) => rows.map((r) => r?.[key]).find((v) => v !== null && v !== undefined && v !== "");
  const out: FilterField[] = [];
  for (const c of columns) {
    const key = String(c.key);
    if (SKIP_KEYS.has(key.toLowerCase()) || !c.label) continue;
    const v = sample(key);
    if (typeof v === "boolean") {
      out.push({ key, label: c.label, type: "select", options: [{ value: "true", label: "Yes" }, { value: "false", label: "No" }], get: (r) => (r?.[key] === undefined || r?.[key] === null ? r?.[key] : String(!!r[key])) });
    } else if (typeof v === "number") {
      out.push({ key, label: c.label, type: "number" });
    } else if (typeof v === "string" && ISO_DATE.test(v)) {
      out.push({ key, label: c.label, type: "date" });
    } else {
      out.push({ key, label: c.label, type: "text" });
    }
  }
  if (!out.some((f) => f.key === "createdAt") && rows.some((r) => r?.createdAt)) out.push({ key: "createdAt", label: "Created Date", type: "date" });
  return out;
}

