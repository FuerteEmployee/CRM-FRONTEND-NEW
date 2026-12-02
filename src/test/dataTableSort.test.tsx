// Header arrow sort in the two reusable tables: the shared CRM DataTable
// (components/shared/DataTable) and the HRMS DataTable. Same cycle as every
// list page: ▲ asc → ▼ desc → off; empty values last; numbers in number order.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";

const unparse = vi.fn((_rows: unknown[]) => "csv");
vi.mock("papaparse", () => ({ default: { unparse: (rows: unknown[]) => unparse(rows) } }));

import { DataTable as SharedDataTable } from "@/components/shared/DataTable";
import { DataTable as HrmsDataTable, type Column } from "@/hrms/components/common/DataTable";

afterEach(() => {
  cleanup();
  unparse.mockClear();
});

const sortButton = (label: string) => screen.getByRole("button", { name: new RegExp(`^${label}`, "i") });
const arrowOf = (label: string) => sortButton(label).querySelector("[data-sort-arrow]")?.getAttribute("data-sort-arrow");
const header = (label: string) => screen.getAllByRole("columnheader").find((h) => (h.textContent || "").trim() === label)!;
// Text of one column for every body row of the (first / desktop) table.
const columnText = (colIndex: number) => {
  const table = screen.getAllByRole("table")[0];
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((r) => (r.querySelectorAll("td")[colIndex]?.textContent || "").trim());
};

// ── Shared CRM DataTable ─────────────────────────────────────────────────────
describe("shared DataTable header arrows", () => {
  const rows = [
    { _id: "a", name: "banana", qty: "100", city: "Pune" },
    { _id: "b", name: "Apple", qty: "", city: "-" },
    { _id: "c", name: "cherry", qty: "20", city: "Agra" },
    { _id: "d", name: "", qty: "3", city: "Surat" },
  ];
  const columns = [
    { key: "name", label: "Name" },
    { key: "qty", label: "Qty" },
    { key: "city", label: "City", sortable: false },
  ];
  const renderShared = () => render(<SharedDataTable columns={columns} data={rows} showIdColumn={false} />);

  it("click cycles ▲ → ▼ → off, blanks last both ways", () => {
    renderShared();
    expect(arrowOf("Name")).toBe("none");
    fireEvent.click(sortButton("Name"));
    expect(arrowOf("Name")).toBe("asc");
    expect(header("Name").getAttribute("aria-sort")).toBe("ascending");
    expect(columnText(0)).toEqual(["Apple", "banana", "cherry", "-"]);
    fireEvent.click(sortButton("Name"));
    expect(arrowOf("Name")).toBe("desc");
    expect(columnText(0)).toEqual(["cherry", "banana", "Apple", "-"]);
    fireEvent.click(sortButton("Name"));
    expect(arrowOf("Name")).toBe("none");
    expect(columnText(0)).toEqual(["banana", "Apple", "cherry", "-"]);
  });

  it("numbers inside text sort in number order; another column starts at ▲", () => {
    renderShared();
    fireEvent.click(sortButton("Name"));
    fireEvent.click(sortButton("Qty"));
    expect(arrowOf("Qty")).toBe("asc");
    expect(arrowOf("Name")).toBe("none");
    expect(columnText(1)).toEqual(["3", "20", "100", "-"]);
    fireEvent.click(sortButton("Qty"));
    expect(columnText(1)).toEqual(["100", "20", "3", "-"]);
  });

  it("sortable: false and the Options column get no arrow", () => {
    render(<SharedDataTable columns={columns} data={rows} showIdColumn={false} onEdit={() => {}} />);
    expect(screen.queryByRole("button", { name: /^City/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Options/ })).toBeNull();
    expect(header("City").querySelector("[data-sort-arrow]")).toBeNull();
  });

  it("sorting goes back to page 1 and sorts every row, not just the page", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ _id: String(i), name: `Item ${i + 1}` }));
    render(<SharedDataTable columns={[{ key: "name", label: "Name" }]} data={many} showIdColumn={false} />);
    fireEvent.click(within(screen.getByRole("navigation", { name: "Pagination" })).getByRole("button", { name: "2" }));
    expect(columnText(0)[0]).toBe("Item 26");
    fireEvent.click(sortButton("Name"));
    fireEvent.click(sortButton("Name")); // ▼
    expect(columnText(0)[0]).toBe("Item 30");
    expect(columnText(0)).toHaveLength(25);
  });

  it("ID column arrow reverses the row order; CSV export follows the sorted order", () => {
    vi.stubGlobal("URL", { ...URL, createObjectURL: () => "blob:x", revokeObjectURL: () => {} });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {}); // no jsdom navigation
    render(<SharedDataTable columns={columns} data={rows} exportFilename="t" />);
    fireEvent.click(sortButton("ID"));
    fireEvent.click(sortButton("ID")); // ▼ = reversed
    expect(columnText(1)).toEqual(["-", "cherry", "Apple", "banana"]);
    fireEvent.click(sortButton("Qty")); // ▲
    const trigger = screen.getByRole("button", { name: /Export/ });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
    fireEvent.click(screen.getByRole("menuitem", { name: /CSV/ }));
    expect(unparse).toHaveBeenCalledTimes(1);
    const exported = unparse.mock.calls[0][0] as Record<string, string>[];
    expect(exported.map((r) => r.Qty)).toEqual(["3", "20", "100", ""]);
    click.mockRestore();
    vi.unstubAllGlobals();
  });
});

// ── HRMS DataTable ───────────────────────────────────────────────────────────
type Emp = { id: number; name: string; code: string; salary: number; joined: string };
const emps: Emp[] = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1,
  name: `Person ${String(i + 1).padStart(2, "0")}`,
  code: `EMP-${i + 1}`,
  salary: (i % 4) * 5000 + i * 7,
  joined: `${String(12 - i).padStart(2, "0")} Nov 2026`,
}));

const hrmsColumns: Column<Emp>[] = [
  { header: "Employee", accessorKey: (e) => <div><p>{e.name}</p><p>{e.code}</p></div> },
  { header: "Salary", accessorKey: (e) => <span>₹{e.salary.toLocaleString("en-IN")}</span> },
  { header: "Joined", accessorKey: (e) => <span>{e.joined}</span> },
  { header: "Code", accessorKey: "code" },
  { header: "Note", accessorKey: (e) => <span>{e.code}</span>, sortable: false },
  { header: "Icon", accessorKey: () => <svg /> },
  { header: "Actions", accessorKey: () => <button type="button">Edit</button> },
  { header: "", id: "menu", accessorKey: () => <button type="button">⋯</button> },
];

describe("HRMS DataTable header arrows (client mode)", () => {
  it("sorts all rows first, then shows the page; ▲ → ▼ → off", () => {
    render(<HrmsDataTable data={emps} columns={hrmsColumns} pageSize={5} />);
    expect(columnText(0)[0]).toMatch(/^Person 01/);
    fireEvent.click(within(screen.getByRole("navigation", { name: "Pagination" })).getByRole("button", { name: "2" }));
    fireEvent.click(sortButton("Employee"));
    fireEvent.click(sortButton("Employee")); // ▼
    expect(arrowOf("Employee")).toBe("desc");
    // back on page 1, and the top row is the last of ALL rows (not of page 2)
    expect(columnText(0)[0]).toMatch(/^Person 12/);
    expect(columnText(0)).toHaveLength(5);
    fireEvent.click(sortButton("Employee"));
    expect(arrowOf("Employee")).toBe("none");
    expect(columnText(0)[0]).toMatch(/^Person 01/);
  });

  it("₹ amounts sort as numbers, dates by time, plain accessorKey numeric-aware", () => {
    render(<HrmsDataTable data={emps} columns={hrmsColumns} pageSize={100} />);
    fireEvent.click(sortButton("Salary"));
    const salaries = columnText(1).map((s) => Number(s.replace(/[₹,]/g, "")));
    expect(salaries).toEqual([...salaries].sort((a, b) => a - b));
    expect(Math.max(...salaries)).toBeGreaterThan(10000); // "15,021" must come after "5,..."
    fireEvent.click(sortButton("Joined"));
    expect(columnText(2).slice(0, 3)).toEqual(["01 Nov 2026", "02 Nov 2026", "03 Nov 2026"]);
    fireEvent.click(sortButton("Code"));
    expect(columnText(3).slice(0, 3)).toEqual(["EMP-1", "EMP-2", "EMP-3"]);
    expect(columnText(3)[9]).toBe("EMP-10");
  });

  it("no arrow on sortable:false, text-less, Actions or unlabeled columns", () => {
    render(<HrmsDataTable data={emps} columns={hrmsColumns} pageSize={5} />);
    for (const label of ["Employee", "Salary", "Joined", "Code"]) expect(arrowOf(label)).toBe("none");
    expect(header("Note").querySelector("[data-sort-arrow]")).toBeNull();
    expect(header("Icon").querySelector("[data-sort-arrow]")).toBeNull();
    expect(header("Actions").querySelector("[data-sort-arrow]")).toBeNull();
    expect(screen.getAllByRole("columnheader").filter((h) => h.querySelector("[data-sort-arrow]"))).toHaveLength(4);
  });

  it("sortValue overrides what the column sorts by", () => {
    const cols: Column<Emp>[] = [{ header: "Employee", accessorKey: (e) => <b>{e.name}</b>, sortValue: (e) => e.salary }];
    render(<HrmsDataTable data={emps} columns={cols} pageSize={100} />);
    fireEvent.click(sortButton("Employee"));
    const order = columnText(0);
    const bySalary = [...emps].sort((a, b) => a.salary - b.salary || a.id - b.id).map((e) => e.name);
    expect(order).toEqual(bySalary);
  });
});

describe("HRMS DataTable header arrows (server mode)", () => {
  const page = emps.slice(0, 5).reverse();
  const cols: Column<Emp>[] = [
    { header: "Employee", id: "name", accessorKey: (e) => <span>{e.name}</span> },
    { header: "Salary", accessorKey: (e) => <span>{e.salary}</span> },
    { header: "Code", accessorKey: "code" },
  ];

  it("no arrows without onSortChange", () => {
    render(<HrmsDataTable data={page} columns={cols} totalItems={12} currentPage={1} onPageChange={() => {}} pageSize={5} />);
    expect(document.querySelector("[data-sort-arrow]")).toBeNull();
  });

  it("with onSortChange: arrows on id / accessorKey columns, calls back and never re-sorts the page locally", () => {
    const onSortChange = vi.fn();
    const onPageChange = vi.fn();
    render(
      <HrmsDataTable data={page} columns={cols} totalItems={12} currentPage={2} onPageChange={onPageChange} pageSize={5} onSortChange={onSortChange} />,
    );
    expect(arrowOf("Employee")).toBe("none");
    expect(arrowOf("Code")).toBe("none");
    expect(header("Salary").querySelector("[data-sort-arrow]")).toBeNull(); // no field name for the server
    const before = columnText(0);
    fireEvent.click(sortButton("Employee"));
    expect(onSortChange).toHaveBeenLastCalledWith("name", "asc");
    expect(onPageChange).toHaveBeenCalledWith(1);
    expect(columnText(0)).toEqual(before); // order is the server's
    fireEvent.click(sortButton("Employee"));
    expect(onSortChange).toHaveBeenLastCalledWith("name", "desc");
    fireEvent.click(sortButton("Employee"));
    expect(onSortChange).toHaveBeenLastCalledWith("name", null);
    fireEvent.click(sortButton("Code"));
    expect(onSortChange).toHaveBeenLastCalledWith("code", "asc");
  });

  it("controlled sort prop drives the arrow", () => {
    render(
      <HrmsDataTable data={page} columns={cols} totalItems={12} currentPage={1} onPageChange={() => {}} pageSize={5} sort={{ key: "code", dir: "desc" }} onSortChange={() => {}} />,
    );
    expect(arrowOf("Code")).toBe("desc");
    expect(arrowOf("Employee")).toBe("none");
  });
});
