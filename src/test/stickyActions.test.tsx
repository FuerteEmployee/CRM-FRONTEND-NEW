// Actions column pinned to the right (same look as Tasks): the header and each
// row's Actions cell stay put while the other columns scroll sideways.
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, STICKY_ACTION_HEAD, STICKY_ACTION_CELL } from "@/components/ui/table";
import { DataTable } from "@/components/shared/DataTable";

afterEach(() => cleanup());

const pinned = (el: Element | null) => {
  const c = el?.className || "";
  return c.includes("sticky") && c.includes("right-0") && c.includes("z-10");
};

describe("sticky Actions column", () => {
  it("the shared classes pin to the right with an opaque background", () => {
    expect(STICKY_ACTION_HEAD).toMatch(/\bsticky\b.*\bright-0\b/);
    expect(STICKY_ACTION_HEAD).toContain("bg-muted");
    expect(STICKY_ACTION_CELL).toContain("bg-card");
  });

  it("a page table using them keeps the Actions head and cell pinned", () => {
    render(
      <Table>
        <TableHeader><TableRow><TableHead>Name</TableHead><TableHead className={STICKY_ACTION_HEAD}>Actions</TableHead></TableRow></TableHeader>
        <TableBody><TableRow><TableCell>Acme</TableCell><TableCell className={STICKY_ACTION_CELL}>edit</TableCell></TableRow></TableBody>
      </Table>,
    );
    expect(pinned(screen.getByRole("columnheader", { name: "Actions" }))).toBe(true);
    expect(pinned(screen.getByText("edit"))).toBe(true);
    expect(pinned(screen.getByText("Acme"))).toBe(false);
    // the table's own wrapper is the scroll box the column sticks to
    expect(screen.getByRole("table").parentElement?.className).toContain("overflow-auto");
  });

  it("the shared DataTable pins its Options column", () => {
    render(
      <MemoryRouter>
        <DataTable columns={[{ key: "name", label: "Name" }]} data={[{ _id: "1", name: "Acme" }]} onEdit={() => {}} />
      </MemoryRouter>,
    );
    expect(pinned(screen.getByRole("columnheader", { name: "Options" }))).toBe(true);
    expect(pinned(screen.getByRole("button", { name: "Edit" }).closest("td"))).toBe(true);
  });
});
