// Table header arrow sort: the arrow button cycles ▲ → ▼ → off, keeps the
// choice in the URL, and the browser-side sort follows the backend's rules.
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { Table, TableHeader, TableRow, TableHead } from "@/components/ui/table";
import { useTableSort, sortRows } from "@/lib/tableSort";

afterEach(() => cleanup());

function Demo() {
  const s = useTableSort((k) => ["name", "start"].includes(k));
  const loc = useLocation();
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead {...s.headProps("name")}>Name</TableHead>
            <TableHead {...s.headProps("start")}>Start Date</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
      </Table>
      <div data-testid="url">{loc.search}</div>
    </>
  );
}

const arrowOf = (label: string) => screen.getByRole("button", { name: new RegExp(label) }).querySelector("[data-sort-arrow]")?.getAttribute("data-sort-arrow");

describe("header arrows", () => {
  it("click cycles ▲ → ▼ → off and the URL keeps it", () => {
    render(<MemoryRouter initialEntries={["/admin/tasks"]}><Demo /></MemoryRouter>);
    expect(arrowOf("Start Date")).toBe("none");
    fireEvent.click(screen.getByRole("button", { name: /Start Date/ }));
    expect(arrowOf("Start Date")).toBe("asc");
    expect(screen.getByTestId("url").textContent).toBe("?sort=start&dir=asc");
    fireEvent.click(screen.getByRole("button", { name: /Start Date/ }));
    expect(arrowOf("Start Date")).toBe("desc");
    expect(screen.getByRole("columnheader", { name: /Start Date/ }).getAttribute("aria-sort")).toBe("descending");
    fireEvent.click(screen.getByRole("button", { name: /Start Date/ }));
    expect(arrowOf("Start Date")).toBe("none");
    expect(screen.getByTestId("url").textContent).toBe("");
  });

  it("another column starts at ▲ and only one column is sorted", () => {
    render(<MemoryRouter initialEntries={["/x?sort=start&dir=desc"]}><Demo /></MemoryRouter>);
    expect(arrowOf("Start Date")).toBe("desc");
    fireEvent.click(screen.getByRole("button", { name: /Name/ }));
    expect(arrowOf("Name")).toBe("asc");
    expect(arrowOf("Start Date")).toBe("none");
  });

  it("columns without onSort (Actions) and unknown URL columns get no arrow", () => {
    render(<MemoryRouter initialEntries={["/x?sort=password&dir=asc"]}><Demo /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: /Actions/ })).toBeNull();
    expect(arrowOf("Name")).toBe("none");
  });
});

describe("sortRows", () => {
  const rows = [{ v: "b" }, { v: "" }, { v: "A" }, { v: null }, { v: "c" }];
  it("text without case, empty values last both ways", () => {
    expect(sortRows(rows, (r) => r.v, "asc").map((r) => r.v)).toEqual(["A", "b", "c", "", null]);
    expect(sortRows(rows, (r) => r.v, "desc").map((r) => r.v)).toEqual(["c", "b", "A", "", null]);
  });
  it("numbers inside text in number order; dates by time; off = unchanged", () => {
    expect(sortRows([{ v: "100" }, { v: "20" }, { v: "3" }], (r) => r.v, "asc").map((r) => r.v)).toEqual(["3", "20", "100"]);
    const d = [{ v: "2026-11-28T00:00:00Z" }, { v: "2026-11-30T00:00:00Z" }, { v: "2026-11-25T00:00:00Z" }];
    expect(sortRows(d, (r) => r.v, "desc").map((r) => r.v.slice(0, 10))).toEqual(["2026-11-30", "2026-11-28", "2026-11-25"]);
    expect(sortRows(d, (r) => r.v, null)).toBe(d);
  });
});
