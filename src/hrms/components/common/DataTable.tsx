import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableEmpty,
  TableHead,
  TableHeader,
  TablePagination,
  TableRow,
  STICKY_ACTION_HEAD,
  STICKY_ACTION_CELL,
} from "@/hrms/components/ui/table";
import { Card } from "@/hrms/components/ui/card";
import { Skeleton } from "@/hrms/components/ui/skeleton";
import { isValidElement, useState, useMemo, useEffect, useRef } from "react";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/hrms/lib/utils";
import { sortRows } from "@/lib/tableSort";

export interface Column<T> {
  id?: string;
  minWidth?: number;
  width?: number;
  header: string | React.ReactNode;
  accessorKey: keyof T | ((item: T) => React.ReactNode);
  className?: string;
  /**
   * Value this column sorts by (header arrow). Optional: without it a plain
   * accessorKey sorts by that field, and a render function by the first line
   * of text it shows (₹ amounts / plain numbers as numbers, "05 Nov 2026" /
   * dd/mm/yyyy dates by time).
   */
  sortValue?: (item: T) => unknown;
  /** false = no sort arrow on this column. */
  sortable?: boolean;
}

export type DataTableSort = { key: string | null; dir: "asc" | "desc" | null };

// ── Header arrow sort helpers ───────────────────────────────────────────────
// Click cycle (same as every list page, see lib/tableSort): ▲ asc → ▼ desc → off.
const ACTION_LABEL = /^(actions?|options?|manage|operations?)$/i;
const BLOCK_TAGS = new Set(["div", "p", "li", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6", "br", "section", "header", "footer", "table", "tr"]);

// Text a rendered cell shows; block elements (div, p…) start a new line so the
// first line is the cell's main value (e.g. the name above an employee code).
const nodeText = (node: React.ReactNode): string => {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (isValidElement(node)) {
    const inner = nodeText((node.props as { children?: React.ReactNode }).children);
    return typeof node.type === "string" && BLOCK_TAGS.has(node.type) ? `\n${inner}\n` : inner;
  }
  return "";
};
const firstLine = (text: string) =>
  text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).find(Boolean) || "";

const MONTH = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/i;
// Turns shown text into something that sorts well: amounts/numbers → number,
// dates → time, placeholders ("—", "N/A") → empty, anything else → the text.
const parseShown = (raw: string): unknown => {
  const t = raw.replace(/\s+/g, " ").trim();
  if (!t || /^[-–—]+$/.test(t) || /^n\/?a$/i.test(t)) return "";
  const num = t.replace(/^(₹|rs\.?|inr|\$|€|£)\s*/i, "").replace(/,/g, "").replace(/\s*%$/, "");
  if (/^[-+]?\d+(\.\d+)?$/.test(num)) return Number(num);
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/.exec(t);
  if (dmy) return new Date(+dmy[3], +dmy[2] - 1, +dmy[1]).getTime();
  if (MONTH.test(t) && /\b(19|20)\d{2}\b/.test(t)) {
    // "05 Nov 2026", "Nov 5, 2026", "05 Nov 2026 – 07 Nov 2026" (first date)
    const m = /(\d{1,2}\s+[a-z]{3,9},?\s+\d{4}|[a-z]{3,9}\s+\d{1,2},?\s+\d{4})/i.exec(t);
    const time = Date.parse((m ? m[1] : t).replace(",", ""));
    if (!Number.isNaN(time)) return time;
  }
  return t;
};

const plainValue = (v: unknown): unknown => {
  if (typeof v === "string" && /^[-–—]+$/.test(v.trim())) return "";
  if (v && typeof v === "object" && !(v instanceof Date) && !Array.isArray(v) && !isValidElement(v)) {
    const o = v as Record<string, unknown>;
    return o.name ?? o.label ?? o.title ?? "";
  }
  return v;
};

const isBlankValue = (v: unknown) =>
  v === null || v === undefined || (typeof v === "string" && v.trim() === "") || (typeof v === "number" && Number.isNaN(v));

// A select-all checkbox header (no label).
const isCheckboxHeader = (header: React.ReactNode) =>
  isValidElement(header) &&
  (() => {
    const p = header.props as Record<string, unknown>;
    return "onCheckedChange" in p || "checked" in p || p.type === "checkbox";
  })();

function columnSortValue<T>(col: Column<T>, row: T): unknown {
  try {
    if (col.sortValue) return col.sortValue(row);
    if (typeof col.accessorKey !== "function") return plainValue((row as any)?.[col.accessorKey as any]);
    const out = col.accessorKey(row);
    if (typeof out === "number") return out;
    if (typeof out === "string") return parseShown(out);
    return parseShown(firstLine(nodeText(out)));
  } catch {
    return "";
  }
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  pageSize?: number;
  onRowClick?: (item: T) => void;
  emptyMessage?: string;
  isLoading?: boolean;
  totalItems?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  currentPage?: number;
  /**
   * Header arrow sort. Client-paged tables sort by themselves (no props needed).
   * Server-paged tables (totalItems + onPageChange) show arrows only when
   * onSortChange is given: the page must re-fetch with that sort (the key is
   * the column's id, else its accessorKey). `sort` makes it controlled.
   * Clearing the sort calls onSortChange(key, null).
   */
  sort?: DataTableSort;
  onSortChange?: (key: string, dir: "asc" | "desc" | null) => void;
}

// Renders with the app-wide table design (same as Setup → Staff / the shared
// DataTable): TableContainer card, muted uppercase header, column dividers,
// "No records found." empty row and the standard TablePagination footer.
export function DataTable<T extends { id?: string | number; _id?: string | number }>({
  data,
  columns,
  pageSize: defaultPageSize = 10,
  onRowClick,
  emptyMessage = "No records found.",
  isLoading = false,
  totalItems,
  onPageChange,
  onPageSizeChange,
  currentPage: externalCurrentPage,
  sort: sortProp,
  onSortChange,
}: DataTableProps<T>) {
  const [internalPage, setInternalPage] = useState(1);
  const [localSort, setLocalSort] = useState<DataTableSort>({ key: null, dir: null });
  const activeSort = sortProp ?? localSort;
  // Rows per page chosen in the footer: "10" / "25" / "50" / "100" / "All".
  const [sizeChoice, setSizeChoice] = useState(String(defaultPageSize));

  // Delay showing "No Data Found" so a brief loading flash never shows the empty state
  const [showEmpty, setShowEmpty] = useState(false);
  const emptyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (emptyTimer.current) clearTimeout(emptyTimer.current);
    if (!isLoading && data.length === 0) {
      emptyTimer.current = setTimeout(() => setShowEmpty(true), 400);
    } else {
      setShowEmpty(false);
    }
    return () => { if (emptyTimer.current) clearTimeout(emptyTimer.current); };
  }, [isLoading, data.length]);

  // Sync internal page size state with prop changes
  useEffect(() => {
    setSizeChoice((c) => (c === "All" ? c : String(defaultPageSize)));
    setInternalPage(1);
  }, [defaultPageSize]);

  // Reset page to 1 when data changes (e.g., search/filters applied)
  const prevDataRef = useRef<T[]>(data);
  useEffect(() => {
    const hasChanged =
      prevDataRef.current.length !== data.length ||
      prevDataRef.current.some((item, idx) => item !== data[idx]);

    if (hasChanged) {
      setInternalPage(1);
      prevDataRef.current = data;
    }
  }, [data]);

  const isServerSide = totalItems !== undefined && onPageChange !== undefined;
  const currentPage = isServerSide ? (externalCurrentPage || 1) : internalPage;
  const totalCount = isServerSide ? totalItems : data.length;
  const pageSize = sizeChoice === "All" ? Math.max(totalCount, 1) : parseInt(sizeChoice, 10) || defaultPageSize;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  // Server-paged tables can change the size only when the page handles it.
  const canChangeSize = !isServerSide || !!onPageSizeChange;
  const changeSize = (v: string) => {
    setSizeChoice(v);
    setInternalPage(1);
    if (isServerSide) {
      onPageSizeChange?.(parseInt(v, 10));
      onPageChange?.(1);
    }
  };
  // Server-paged lists: the server sends at most 100 rows a page, so no "All".
  const sizeChoices = isServerSide ? ["10", "25", "50", "100"] : ["10", "25", "50", "100", "All"];

  // Clamp page to bounds if it exceeds total pages
  useEffect(() => {
    if (!isServerSide && internalPage > totalPages) {
      setInternalPage(totalPages);
    }
  }, [totalPages, internalPage, isServerSide]);

  // Sort key per column (null = no arrow). Client mode: every data column whose
  // value can be read (sortValue, a plain accessorKey, or a render function that
  // shows some text). Server mode: only with onSortChange, and only columns with
  // an id or a plain accessorKey (the backend needs a field name). Never on
  // Actions / checkbox / unlabeled columns or sortable: false.
  const sortKeys = useMemo(() => {
    const sample = data.slice(0, 50);
    return columns.map((col, idx): string | null => {
      if (col.sortable === false) return null;
      if (isServerSide && !onSortChange) return null;
      const label = firstLine(nodeText(col.header as React.ReactNode));
      if (!label || ACTION_LABEL.test(label) || isCheckboxHeader(col.header as React.ReactNode)) return null;
      const plainKey = typeof col.accessorKey === "function" ? null : String(col.accessorKey);
      if (isServerSide) return col.id ?? plainKey;
      const key = col.id ?? plainKey ?? `${idx}:${label}`;
      if (col.sortValue || plainKey) return key;
      return sample.some((row) => !isBlankValue(columnSortValue(col, row))) ? key : null;
    });
  }, [columns, data, isServerSide, onSortChange]);

  const toggleSort = (key: string) => {
    const dir: DataTableSort["dir"] =
      activeSort.key !== key ? "asc" : activeSort.dir === "asc" ? "desc" : activeSort.dir === "desc" ? null : "asc";
    setLocalSort({ key: dir ? key : null, dir });
    setInternalPage(1);
    onSortChange?.(key, dir);
    if (isServerSide && currentPage !== 1) onPageChange?.(1);
  };

  // Client mode: sort every row first, then cut the page (server mode: the
  // server already sent this page in order — never re-sort just one page).
  const sortedData = useMemo(() => {
    if (isServerSide || !activeSort.key || !activeSort.dir) return data;
    const idx = sortKeys.indexOf(activeSort.key);
    if (idx < 0) return data;
    const col = columns[idx];
    return sortRows(data, (row) => columnSortValue(col, row), activeSort.dir);
  }, [data, columns, sortKeys, activeSort.key, activeSort.dir, isServerSide]);

  const paginatedData = useMemo(() => {
    if (isServerSide) return data;
    const start = (currentPage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [data, sortedData, currentPage, pageSize, isServerSide]);

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      if (isServerSide) {
        onPageChange(page);
      } else {
        setInternalPage(page);
      }
    }
  };

  const renderValue = (item: T, col: Column<T>) =>
    typeof col.accessorKey === "function"
      ? col.accessorKey(item)
      : (item[col.accessorKey] as React.ReactNode);

  const colKey = (col: Column<T>, idx: number) =>
    col.id || (typeof col.header === "string" ? col.header : idx);

  // The last column, when it is Actions, stays pinned to the right edge while
  // the other columns scroll sideways (same look as the CRM lists / Tasks).
  // Only the last one: e.g. Session Logs has a data column called "Action".
  const lastIdx = columns.length - 1;
  const pinnedActions = useMemo(() => {
    const col = columns[lastIdx];
    if (!col) return false;
    return col.id === "actions" || ACTION_LABEL.test(firstLine(nodeText(col.header as React.ReactNode)));
  }, [columns, lastIdx]);
  const isPinned = (idx: number) => pinnedActions && idx === lastIdx;

  const showSkeleton = isLoading || (data.length === 0 && !showEmpty);
  const isEmpty = showEmpty && data.length === 0;

  return (
    <div className="space-y-4">
      <TableContainer>
        {/* ── Desktop Table View ── */}
        <Table wrapperClassName="custom-scrollbar hidden md:block">
          <TableHeader>
            <TableRow>
              {columns.map((col, idx) => {
                const sortKey = sortKeys[idx];
                return (
                  <TableHead
                    key={colKey(col, idx)}
                    style={{ minWidth: col.minWidth, width: col.width }}
                    className={cn(col.className, isPinned(idx) && STICKY_ACTION_HEAD)}
                    {...(sortKey
                      ? {
                          sortDir: activeSort.key === sortKey ? activeSort.dir : null,
                          onSort: () => toggleSort(sortKey),
                        }
                      : {})}
                  >
                    {col.header}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>

          <TableBody>
            {showSkeleton ? (
              Array.from({ length: Math.min(pageSize, 10) }).map((_, rowIndex) => (
                <TableRow key={`skeleton-row-${rowIndex}`}>
                  {columns.map((_, colIndex) => (
                    <TableCell key={`skeleton-cell-${colIndex}`} className={isPinned(colIndex) ? STICKY_ACTION_CELL : undefined}>
                      <Skeleton className="h-4 w-full max-w-[120px]" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : isEmpty ? (
              <TableEmpty colSpan={columns.length}>{emptyMessage}</TableEmpty>
            ) : (
              paginatedData.map((item, rowIndex) => (
                <TableRow
                  key={item._id || item.id || `row-${rowIndex}`}
                  // bg-card keeps sticky (bg-inherit) action columns opaque
                  className={cn("bg-card", onRowClick && "cursor-pointer")}
                  onClick={() => onRowClick?.(item)}
                >
                  {columns.map((col, idx) => (
                    <TableCell
                      key={colKey(col, idx)}
                      style={{ minWidth: col.minWidth, width: col.width }}
                      className={cn(col.className, isPinned(idx) && STICKY_ACTION_CELL)}
                    >
                      {renderValue(item, col)}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        {/* ── Mobile Grid (Card) View ── */}
        <div className="grid grid-cols-1 gap-3 p-3 md:hidden">
          {showSkeleton ? (
            Array.from({ length: 3 }).map((_, i) => (
              <Card key={`mobile-skeleton-${i}`} className="p-3.5 space-y-3">
                <div className="flex justify-between">
                  <Skeleton className="h-3 w-1/3" />
                  <Skeleton className="h-3 w-1/4" />
                </div>
                <div className="flex justify-between">
                  <Skeleton className="h-3 w-1/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-8 w-full rounded-lg" />
              </Card>
            ))
          ) : isEmpty ? (
            <div className="py-16 text-center text-muted-foreground italic text-sm">
              <div className="flex flex-col items-center gap-4">
                <MoreHorizontal className="h-8 w-8 opacity-20" />
                {emptyMessage}
              </div>
            </div>
          ) : (
            paginatedData.map((item, rowIndex) => (
              <Card
                key={item._id || item.id || `card-${rowIndex}`}
                className={cn(
                  "p-3.5 space-y-1.5 shadow-sm active:scale-[0.98] transition-transform",
                  onRowClick && "cursor-pointer",
                )}
                onClick={() => onRowClick?.(item)}
              >
                {columns.map((col, idx) => (
                  <div key={idx} className="flex justify-between items-start gap-4 border-b pb-1.5 last:border-0 last:pb-0">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground pt-1">
                      {/* A select-all checkbox header is a table control, not a label — repeating it on every card showed two checkboxes. */}
                      {isValidElement(col.header) && (col.header.props as any)?.onCheckedChange ? null : col.header}
                    </span>
                    <div className="text-sm font-medium text-foreground text-right break-words max-w-[65%]">
                      {renderValue(item, col)}
                    </div>
                  </div>
                ))}
              </Card>
            ))
          )}
        </div>

        {/* ── Pagination ── */}
        {data.length > 0 && (
          <TablePagination
            page={currentPage}
            pageSize={pageSize}
            total={totalCount}
            onPageChange={handlePageChange}
            sizeValue={sizeChoice}
            onSizeChange={canChangeSize ? changeSize : undefined}
            sizeChoices={sizeChoices}
          />
        )}
      </TableContainer>
    </div>
  );
}
