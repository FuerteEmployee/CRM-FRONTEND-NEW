// Dashboard widgets: order from the saved layout, hide / show from the
// options panel, widths while "View Widgetable Area" is on.
import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  WidgetBoard,
  DashboardOptionsPanel,
  orderedIds,
  type DashboardLayout,
  type DashboardWidget,
} from "@/components/dashboard/DashboardWidgets";

const widgets: DashboardWidget[] = [
  { id: "stats", label: "Quick Statistics", defaultSize: "full", node: <div>Stats body</div> },
  { id: "todo", label: "My To Do Items", defaultSize: "third", node: <div>Todo body</div> },
  { id: "leads_chart", label: "Leads Chart", defaultSize: "third", node: <div>Leads body</div> },
];

function Harness({ start, onSave }: { start: DashboardLayout; onSave: (l: DashboardLayout) => void }) {
  const [layout, setLayout] = useState(start);
  const [editing, setEditing] = useState(false);
  const change = (l: DashboardLayout) => { setLayout(l); onSave(l); };
  return (
    <>
      <DashboardOptionsPanel widgets={widgets} layout={layout} onChange={change} onReset={() => change({ order: [], hidden: [], sizes: {} })} editing={editing} onEditing={setEditing} />
      <WidgetBoard widgets={widgets} layout={layout} onChange={change} editing={editing} />
    </>
  );
}

const shown = () => Array.from(screen.getByTestId("widget-board").children).map((c) => c.getAttribute("data-testid"));

describe("dashboard widgets", () => {
  it("orderedIds keeps the saved order and adds new widgets at the end", () => {
    expect(orderedIds(["a", "b", "c"], ["c", "gone", "a"])).toEqual(["c", "a", "b"]);
    expect(orderedIds(["a", "b"], [])).toEqual(["a", "b"]);
  });

  it("shows widgets in the saved order, hides unticked ones, sets a width", () => {
    const onSave = vi.fn();
    render(<Harness start={{ order: ["todo", "stats"], hidden: [], sizes: {} }} onSave={onSave} />);
    expect(shown()).toEqual(["widget-todo", "widget-stats", "widget-leads_chart"]);
    expect(screen.getByTestId("widget-stats").getAttribute("data-size")).toBe("full");

    fireEvent.click(screen.getByLabelText("My To Do Items"));
    expect(shown()).toEqual(["widget-stats", "widget-leads_chart"]);
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ hidden: ["todo"] }));

    fireEvent.click(screen.getByText("View Widgetable Area"));
    fireEvent.click(screen.getByLabelText("Quick Statistics: 1/2"));
    expect(screen.getByTestId("widget-stats").getAttribute("data-size")).toBe("half");
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ sizes: { stats: "half" } }));

    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(screen.getByText("Reset Dashboard"));
    expect(shown()).toEqual(["widget-stats", "widget-todo", "widget-leads_chart"]);
  });

  it("every widget has a drag grip", () => {
    render(<Harness start={{ order: [], hidden: [], sizes: {} }} onSave={vi.fn()} />);
    expect(screen.getByLabelText("Move Leads Chart")).toBeTruthy();
  });
});
