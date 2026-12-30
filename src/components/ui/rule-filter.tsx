// "Filter" button for list pages (Perfex style): a small funnel button with
// New Filter / Clear Filter / Edit and the saved filters; "Create Filter"
// builds rules from the table's fields (Add Rule → field → comparison → value).
//
// The rules go to the list API as ?filters=<JSON>&tz=<minutes> and are
// checked there against that list's own field whitelist
// (Backend src/utils/ruleFilter.js), so paging and counts stay right.
// Saved filters live on the server (/api/saved-filters): mine, shared with
// the team, and one "default" per person that the list opens with.
//
// Usage:
//   const [filter, setFilter] = useRuleFilter("tasks");
//   <RuleFilter moduleKey="tasks" fields={TASK_FILTER_FIELDS} value={filter} onChange={setFilter} />
//   api.list({ ...params, ...ruleFilterParams(filter) })
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Filter, Share2, Star, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { savedFilterService } from "@/api/services/savedFilter.service";
import { cn } from "@/lib/utils";
import { DatePeriodPanel, dateFilterLabel } from "@/components/ui/date-filter";
import type { DateFilterValue } from "@/lib/dateRange";
import { tr } from "@/lib/i18nText";

export type FilterFieldType = "text" | "number" | "date" | "select" | "preset";
export interface FilterField {
  key: string;
  label: string;
  type: FilterFieldType;
  /** For "select": the choices (value as the API expects it). */
  options?: { value: string; label: string }[];
  /** Browser-side lists only (applyRuleFilter): read the value from a row (default row[key]). */
  get?: (row: any) => any;
  /** Browser-side lists only: a preset's test. */
  test?: (row: any) => boolean;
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
  /** Saved filter in use, if any. */
  name?: string;
  id?: string;
}
interface SavedFilter {
  _id: string;
  name: string;
  match: "all" | "any";
  rules: FilterRule[];
  shared: boolean;
  is_mine: boolean;
  is_default: boolean;
  created_by_name?: string;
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

// The filter in use is kept for this browser tab session; a new visit opens
// the list with the person's default filter (if they marked one).
const activeKey = (m: string) => `crm.filters.${m}.active`;
const touchedKey = (m: string) => `crm.filters.${m}.touched`;
const readSession = <T,>(key: string, fallback: T): T => {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const writeSession = (key: string, v: unknown) => {
  try {
    if (v === null || v === undefined) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* private mode: the filter still works on this page */
  }
};

/** Filter in use for a list (this tab session). */
export function useRuleFilter(moduleKey: string) {
  const [state, setState] = useState<FilterState | null>(() => {
    const s = readSession<FilterState | null>(activeKey(moduleKey), null);
    return s && Array.isArray(s.rules) && s.rules.length ? s : null;
  });
  const set = (s: FilterState | null) => {
    const next = s && s.rules.length ? s : null;
    writeSession(activeKey(moduleKey), next);
    writeSession(touchedKey(moduleKey), true);
    setState(next);
  };
  return [state, set] as const;
}

/**
 * Sets the filter a list opens with (this tab session), e.g. before a
 * dashboard card opens that list, exactly as if the person had picked it.
 */
export const storeRuleFilter = (moduleKey: string, s: FilterState | null) => {
  writeSession(activeKey(moduleKey), s && s.rules.length ? s : null);
  writeSession(touchedKey(moduleKey), true);
};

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
  /** The list's date filter, shown as a second tab in the same menu (one button for both). */
  dateFilter?: { value: DateFilterValue; onChange: (v: DateFilterValue) => void; field: string };
  /** More quick filters of the list (e.g. Leads source / status), shown under the saved filters. */
  extra?: ReactNode;
  /** How many of the `extra` filters are set (added to the badge). */
  extraCount?: number;
}

export function RuleFilter({ moduleKey, fields, value, onChange, className, dateFilter, extra, extraCount = 0 }: RuleFilterProps) {
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [tab, setTab] = useState<"filter" | "date">("filter");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState<FilterState>({ match: "all", rules: [] });
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  const [isDefault, setIsDefault] = useState(false);
  const [saveIt, setSaveIt] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mode, setMode] = useState<"new" | "edit">("new");

  const savedQueryKey = ["saved-filters", moduleKey];
  const { data: saved = [], isSuccess } = useQuery<SavedFilter[]>({
    queryKey: savedQueryKey,
    queryFn: () => savedFilterService.list(moduleKey),
    staleTime: 60_000,
  });
  const reloadSaved = () => queryClient.invalidateQueries({ queryKey: savedQueryKey });

  // New visit: open the list with my default filter (once, and only if I did
  // not pick or clear a filter in this tab already).
  const defaultTried = useRef(false);
  useEffect(() => {
    if (!isSuccess || defaultTried.current) return;
    defaultTried.current = true;
    if (value || readSession(touchedKey(moduleKey), false)) return;
    const d = saved.find((s) => s.is_default);
    if (d) onChange({ match: d.match, rules: d.rules, name: d.name, id: d._id });
  }, [isSuccess, saved, value, moduleKey, onChange]);

  const byKey = useMemo(() => Object.fromEntries(fields.map((f) => [f.key, f])), [fields]);
  const fieldOptions = fields.map((f) => ({ value: f.key, label: tr(f.label) }));
  const count = value?.rules.length || 0;
  const dateActive = !!dateFilter && dateFilter.value.period !== "all";
  const badge = count + extraCount + (dateActive ? 1 : 0);

  const openNew = () => {
    setDraft({ match: "all", rules: [] });
    setName("");
    setShared(false);
    setIsDefault(false);
    setSaveIt(true);
    setEditingId(null);
    setMode("new");
    setMenuOpen(false);
    setDialogOpen(true);
  };
  const openEdit = () => {
    const current = value || { match: "all" as const, rules: [] };
    setDraft({ match: current.match, rules: current.rules.map((r) => ({ ...r })) });
    const s = saved.find((x) => x._id === current.id) || saved.find((x) => x.name === current.name);
    const mine = !!s?.is_mine;
    setName(mine ? s!.name : "");
    setShared(mine ? s!.shared : false);
    setIsDefault(!!s?.is_default);
    setSaveIt(true);
    setEditingId(mine ? s!._id : null);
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

  const saveMutation = useMutation({
    mutationFn: (body: any) => (editingId ? savedFilterService.update(editingId, body) : savedFilterService.create({ module: moduleKey, ...body })),
  });

  const check = (): FilterRule[] | null => {
    if (!draft.rules.length) {
      toast.error(tr("Add at least one rule"));
      return null;
    }
    for (const r of draft.rules) {
      const problem = ruleProblem(r, byKey[r.field]);
      if (problem) {
        toast.error(`${tr(byKey[r.field]?.label || r.field)}: ${problem}`);
        return null;
      }
    }
    return cleanRules(draft.rules);
  };

  const submit = async () => {
    const rules = check();
    if (!rules) return;
    if (!saveIt) {
      onChange({ match: draft.match, rules });
      setDialogOpen(false);
      return;
    }
    const n = name.trim();
    if (!n) return toast.error(tr("Enter the filter name"));
    try {
      const row = (await saveMutation.mutateAsync({ name: n, match: draft.match, rules, shared, is_default: isDefault })) as SavedFilter;
      reloadSaved();
      onChange({ match: row.match, rules: row.rules, name: row.name, id: row._id });
      toast.success(tr("Filter saved"));
      setDialogOpen(false);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || e?.message || tr("Could not save the filter"));
    }
  };

  const useSaved = (s: SavedFilter) => {
    onChange({ match: s.match, rules: s.rules, name: s.name, id: s._id });
    setMenuOpen(false);
  };
  const removeSaved = async (s: SavedFilter) => {
    if (!window.confirm(`${tr("Delete filter")} "${s.name}"?`)) return;
    try {
      await savedFilterService.remove(s._id);
      reloadSaved();
      if (value?.id === s._id) onChange(null);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || e?.message || tr("Could not delete the filter"));
    }
  };
  const toggleDefault = async (s: SavedFilter) => {
    try {
      await savedFilterService.update(s._id, { is_default: !s.is_default });
      reloadSaved();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || e?.message || tr("Could not change the default"));
    }
  };

  const canSubmit = !saveIt || !!name.trim();

  return (
    <>
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant={badge ? "default" : "outline"}
            size="icon"
            className={cn("relative h-9 w-9 shrink-0", className)}
            aria-label={tr("Filter")}
            title={[
              count ? `${tr("Filter")}: ${value?.name || `${count} ${tr("rule(s)")}`}` : "",
              dateActive ? `${tr(dateFilter!.field)}: ${dateFilterLabel(dateFilter!.value)}` : "",
            ].filter(Boolean).join(" · ") || tr("Filter")}
            data-testid={`rule-filter-${moduleKey}`}
          >
            <Filter className="h-4 w-4" />
            {badge > 0 && (
              <span className="absolute -right-1 -top-1 rounded-full bg-amber-500 px-1 text-[10px] font-bold leading-4 text-white">{badge}</span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" collisionPadding={8} className="w-80 max-w-[calc(100vw-1rem)] p-0">
          {dateFilter && (
            <div className="grid grid-cols-2 gap-1 border-b p-1" role="tablist">
              {(["filter", "date"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  onClick={() => setTab(k)}
                  className={cn("flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold", tab === k ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted")}
                >
                  {k === "filter" ? tr("Filter") : tr("Date")}
                  {(k === "filter" ? count + extraCount : dateActive ? 1 : 0) > 0 && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                </button>
              ))}
            </div>
          )}
          {dateFilter && tab === "date" ? (
            <div className="p-1.5">
              <DatePeriodPanel value={dateFilter.value} onChange={dateFilter.onChange} field={dateFilter.field} onDone={() => setMenuOpen(false)} />
            </div>
          ) : (
          <>
          <div className="flex items-center divide-x divide-border border-b px-1 py-2 text-sm">
            <button type="button" className="px-3 text-primary hover:underline" onClick={openNew}>{tr("New Filter")}</button>
            <button type="button" className="px-3 text-primary hover:underline disabled:text-muted-foreground disabled:no-underline" disabled={!count} onClick={clear}>{tr("Clear Filter")}</button>
            <button type="button" className="px-3 text-primary hover:underline disabled:text-muted-foreground disabled:no-underline" disabled={!count} onClick={openEdit}>{tr("Edit")}</button>
          </div>
          <div className="max-h-72 overflow-y-auto py-1">
            {saved.length === 0 ? (
              <p className="px-3 py-3 text-xs text-muted-foreground">{tr("No saved filters yet. Make one with New Filter.")}</p>
            ) : (
              saved.map((s) => (
                <div key={s._id} className="group flex items-center gap-2 px-3 py-1.5 hover:bg-muted/60" data-testid="saved-filter">
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm" onClick={() => useSaved(s)}>
                    <Check className={cn("h-3.5 w-3.5 shrink-0", value?.id === s._id ? "opacity-100 text-primary" : "opacity-0")} />
                    <span className="truncate">{s.name}</span>
                    {s.shared && <Share2 className="h-3 w-3 shrink-0 text-muted-foreground" aria-label={tr("Shared")} />}
                    {!s.is_mine && s.created_by_name && <span className="truncate text-[11px] text-muted-foreground">· {s.created_by_name}</span>}
                  </button>
                  <button
                    type="button"
                    className={cn("shrink-0", s.is_default ? "text-amber-500" : "text-muted-foreground opacity-0 group-hover:opacity-100")}
                    onClick={() => toggleDefault(s)}
                    title={s.is_default ? tr("Default - click to remove") : tr("Mark as default")}
                    aria-label={s.is_default ? tr("Remove default") : tr("Mark as default")}
                  >
                    <Star className={cn("h-3.5 w-3.5", s.is_default && "fill-current")} />
                  </button>
                  {s.is_mine && (
                    <button type="button" className="shrink-0 text-muted-foreground opacity-0 hover:text-red-600 group-hover:opacity-100" onClick={() => removeSaved(s)} aria-label={`${tr("Delete")} ${s.name}`}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
          {extra && <div className="max-h-[45vh] space-y-3 overflow-y-auto border-t p-3">{extra}</div>}
          </>
          )}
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

            {saveIt && (
              <div className="space-y-3 border-t pt-4">
                <div className="space-y-1.5">
                  <Label htmlFor={`filter-name-${moduleKey}`}>
                    <span className="text-red-500">*</span> {tr("Filter name")}
                  </Label>
                  <Input id={`filter-name-${moduleKey}`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={shared} onCheckedChange={(v) => setShared(!!v)} aria-label={tr("Share with other team members?")} />
                  {tr("Share with other team members?")}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={isDefault} onCheckedChange={(v) => setIsDefault(!!v)} aria-label={tr("Mark as default")} />
                  {tr("Mark as default")}
                </label>
              </div>
            )}
          </div>
          <DialogFooter className="items-center gap-3 sm:justify-end">
            <label className="flex items-center gap-2 text-sm">
              {tr("Save Filter")}
              <Switch checked={saveIt} onCheckedChange={setSaveIt} aria-label={tr("Save Filter")} />
            </label>
            <Button onClick={submit} disabled={!canSubmit || saveMutation.isPending} data-testid="filter-submit">
              {saveIt ? (saveMutation.isPending ? tr("Saving...") : tr("Apply and Save")) : tr("Apply")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
