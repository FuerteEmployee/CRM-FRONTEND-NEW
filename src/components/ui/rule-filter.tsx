// "Filter" button for list pages (Perfex style): a small funnel button with
// New Filter / Clear Filter / Edit and the saved filters; "Create Filter"
// builds rules from the table's fields (Add Rule → field → comparison → value).
//
// The rules go to the list API as ?filters=<JSON>&tz=<minutes> and are
// checked there against that list's own field whitelist
// (Backend src/utils/ruleFilter.js), so paging and counts stay right.
//
// Usage:
//   const [filter, setFilter] = useRuleFilter("tasks");
//   <RuleFilter moduleKey="tasks" fields={TASK_FILTER_FIELDS} value={filter} onChange={setFilter} />
//   api.list({ ...params, ...ruleFilterParams(filter) })
import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Filter, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18nText";

export type FilterFieldType = "text" | "number" | "date" | "select" | "preset";
export interface FilterField {
  key: string;
  label: string;
  type: FilterFieldType;
  /** For "select": the choices (value as the API expects it). */
  options?: { value: string; label: string }[];
}
export interface FilterRule {
  field: string;
  op?: string;
  value?: any;
  value2?: string;
}
export interface FilterState {
  match: "all" | "any";
  rules: FilterRule[];
  /** Name of the saved filter in use, if any. */
  name?: string;
}
interface SavedFilter {
  id: string;
  name: string;
  match: "all" | "any";
  rules: FilterRule[];
}

export const FILTER_OPS: Record<Exclude<FilterFieldType, "preset">, { value: string; label: string }[]> = {
  text: [
    { value: "equal", label: "equal" },
    { value: "not_equal", label: "not equal" },
    { value: "begins_with", label: "begins with" },
    { value: "not_begins_with", label: "not begins with" },
    { value: "contains", label: "contains" },
    { value: "not_contains", label: "not contains" },
    { value: "ends_with", label: "ends with" },
    { value: "not_ends_with", label: "not ends with" },
    { value: "empty", label: "is empty" },
    { value: "not_empty", label: "is not empty" },
  ],
  number: [
    { value: "eq", label: "equal" },
    { value: "ne", label: "not equal" },
    { value: "gt", label: "greater than" },
    { value: "gte", label: "greater or equal" },
    { value: "lt", label: "less than" },
    { value: "lte", label: "less or equal" },
    { value: "empty", label: "is empty" },
    { value: "not_empty", label: "is not empty" },
  ],
  date: [
    { value: "on", label: "on" },
    { value: "not_on", label: "not on" },
    { value: "before", label: "before" },
    { value: "after", label: "after" },
    { value: "between", label: "between" },
    { value: "empty", label: "is empty" },
    { value: "not_empty", label: "is not empty" },
  ],
  select: [
    { value: "is", label: "is" },
    { value: "is_not", label: "is not" },
    { value: "empty", label: "is empty" },
    { value: "not_empty", label: "is not empty" },
  ],
};
const NO_VALUE = new Set(["empty", "not_empty"]);
const DEFAULT_OP: Record<FilterFieldType, string | undefined> = { text: "contains", number: "eq", date: "on", select: "is", preset: undefined };

const savedKey = (m: string) => `crm.filters.${m}`;
const activeKey = (m: string) => `crm.filters.${m}.active`;
const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key: string, v: unknown) => {
  try {
    if (v === null || v === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage full / private mode: the filter still works for this visit */
  }
};

/** Filter in use for a list, kept for the next visit (per browser). */
export function useRuleFilter(moduleKey: string) {
  const [state, setState] = useState<FilterState | null>(() => {
    const s = readJson<FilterState | null>(activeKey(moduleKey), null);
    return s && Array.isArray(s.rules) && s.rules.length ? s : null;
  });
  const set = (s: FilterState | null) => {
    const next = s && s.rules.length ? s : null;
    writeJson(activeKey(moduleKey), next);
    setState(next);
  };
  return [state, set] as const;
}

/** Query params for the list API ({} when no filter). */
export const ruleFilterParams = (state: FilterState | null | undefined): { filters?: string; tz?: number } =>
  state && state.rules.length
    ? { filters: JSON.stringify({ match: state.match, rules: state.rules }), tz: -new Date().getTimezoneOffset() }
    : {};

/** What is missing in a rule, or "" when it is complete. */
export const ruleProblem = (rule: FilterRule, field?: FilterField): string => {
  if (!field) return tr("Unknown field");
  if (field.type === "preset" || NO_VALUE.has(rule.op || "")) return "";
  const v = rule.value;
  if (field.type === "select") return Array.isArray(v) && v.length ? "" : tr("choose a value");
  if (v === undefined || v === null || String(v).trim() === "") return field.type === "date" ? tr("choose a date") : tr("enter a value");
  if (field.type === "number" && !Number.isFinite(Number(v))) return tr("enter a number");
  if (field.type === "date" && rule.op === "between" && !rule.value2) return tr("choose the second date");
  return "";
};

function OpPicker({ type, value, onChange }: { type: Exclude<FilterFieldType, "preset">; value: string; onChange: (v: string) => void }) {
  const ops = FILTER_OPS[type];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="inline-flex items-center gap-0.5 text-sm font-medium text-primary hover:underline" aria-label={tr("Comparison")}>
          {tr(ops.find((o) => o.value === value)?.label || value)}
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {ops.map((o) => (
          <DropdownMenuItem key={o.value} onClick={() => onChange(o.value)}>
            {tr(o.label)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function RuleRow({ rule, field, onChange, onRemove }: { rule: FilterRule; field?: FilterField; onChange: (r: FilterRule) => void; onRemove: () => void }) {
  const set = (patch: Partial<FilterRule>) => onChange({ ...rule, ...patch });
  const needsValue = field && field.type !== "preset" && !NO_VALUE.has(rule.op || "");
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2" data-testid="filter-rule">
      <span className="text-sm font-semibold">{field ? tr(field.label) : rule.field}</span>
      {field && field.type !== "preset" && <OpPicker type={field.type} value={rule.op || DEFAULT_OP[field.type]!} onChange={(op) => set({ op })} />}
      {needsValue && field!.type === "text" && (
        <Input className="h-8 w-56" value={rule.value ?? ""} maxLength={200} placeholder={tr("Value")} onChange={(e) => set({ value: e.target.value })} />
      )}
      {needsValue && field!.type === "number" && (
        <Input className="h-8 w-32" type="number" value={rule.value ?? ""} placeholder={tr("Number")} onChange={(e) => set({ value: e.target.value })} />
      )}
      {needsValue && field!.type === "date" && (
        <>
          <Input className="h-8 w-40" type="date" value={rule.value ?? ""} onChange={(e) => set({ value: e.target.value })} aria-label={tr("Date")} />
          {rule.op === "between" && (
            <>
              <span className="text-xs text-muted-foreground">{tr("and")}</span>
              <Input className="h-8 w-40" type="date" value={rule.value2 ?? ""} onChange={(e) => set({ value2: e.target.value })} aria-label={tr("Second date")} />
            </>
          )}
        </>
      )}
      {needsValue && field!.type === "select" && (
        <div className="min-w-[220px] flex-1">
          <SearchableSelect
            multiple
            options={field!.options || []}
            value={Array.isArray(rule.value) ? rule.value.map(String) : []}
            onValueChange={(v: string[]) => set({ value: v })}
            placeholder={tr("Choose")}
          />
        </div>
      )}
      <Button type="button" variant="ghost" size="icon" className="ml-auto h-7 w-7" onClick={onRemove} aria-label={tr("Remove rule")}>
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}

interface RuleFilterProps {
  moduleKey: string;
  fields: FilterField[];
  value: FilterState | null;
  onChange: (s: FilterState | null) => void;
  className?: string;
}

export function RuleFilter({ moduleKey, fields, value, onChange, className }: RuleFilterProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState<FilterState>({ match: "all", rules: [] });
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mode, setMode] = useState<"new" | "edit">("new");
  const [saved, setSaved] = useState<SavedFilter[]>(() => readJson<SavedFilter[]>(savedKey(moduleKey), []));
  useEffect(() => setSaved(readJson<SavedFilter[]>(savedKey(moduleKey), [])), [moduleKey]);

  const byKey = useMemo(() => Object.fromEntries(fields.map((f) => [f.key, f])), [fields]);
  const fieldOptions = fields.map((f) => ({ value: f.key, label: tr(f.label) }));
  const count = value?.rules.length || 0;

  const storeSaved = (list: SavedFilter[]) => {
    setSaved(list);
    writeJson(savedKey(moduleKey), list);
  };

  const openNew = () => {
    setDraft({ match: "all", rules: [] });
    setName("");
    setEditingId(null);
    setMode("new");
    setMenuOpen(false);
    setDialogOpen(true);
  };
  const openEdit = () => {
    const current = value || { match: "all" as const, rules: [] };
    setDraft({ match: current.match, rules: current.rules.map((r) => ({ ...r })) });
    const s = saved.find((x) => x.name === current.name);
    setName(s?.name || "");
    setEditingId(s?.id || null);
    setMode("edit");
    setMenuOpen(false);
    setDialogOpen(true);
  };
  const clear = () => {
    onChange(null);
    setMenuOpen(false);
  };

  const addRule = (key: string) => {
    const f = byKey[key];
    if (!f) return;
    setDraft((d) => ({ ...d, rules: [...d.rules, { field: key, op: DEFAULT_OP[f.type], value: f.type === "select" ? [] : f.type === "preset" ? undefined : "" }] }));
  };

  const cleanRules = (rules: FilterRule[]) =>
    rules.map((r) => {
      const f = byKey[r.field];
      if (!f || f.type === "preset") return { field: r.field };
      if (NO_VALUE.has(r.op || "")) return { field: r.field, op: r.op };
      const out: FilterRule = { field: r.field, op: r.op, value: typeof r.value === "string" ? r.value.trim() : r.value };
      if (f.type === "date" && r.op === "between") out.value2 = r.value2;
      return out;
    });

  const apply = (save: boolean) => {
    if (!draft.rules.length) return toast.error(tr("Add at least one rule"));
    for (const r of draft.rules) {
      const problem = ruleProblem(r, byKey[r.field]);
      if (problem) return toast.error(`${tr(byKey[r.field]?.label || r.field)}: ${problem}`);
    }
    const rules = cleanRules(draft.rules);
    let filterName: string | undefined;
    if (save) {
      const n = name.trim();
      if (!n) return toast.error(tr("Enter a name to save the filter"));
      filterName = n;
      const entry: SavedFilter = { id: editingId || `${Date.now()}`, name: n, match: draft.match, rules };
      const rest = saved.filter((s) => s.id !== entry.id && s.name.toLowerCase() !== n.toLowerCase());
      storeSaved([...rest, entry]);
    }
    onChange({ match: draft.match, rules, name: filterName });
    setDialogOpen(false);
  };

  const useSaved = (s: SavedFilter) => {
    onChange({ match: s.match, rules: s.rules, name: s.name });
    setMenuOpen(false);
  };
  const removeSaved = (s: SavedFilter) => storeSaved(saved.filter((x) => x.id !== s.id));

  return (
    <>
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant={count ? "default" : "outline"}
            size="icon"
            className={cn("relative h-9 w-9 shrink-0", className)}
            aria-label={tr("Filter")}
            title={count ? `${tr("Filter")}: ${value?.name || `${count} ${tr("rule(s)")}`}` : tr("Filter")}
            data-testid={`rule-filter-${moduleKey}`}
          >
            <Filter className="h-4 w-4" />
            {count > 0 && (
              <span className="absolute -right-1 -top-1 rounded-full bg-amber-500 px-1 text-[10px] font-bold leading-4 text-white">{count}</span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-0">
          <div className="flex items-center divide-x divide-border border-b px-1 py-2 text-sm">
            <button type="button" className="px-3 text-primary hover:underline" onClick={openNew}>{tr("New Filter")}</button>
            <button type="button" className="px-3 text-primary hover:underline disabled:text-muted-foreground disabled:no-underline" disabled={!count} onClick={clear}>{tr("Clear Filter")}</button>
            <button type="button" className="px-3 text-primary hover:underline disabled:text-muted-foreground disabled:no-underline" disabled={!count} onClick={openEdit}>{tr("Edit")}</button>
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {saved.length === 0 ? (
              <p className="px-3 py-3 text-xs text-muted-foreground">{tr("No saved filters yet. Make one with New Filter and give it a name.")}</p>
            ) : (
              saved.map((s) => (
                <div key={s.id} className="group flex items-center gap-2 px-3 py-1.5 hover:bg-muted/60">
                  <button type="button" className="flex flex-1 items-center gap-2 text-left text-sm" onClick={() => useSaved(s)}>
                    <Check className={cn("h-3.5 w-3.5", value?.name === s.name ? "opacity-100 text-primary" : "opacity-0")} />
                    {s.name}
                  </button>
                  <button type="button" className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-red-600" onClick={() => removeSaved(s)} aria-label={`${tr("Delete")} ${s.name}`}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </PopoverContent>
      </Popover>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{mode === "edit" ? tr("Edit Filter") : tr("Create Filter")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <SearchableSelect options={fieldOptions} value="" onValueChange={(v: string) => v && addRule(v)} placeholder={tr("Add Rule")} />
            {draft.rules.length > 1 && (
              <div className="flex items-center gap-2 text-sm">
                <span>{tr("Show rows that match")}</span>
                <Select value={draft.match} onValueChange={(v) => setDraft((d) => ({ ...d, match: v as "all" | "any" }))}>
                  <SelectTrigger className="h-8 w-[140px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{tr("all rules")}</SelectItem>
                    <SelectItem value="any">{tr("any rule")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            {draft.rules.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">{tr("Pick a field in Add Rule to start.")}</p>
            ) : (
              <div className="space-y-2">
                {draft.rules.map((r, i) => (
                  <RuleRow
                    key={i}
                    rule={r}
                    field={byKey[r.field]}
                    onChange={(nr) => setDraft((d) => ({ ...d, rules: d.rules.map((x, j) => (j === i ? nr : x)) }))}
                    onRemove={() => setDraft((d) => ({ ...d, rules: d.rules.filter((_, j) => j !== i) }))}
                  />
                ))}
              </div>
            )}
            <div className="space-y-1.5 pt-2">
              <Label htmlFor={`filter-name-${moduleKey}`}>{tr("Filter name (to save it)")}</Label>
              <Input id={`filter-name-${moduleKey}`} value={name} maxLength={60} placeholder={tr("e.g. My overdue tasks")} onChange={(e) => setName(e.target.value)} />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>{tr("Cancel")}</Button>
            <Button variant="outline" onClick={() => apply(false)}>{tr("Apply")}</Button>
            <Button onClick={() => apply(true)}>{tr("Save & Apply")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
