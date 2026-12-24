// Dashboard widgets (Perfex style): every dashboard part is a widget the
// person can drag to any place (grip at its top right), hide / show from
// "Dashboard Options" (checkbox list), resize (full / 2/3 / half / 1/3 width
// while "View Widgetable Area" is on) and reset to the default layout.
// The layout is saved per staff member on the server
// (GET/PUT /api/auth/dashboard-layout), so it follows them to every device.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, HelpCircle, Settings } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { apiClient } from "@/api/client";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18nText";

export type WidgetSize = "full" | "twothird" | "half" | "third";
export interface DashboardWidget {
  id: string;
  label: string;
  defaultSize: WidgetSize;
  node: ReactNode;
}
export interface DashboardLayout {
  order: string[];
  hidden: string[];
  sizes: Record<string, WidgetSize>;
}

const EMPTY: DashboardLayout = { order: [], hidden: [], sizes: {} };
const SIZE_CLASS: Record<WidgetSize, string> = {
  full: "lg:col-span-12",
  twothird: "lg:col-span-8",
  half: "lg:col-span-6",
  third: "lg:col-span-4",
};
const SIZE_LABEL: { value: WidgetSize; label: string }[] = [
  { value: "full", label: "Full" },
  { value: "twothird", label: "2/3" },
  { value: "half", label: "1/2" },
  { value: "third", label: "1/3" },
];

export const dashboardLayoutApi = {
  get: (): Promise<{ layout: DashboardLayout | null }> => apiClient.get("/auth/dashboard-layout"),
  save: (layout: DashboardLayout | { reset: true }): Promise<{ layout: DashboardLayout | null }> =>
    apiClient.put("/auth/dashboard-layout", layout),
};

/** Saved order first (known ids only), then widgets the saved order does not know yet. */
export const orderedIds = (allIds: string[], saved: string[]) => {
  const known = saved.filter((id) => allIds.includes(id));
  return [...known, ...allIds.filter((id) => !known.includes(id))];
};

/** Layout state for the dashboard: loaded from the server, saved a moment after each change. */
export function useDashboardLayout() {
  const queryClient = useQueryClient();
  const { data, isFetched } = useQuery({
    queryKey: ["dashboard-layout"],
    queryFn: dashboardLayoutApi.get,
    staleTime: 5 * 60 * 1000,
  });
  const [layout, setLayout] = useState<DashboardLayout>(EMPTY);
  const loaded = useRef(false);
  useEffect(() => {
    if (!isFetched || loaded.current) return;
    loaded.current = true;
    const l = data?.layout;
    if (l) setLayout({ order: l.order || [], hidden: l.hidden || [], sizes: l.sizes || {} });
  }, [data, isFetched]);

  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const update = (next: DashboardLayout) => {
    setLayout(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      dashboardLayoutApi
        .save(next)
        .then((r) => queryClient.setQueryData(["dashboard-layout"], r))
        .catch(() => toast.error(tr("Could not save the dashboard layout")));
    }, 600);
  };
  const reset = async () => {
    clearTimeout(timer.current);
    setLayout(EMPTY);
    try {
      const r = await dashboardLayoutApi.save({ reset: true });
      queryClient.setQueryData(["dashboard-layout"], r);
      toast.success(tr("Dashboard reset"));
    } catch {
      toast.error(tr("Could not reset the dashboard"));
    }
  };
  return { layout, update, reset };
}

function WidgetCell({ widget, size, editing, onSize }: { widget: DashboardWidget; size: WidgetSize; editing: boolean; onSize: (s: WidgetSize) => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: widget.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "group relative col-span-1 min-w-0 [&>*]:h-full",
        SIZE_CLASS[size],
        editing && "rounded-xl outline-dashed outline-2 outline-offset-4 outline-primary/40",
        isDragging && "z-30 opacity-80 shadow-2xl",
      )}
      data-testid={`widget-${widget.id}`}
      data-size={size}
    >
      {widget.node}
      <div className={cn("absolute right-2 top-2 z-20 flex items-center gap-1", editing ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100")}>
        {editing && (
          <div className="hidden lg:flex items-center rounded-md border bg-background/95 shadow-sm">
            {SIZE_LABEL.map((s) => (
              <button
                key={s.value}
                type="button"
                onClick={() => onSize(s.value)}
                className={cn("px-1.5 py-0.5 text-[10px] font-medium", size === s.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
                aria-label={`${tr(widget.label)}: ${s.label}`}
                aria-pressed={size === s.value}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          className="cursor-grab touch-none rounded-md border bg-background/95 p-1 text-muted-foreground shadow-sm hover:text-foreground active:cursor-grabbing"
          aria-label={`${tr("Move")} ${tr(widget.label)}`}
          title={tr("Drag to move")}
        >
          <GripVertical className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/** The widgets in the person's order, hidden ones left out; drag a grip to move one. */
export function WidgetBoard({ widgets, layout, onChange, editing }: { widgets: DashboardWidget[]; layout: DashboardLayout; onChange: (l: DashboardLayout) => void; editing: boolean }) {
  const allIds = useMemo(() => widgets.map((w) => w.id), [widgets]);
  const ids = orderedIds(allIds, layout.order).filter((id) => !layout.hidden.includes(id));
  const byId = useMemo(() => new Map(widgets.map((w) => [w.id, w])), [widgets]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const full = orderedIds(allIds, layout.order);
    const from = full.indexOf(String(active.id));
    const to = full.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    onChange({ ...layout, order: arrayMove(full, from, to) });
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={rectSortingStrategy}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4" data-testid="widget-board">
          {ids.map((id) => {
            const w = byId.get(id)!;
            const size = layout.sizes[id] || w.defaultSize;
            return (
              <WidgetCell
                key={id}
                widget={w}
                size={size}
                editing={editing}
                onSize={(s) => onChange({ ...layout, sizes: { ...layout.sizes, [id]: s } })}
              />
            );
          })}
        </div>
      </SortableContext>
    </DndContext>
  );
}

/** "Dashboard Options" button (top right of the dashboard). */
export function DashboardOptionsButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <Button variant="secondary" className="gap-2 rounded-xl" onClick={onToggle} aria-expanded={open} data-testid="dashboard-options">
      <Settings className="h-4 w-4" />
      {tr("Dashboard Options")}
    </Button>
  );
}

/** Panel under the header: Widgets | Reset Dashboard | View Widgetable Area, and a checkbox per widget. */
export function DashboardOptionsPanel({
  widgets,
  layout,
  onChange,
  onReset,
  editing,
  onEditing,
}: {
  widgets: DashboardWidget[];
  layout: DashboardLayout;
  onChange: (l: DashboardLayout) => void;
  onReset: () => void;
  editing: boolean;
  onEditing: (v: boolean) => void;
}) {
  const toggle = (id: string, on: boolean) =>
    onChange({ ...layout, hidden: on ? layout.hidden.filter((x) => x !== id) : [...layout.hidden, id] });
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm" data-testid="dashboard-options-panel">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="flex items-center gap-2 text-lg font-medium">
          <HelpCircle className="h-5 w-5 text-muted-foreground" />
          {tr("Widgets")}
        </span>
        <button
          type="button"
          className="text-sm text-primary hover:underline"
          onClick={() => {
            if (window.confirm(tr("Reset the dashboard to the default widgets and order?"))) onReset();
          }}
        >
          {tr("Reset Dashboard")}
        </button>
        <button type="button" className="text-sm text-primary hover:underline" onClick={() => onEditing(!editing)} aria-pressed={editing}>
          {editing ? tr("Hide Widgetable Area") : tr("View Widgetable Area")}
        </button>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {widgets.map((w) => (
          <label key={w.id} className="flex items-center gap-2 text-sm">
            <Checkbox checked={!layout.hidden.includes(w.id)} onCheckedChange={(v) => toggle(w.id, !!v)} aria-label={tr(w.label)} />
            {tr(w.label)}
          </label>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {tr("Drag a widget by its grip (top right) to any place. With Widgetable Area on, choose each widget's width.")}
      </p>
    </div>
  );
}
