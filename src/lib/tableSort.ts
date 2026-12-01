/**
 * Table header arrow sort, shared by list pages.
 *
 * - The chosen column and direction live in the URL (?sort=<column>&dir=asc|desc),
 *   so a refresh or a shared link keeps the same order.
 * - Clicking a header cycles: ▲ ascending → ▼ descending → off (default order).
 *   Clicking another column starts that one at ▲.
 * - Paged lists send sort/dir to the backend (it sorts the whole list); lists
 *   that already hold every row ("All" mode) use sortRows() in the browser with
 *   the same rules as the backend: empty values last both ways, text without
 *   case and with numbers in number order, dates by time.
 */
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import type { SortDir } from "@/components/ui/table";

export interface TableSort {
  key: string | null;
  dir: "asc" | "desc" | null;
}

export function useTableSort(allowed?: (key: string) => boolean) {
  const [params, setParams] = useSearchParams();
  const rawKey = params.get("sort");
  const rawDir = params.get("dir");
  const key = rawKey && (!allowed || allowed(rawKey)) ? rawKey : null;
  const dir: TableSort["dir"] = key ? (rawDir === "asc" ? "asc" : "desc") : null;

  const toggle = useCallback(
    (column: string) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const curKey = next.get("sort");
          const curDir = next.get("dir") === "asc" ? "asc" : "desc";
          if (curKey !== column) {
            next.set("sort", column);
            next.set("dir", "asc");
          } else if (curDir === "asc") {
            next.set("dir", "desc");
          } else {
            next.delete("sort");
            next.delete("dir");
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  /** Props for <TableHead {...headProps("name")}>. */
  const headProps = useCallback(
    (column: string): { sortDir: SortDir; onSort: () => void } => ({
      sortDir: key === column ? dir : null,
      onSort: () => toggle(column),
    }),
    [key, dir, toggle],
  );

  return useMemo(() => ({ key, dir, toggle, headProps }), [key, dir, toggle, headProps]);
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

const isBlank = (v: unknown) =>
  v === null || v === undefined || (typeof v === "string" && v.trim() === "") || (Array.isArray(v) && v.length === 0) ||
  (typeof v === "number" && Number.isNaN(v));

const comparable = (v: unknown): number | string => {
  if (v instanceof Date) return v.getTime();
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (Array.isArray(v)) return comparable(v[0]);
  return String(v);
};

/** Compares two cell values with the shared rules (blank last is handled by sortRows). */
export function compareValues(a: unknown, b: unknown): number {
  const x = comparable(a);
  const y = comparable(b);
  if (typeof x === "number" && typeof y === "number") return x - y;
  return collator.compare(String(x), String(y));
}

/**
 * Sorted copy of rows. getValue returns what the column is sorted by: a
 * string, number, Date, or ISO date string ("2026-11-30…", compared as text,
 * which keeps date order). Empty values always go last.
 */
export function sortRows<T>(rows: T[], getValue: (row: T) => unknown, dir: "asc" | "desc" | null): T[] {
  if (!dir) return rows;
  const sign = dir === "asc" ? 1 : -1;
  return rows
    .map((row, i) => ({ row, i, v: getValue(row) }))
    .sort((a, b) => {
      const ab = isBlank(a.v);
      const bb = isBlank(b.v);
      if (ab !== bb) return ab ? 1 : -1;
      if (ab) return a.i - b.i;
      return compareValues(a.v, b.v) * sign || a.i - b.i;
    })
    .map((x) => x.row);
}
