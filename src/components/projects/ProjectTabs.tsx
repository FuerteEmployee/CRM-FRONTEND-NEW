// Project > View: the data for every tab (Tasks, Timesheets, Milestones, Files,
// Discussions, Gantt, Tickets, Contracts, Sales, Notes, Activity).
// Each tab loads its own data when it is opened, so it is always current.
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TableContainer, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableEmpty } from "@/components/ui/table";
import { Plus, Trash2, Upload, Paperclip, MessageSquare, ChevronLeft, Send, Pencil, X, Search } from "lucide-react";
import { apiClient } from "@/api/client";
import { taskService } from "@/api/services/task.service";
import { fileService } from "@/api/services/file.service";
import { noteService } from "@/api/services/note.service";
import { contractService } from "@/api/services/contract.service";
import { supportService } from "@/api/services/support.service";
import { salesService } from "@/api/services/sales.service";
import { estimateService } from "@/api/services/estimate.service";
import { TaskViewModal } from "@/components/tasks/TaskViewModal";
import { InquiryOutcomeDialog } from "@/components/tasks/InquiryOutcomeDialog";
import { useToast } from "@/hooks/use-toast";
import { useCurrency } from "@/context/CurrencyContext";
import { formatDate, formatDateTime } from "@/lib/dateFormat";
import { cn } from "@/lib/utils";
import { formatHours } from "@/lib/duration";
import { uploadFileUrl } from "@/lib/uploadUrl";
import { Linkify } from "@/components/chat/LinkifiedText";
import { tr } from "@/lib/i18nText";
import { DateFilter } from "@/components/ui/date-filter";
import { ALL_DATES, inDateFilter, type DateFilterValue } from "@/lib/dateRange";

// ── Shared ────────────────────────────────────────────────────────────────

// Same ids as the Tasks module (Backend models/Task.js).
export const TASK_STATUSES = [
  { id: 1, label: "Not Started", color: "bg-slate-100 text-slate-700 border-slate-200" },
  { id: 2, label: "In Progress", color: "bg-blue-50 text-blue-700 border-blue-200" },
  { id: 3, label: "Testing", color: "bg-purple-50 text-purple-700 border-purple-200" },
  { id: 4, label: "Awaiting Feedback", color: "bg-yellow-50 text-yellow-700 border-yellow-200" },
  { id: 5, label: "Complete", color: "bg-green-50 text-green-700 border-green-200" },
];
const PRIORITY_LABELS: Record<number, string> = { 1: "Low", 2: "Medium", 3: "High", 4: "Urgent" };

const listOf = (r: any): any[] => {
  if (Array.isArray(r)) return r;
  if (Array.isArray(r?.data)) return r.data;
  if (Array.isArray(r?.data?.data)) return r.data.data;
  return [];
};

const idOf = (v: any): string => String(v && typeof v === "object" ? v._id ?? "" : v ?? "");

const personName = (p: any): string =>
  p && typeof p === "object" ? `${p.firstname || ""} ${p.lastname || ""}`.trim() || p.email || "" : "";

// Key encoded: an old file named "Bill #12.pdf" must still open.
const fileUrl = uploadFileUrl;

const errText = (err: any) => err?.response?.data?.message || err?.message || "Something went wrong";

const Loading = () => (
  <div className="space-y-2">
    {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-xl" />)}
  </div>
);

const ErrorBox = ({ error }: { error: any }) => (
  <Card className="rounded-2xl border-red-200 bg-red-50">
    <CardContent className="p-6 text-sm text-red-700">
      {error?.status === 403 ? "You don't have permission to see this." : `Could not load: ${errText(error)}`}
    </CardContent>
  </Card>
);

// ── Search + filters (every tab) ──────────────────────────────────────────
// Each tab already holds its whole list, so searching/filtering is done here
// in the browser. A filter value of "all" means "not filtered".

type FilterOpt = { value: string; label: string };
type FilterDef = { key: string; label: string; options: FilterOpt[] };

const DAY_MS = 24 * 60 * 60 * 1000;
const todayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** True when the search is empty or any of the parts contains it. */
const matchText = (q: string, ...parts: any[]) => {
  const s = q.trim().toLowerCase();
  return !s || parts.some((p) => String(p ?? "").toLowerCase().includes(s));
};

/** Sorted, de-duplicated options from a list (empty values left out). */
const uniqueOpts = (items: any[], get: (x: any) => string | null | undefined): FilterOpt[] => {
  const seen = new Set<string>();
  items.forEach((x) => { const v = get(x); if (v) seen.add(String(v)); });
  return [...seen].sort((a, b) => a.localeCompare(b)).map((v) => ({ value: v, label: v }));
};

/** Id → label options (e.g. staff id → name), sorted by label. */
const idOpts = (pairs: [string, string][]): FilterOpt[] => {
  const map = new Map<string, string>();
  pairs.forEach(([id, label]) => { if (id && label && !map.has(id)) map.set(id, label); });
  return [...map].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
};

export function useTabFilters() {
  const [search, setSearch] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [date, setDate] = useState<DateFilterValue>(ALL_DATES);
  const get = (k: string) => values[k] || "all";
  const set = (k: string, v: string) => setValues((p) => ({ ...p, [k]: v }));
  const reset = () => { setSearch(""); setValues({}); setDate(ALL_DATES); };
  /** Is this date inside the chosen date filter? */
  const inDate = (d: any) => inDateFilter(d, date);
  const active = !!search.trim() || date.period !== "all" || Object.values(values).some((v) => v && v !== "all");
  return { search, setSearch, get, set, date, setDate, inDate, reset, active };
}
type TabFilters = ReturnType<typeof useTabFilters>;

const emptyText = (f: TabFilters, fallback: string) =>
  f.active ? "Nothing matches your search or filters." : fallback;

function TabToolbar({
  f,
  placeholder,
  filters = [],
  dateField,
  shown,
  total,
  children,
}: {
  f: TabFilters;
  placeholder: string;
  filters?: FilterDef[];
  /** Shows the date filter; the name of the date it filters by. */
  dateField?: string;
  shown: number;
  total: number;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="relative w-full sm:w-64">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={f.search}
          onChange={(e) => f.setSearch(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-9 rounded-xl pl-8"
        />
      </div>
      {filters.map((d) => (
        <Select key={d.key} value={f.get(d.key)} onValueChange={(v) => f.set(d.key, v)}>
          <SelectTrigger className="h-9 w-full rounded-xl text-xs sm:w-[170px]" aria-label={d.label}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{tr("All")} {d.label}</SelectItem>
            {d.options.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      ))}
      {dateField && <DateFilter value={f.date} onChange={f.setDate} field={dateField} className="rounded-xl" />}
      {f.active && (
        <Button variant="ghost" size="sm" className="h-9 gap-1 text-xs" onClick={f.reset}>
          <X className="h-3.5 w-3.5" /> {tr("Clear")}
        </Button>
      )}
      <div className="flex items-center gap-2 sm:ml-auto">
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {f.active ? `${shown} of ${total}` : `${total} total`}
        </span>
        {children}
      </div>
    </div>
  );
}

/** Staff id → name, from the assignable staff list. */
export const useStaffNames = (staff: any[]) =>
  useMemo(() => {
    const map = new Map<string, string>();
    staff.forEach((s: any) => map.set(String(s._id), personName(s)));
    return map;
  }, [staff]);

// ── Tasks ─────────────────────────────────────────────────────────────────

export function ProjectTasksTab({
  tasks,
  isLoading,
  staff,
  readOnly,
}: {
  tasks: any[];
  isLoading: boolean;
  staff: any[];
  readOnly?: boolean;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const staffNames = useStaffNames(staff);
  const [viewId, setViewId] = useState<string | null>(null);
  const [outcomeTask, setOutcomeTask] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const staffOptions = useMemo(
    () => staff.map((s: any) => ({ label: personName(s), value: s._id })),
    [staff]
  );

  // The modal always gets the task from the freshly loaded list, so a status
  // change made inside it (or anywhere else) shows up straight away.
  const viewTask = useMemo(() => {
    const t = tasks.find((x: any) => x._id === viewId);
    return t ? { ...t, displayStatus: t.status || 1, displayPriority: t.priority || 2, isTodo: false } : null;
  }, [tasks, viewId]);

  const statusMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => taskService.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["project-activity"] });
      toast({ title: tr("Task status updated") });
    },
    onError: (err: any) => toast({ title: tr("Error"), description: errText(err), variant: "destructive" }),
  });

  const changeStatus = (task: any, status: number) => {
    if (status === Number(task.status)) return;
    // An Inquiry task can only be completed as Won or Lost (same rule as the Tasks page).
    if (status === 5 && task.category === "Inquiry") {
      setOutcomeTask(task);
      return;
    }
    statusMutation.mutate({ id: task._id, data: { status } });
  };

  const counts = useMemo(() => {
    const c: Record<number, number> = {};
    tasks.forEach((t: any) => { const s = Number(t.status) || 1; c[s] = (c[s] || 0) + 1; });
    return c;
  }, [tasks]);

  const f = useTabFilters();
  const assigneeNames = (t: any) =>
    (t.assignees || []).map((a: any) => staffNames.get(idOf(a)) || personName(a)).filter(Boolean);
  const assigneeOptions = useMemo(
    () => idOpts(tasks.flatMap((t: any) => (t.assignees || []).map((a: any) => [idOf(a), staffNames.get(idOf(a)) || personName(a)] as [string, string]))),
    [tasks, staffNames]
  );
  const shown = useMemo(() => {
    const today = todayStart();
    const priority = f.get("priority");
    const assignee = f.get("assignee");
    const due = f.get("due");
    return tasks.filter((t: any) => {
      if (statusFilter !== "all" && String(Number(t.status) || 1) !== statusFilter) return false;
      if (priority !== "all" && String(t.priority || 2) !== priority) return false;
      if (assignee !== "all" && !(t.assignees || []).some((a: any) => idOf(a) === assignee)) return false;
      if (due !== "all") {
        const d = t.duedate ? new Date(t.duedate).getTime() : null;
        if (due === "overdue" && !(d !== null && d < today && Number(t.status) !== 5)) return false;
        if (due === "today" && !(d !== null && d >= today && d < today + DAY_MS)) return false;
        if (due === "week" && !(d !== null && d >= today && d < today + 7 * DAY_MS)) return false;
        if (due === "none" && d !== null) return false;
      }
      if (!f.inDate(t.startdate)) return false;
      return matchText(f.search, t.name, assigneeNames(t).join(" "), (t.tags || []).join?.(" "));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, statusFilter, f.search, f.get("priority"), f.get("assignee"), f.get("due"), f.date, staffNames]);

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-4">
      <TabToolbar
        f={f}
        placeholder={tr("Search tasks, assignees, tags...")}
        dateField="Start date"
        shown={shown.length}
        total={tasks.length}
        filters={[
          { key: "priority", label: "Priorities", options: Object.entries(PRIORITY_LABELS).map(([v, l]) => ({ value: v, label: l })) },
          { key: "assignee", label: "Assignees", options: assigneeOptions },
          {
            key: "due",
            label: "Due Dates",
            options: [
              { value: "overdue", label: "Overdue" },
              { value: "today", label: "Due today" },
              { value: "week", label: "Due in 7 days" },
              { value: "none", label: "No due date" },
            ],
          },
        ]}
      />
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {TASK_STATUSES.map((s) => (
          <button
            key={s.id}
            onClick={() => setStatusFilter(statusFilter === String(s.id) ? "all" : String(s.id))}
            className={cn(
              "rounded-xl border p-3 text-left transition-colors",
              statusFilter === String(s.id) ? "border-primary bg-primary/5" : "border-border/50 hover:bg-muted/40"
            )}
          >
            <p className="text-lg font-black">{counts[s.id] || 0}</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{s.label}</p>
          </button>
        ))}
      </div>

      <TableContainer>
        <Table>
          <TableHeader>
            <TableRow>
              {["Name", "Status", "Priority", "Assignees", "Created By", "Start Date", "Due Date"].map((h) => (
                <TableHead key={h}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 ? (
              <TableEmpty colSpan={7}>
                {f.active || statusFilter !== "all" ? "Nothing matches your search or filters." : "No tasks linked to this project yet."}
              </TableEmpty>
            ) : (
              shown.map((t: any) => {
                const statusId = Number(t.status) || 1;
                const status = TASK_STATUSES.find((s) => s.id === statusId) || TASK_STATUSES[0];
                const assignees = (t.assignees || [])
                  .map((a: any) => staffNames.get(idOf(a)) || personName(a))
                  .filter(Boolean)
                  .join(", ");
                return (
                  <TableRow key={t._id} className="cursor-pointer" onClick={() => setViewId(t._id)}>
                    <TableCell className="font-medium text-primary hover:underline">{t.name}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      {readOnly ? (
                        <Badge variant="outline" className={cn("font-bold", status.color)}>{status.label}</Badge>
                      ) : (
                        <Select value={String(statusId)} onValueChange={(v) => changeStatus(t, Number(v))}>
                          <SelectTrigger className={cn("h-8 w-[160px] rounded-lg text-xs font-bold border", status.color)}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TASK_STATUSES.map((s) => (
                              <SelectItem key={s.id} value={String(s.id)}>{s.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{PRIORITY_LABELS[t.priority] || "Medium"}</TableCell>
                    <TableCell className="text-muted-foreground">{assignees || "-"}</TableCell>
                    <TableCell className="text-muted-foreground">{t.created_by_name || staffNames.get(idOf(t.created_by)) || "-"}</TableCell>
                    <TableCell className="text-muted-foreground">{t.startdate ? formatDate(t.startdate) : "-"}</TableCell>
                    <TableCell className="text-muted-foreground">{t.duedate ? formatDate(t.duedate) : "-"}</TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {viewTask && (
        <TaskViewModal
          isOpen={!!viewTask}
          onClose={() => setViewId(null)}
          task={viewTask}
          staffOptions={staffOptions}
        />
      )}
      <InquiryOutcomeDialog
        isOpen={!!outcomeTask}
        onClose={() => setOutcomeTask(null)}
        taskName={outcomeTask?.name}
        onSelect={(outcome: "Won" | "Lost") => {
          if (outcomeTask) statusMutation.mutate({ id: outcomeTask._id, data: { status: 5, inquiry_outcome: outcome } });
          setOutcomeTask(null);
        }}
      />
    </div>
  );
}

// ── Timesheets ────────────────────────────────────────────────────────────

// "1h 30m 00s" — the CRM-wide time format.
const formatHM = (hoursFloat: number): string => formatHours(hoursFloat);

export function ProjectTimesheetsTab({ entries, tasks, staff }: { entries: any[]; tasks: any[]; staff: any[] }) {
  const staffNames = useStaffNames(staff);
  const taskNames = useMemo(() => new Map(tasks.map((t: any) => [String(t._id), t.name])), [tasks]);
  const f = useTabFilters();
  const memberId = (e: any) => String(e.member || idOf(e.created_by) || "");
  const memberName = (e: any) => staffNames.get(String(e.member)) || e.member || staffNames.get(idOf(e.created_by)) || "";
  const taskName = (e: any) => taskNames.get(String(e.task)) || e.task || "";
  const filtered = entries.filter((e: any) => {
    if (f.get("member") !== "all" && memberId(e) !== f.get("member")) return false;
    if (f.get("task") !== "all" && String(e.task) !== f.get("task")) return false;
    if (f.get("billable") === "yes" && !e.billable) return false;
    if (f.get("billable") === "no" && e.billable) return false;
    if (!f.inDate(e.date)) return false;
    return matchText(f.search, memberName(e), taskName(e), e.note, e.description);
  });
  // Totals follow the search/filters, so they answer "how much for this member/task".
  const total = filtered.reduce((s: number, e: any) => s + (Number(e.hours) || 0), 0);
  const billable = filtered.filter((e: any) => e.billable).reduce((s: number, e: any) => s + (Number(e.hours) || 0), 0);
  const sorted = [...filtered].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <div className="space-y-4">
      <TabToolbar
        f={f}
        placeholder={tr("Search member or task...")}
        dateField="Date"
        shown={filtered.length}
        total={entries.length}
        filters={[
          { key: "member", label: "Members", options: idOpts(entries.map((e: any) => [memberId(e), memberName(e)] as [string, string])) },
          { key: "task", label: "Tasks", options: idOpts(entries.map((e: any) => [String(e.task || ""), taskName(e)] as [string, string])) },
          { key: "billable", label: "Billable / Not", options: [{ value: "yes", label: "Billable" }, { value: "no", label: "Not billable" }] },
        ]}
      />
      <div className="grid grid-cols-2 gap-3 max-w-md">
        <Card className="rounded-xl"><CardContent className="p-4"><p className="text-lg font-black">{formatHM(total)}</p><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{tr("Total Logged")}</p></CardContent></Card>
        <Card className="rounded-xl"><CardContent className="p-4"><p className="text-lg font-black">{formatHM(billable)}</p><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{tr("Billable")}</p></CardContent></Card>
      </div>
      <TableContainer>
        <Table>
          <TableHeader>
            <TableRow>
              {["Member", "Task", "Date", "Time", "Billable"].map((h) => <TableHead key={h}>{h}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.length === 0 ? (
              <TableEmpty colSpan={5}>{emptyText(f, "No time logged on this project yet. Start a task's timer to log time.")}</TableEmpty>
            ) : (
              sorted.map((e: any) => (
                <TableRow key={e._id}>
                  <TableCell>{staffNames.get(String(e.member)) || e.member || staffNames.get(idOf(e.created_by)) || "-"}</TableCell>
                  <TableCell>{taskNames.get(String(e.task)) || e.task || "-"}</TableCell>
                  <TableCell className="text-muted-foreground">{e.date ? formatDate(e.date) : "-"}</TableCell>
                  <TableCell className="font-bold">{formatHM(Number(e.hours) || 0)}</TableCell>
                  <TableCell className="text-muted-foreground">{e.billable ? "Yes" : "No"}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </div>
  );
}

// ── Milestones ────────────────────────────────────────────────────────────

const emptyMilestone = { name: "", description: "", due_date: "", milestone_order: "0" };

export function ProjectMilestonesTab({ projectId, readOnly }: { projectId: string; readOnly?: boolean }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(emptyMilestone);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const key = ["project-milestones", projectId];

  const { data: milestones = [], isLoading, error } = useQuery<any[]>({
    queryKey: key,
    queryFn: () => apiClient.get(`/milestones?project=${projectId}`).then(listOf),
  });

  const done = () => {
    queryClient.invalidateQueries({ queryKey: key });
    queryClient.invalidateQueries({ queryKey: ["project-activity", projectId] });
  };
  const close = () => { setForm(emptyMilestone); setEditingId(null); setShowForm(false); };

  const save = useMutation({
    mutationFn: () => {
      const payload = { ...form, milestone_order: Number(form.milestone_order) || 0, due_date: form.due_date || null, project: projectId };
      return editingId ? apiClient.put(`/milestones/${editingId}`, payload) : apiClient.post("/milestones", payload);
    },
    onSuccess: () => { done(); toast({ title: editingId ? "Milestone updated" : "Milestone created" }); close(); },
    onError: (err: any) => toast({ title: tr("Error"), description: errText(err), variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/milestones/${id}`),
    onSuccess: () => { done(); toast({ title: tr("Milestone deleted") }); },
    onError: (err: any) => toast({ title: tr("Error"), description: errText(err), variant: "destructive" }),
  });

  const f = useTabFilters();
  const today = todayStart();
  const shownMilestones = milestones.filter((m: any) => {
    const d = m.due_date ? new Date(m.due_date).getTime() : null;
    const due = f.get("due");
    if (due === "overdue" && !(d !== null && d < today)) return false;
    if (due === "upcoming" && !(d !== null && d >= today)) return false;
    if (due === "month" && !(d !== null && d >= today && d < today + 30 * DAY_MS)) return false;
    if (due === "none" && d !== null) return false;
    if (!f.inDate(m.due_date)) return false;
    return matchText(f.search, m.name, m.description);
  });

  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} />;

  return (
    <div className="space-y-4">
      <TabToolbar
        f={f}
        placeholder={tr("Search milestones...")}
        dateField="Due date"
        shown={shownMilestones.length}
        total={milestones.length}
        filters={[
          {
            key: "due",
            label: "Due Dates",
            options: [
              { value: "overdue", label: "Past due date" },
              { value: "upcoming", label: "Upcoming" },
              { value: "month", label: "Due in 30 days" },
              { value: "none", label: "No due date" },
            ],
          },
        ]}
      >
        {!readOnly && (
          <Button size="sm" className="rounded-xl gap-2" onClick={() => { setForm(emptyMilestone); setEditingId(null); setShowForm(true); }}>
            <Plus className="h-4 w-4" /> {tr("New Milestone")}
          </Button>
        )}
      </TabToolbar>

      {showForm && (
        <Card className="rounded-2xl">
          <CardContent className="p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <Label className="text-xs font-bold">{tr("Name *")}</Label>
                <Input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs font-bold">{tr("Due Date")}</Label>
                <Input type="date" value={form.due_date} onChange={(e) => setForm((p) => ({ ...p, due_date: e.target.value }))} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <Label className="text-xs font-bold">{tr("Description")}</Label>
                <Textarea value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} rows={2} />
              </div>
              <div>
                <Label className="text-xs font-bold">{tr("Order")}</Label>
                <Input type="number" value={form.milestone_order} onChange={(e) => setForm((p) => ({ ...p, milestone_order: e.target.value }))} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={close}>{tr("Cancel")}</Button>
              <Button
                size="sm"
                disabled={save.isPending}
                onClick={() => {
                  if (!form.name.trim()) return toast({ title: tr("Name is required"), variant: "destructive" });
                  save.mutate();
                }}
              >
                {save.isPending ? "Saving..." : "Save"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <TableContainer>
        <Table>
          <TableHeader>
            <TableRow>
              {["#", "Name", "Description", "Due Date", "Created", ""].map((h, i) => <TableHead key={i}>{h}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shownMilestones.length === 0 ? (
              <TableEmpty colSpan={6}>{emptyText(f, "No milestones yet.")}</TableEmpty>
            ) : (
              shownMilestones.map((m: any) => (
                <TableRow key={m._id}>
                  <TableCell className="text-muted-foreground">{m.milestone_order ?? 0}</TableCell>
                  <TableCell className="font-medium">{m.name}</TableCell>
                  <TableCell className="text-muted-foreground max-w-[320px] truncate">{m.description || "-"}</TableCell>
                  <TableCell className="text-muted-foreground">{m.due_date ? formatDate(m.due_date) : "-"}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(m.datecreated || m.createdAt)}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {!readOnly && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => {
                            setEditingId(m._id);
                            setForm({
                              name: m.name || "",
                              description: m.description || "",
                              due_date: m.due_date ? String(m.due_date).slice(0, 10) : "",
                              milestone_order: String(m.milestone_order ?? 0),
                            });
                            setShowForm(true);
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive"
                          onClick={() => { if (window.confirm(`Delete milestone "${m.name}"?`)) remove.mutate(m._id); }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </div>
  );
}

// ── Files ─────────────────────────────────────────────────────────────────

/** Friendly file kind from the MIME type or extension (for the Type filter). */
const fileKind = (f: any): string => {
  const t = String(f?.filetype || "").toLowerCase();
  const ext = String(f?.file_name || "").toLowerCase().split(".").pop() || "";
  if (t.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext)) return "Images";
  if (t.includes("pdf") || ext === "pdf") return "PDF";
  if (t.startsWith("video/") || ["mp4", "mov", "avi", "mkv"].includes(ext)) return "Videos";
  if (t.startsWith("audio/") || ["mp3", "wav", "m4a", "ogg"].includes(ext)) return "Audio";
  if (t.includes("sheet") || t.includes("excel") || t.includes("csv") || ["xls", "xlsx", "csv"].includes(ext)) return "Spreadsheets";
  if (t.includes("word") || t.includes("document") || t.startsWith("text/") || ["doc", "docx", "txt", "rtf"].includes(ext)) return "Documents";
  if (t.includes("zip") || t.includes("compressed") || ["zip", "rar", "7z"].includes(ext)) return "Archives";
  return "Other";
};

export function ProjectFilesTab({ projectId, readOnly }: { projectId: string; readOnly?: boolean }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const key = ["project-files", projectId];
  // Upload progress: % sent, plus what is being sent (shown under the drop box).
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null);

  const { data: files = [], isLoading, error } = useQuery<any[]>({
    queryKey: key,
    queryFn: () => fileService.getFiles(projectId, "project").then(listOf),
  });

  const upload = useMutation({
    mutationFn: (list: File[]) => {
      const mb = list.reduce((n, x) => n + (x.size || 0), 0) / (1024 * 1024);
      const label = `${list.length === 1 ? list[0].name : `${list.length} files`} · ${mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(mb * 1024))} KB`}`;
      setProgress({ pct: 0, label });
      return fileService.uploadFiles(projectId, "project", list, (pct: number) => setProgress({ pct, label }));
    },
    onSettled: () => setProgress(null),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: key });
      queryClient.invalidateQueries({ queryKey: ["project-activity", projectId] });
      toast({ title: tr("Files uploaded") });
    },
    onError: (err: any) => toast({ title: tr("Upload failed"), description: errText(err), variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => fileService.deleteFile(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: key }); toast({ title: tr("File deleted") }); },
    onError: (err: any) => toast({ title: tr("Error"), description: errText(err), variant: "destructive" }),
  });

  const f = useTabFilters();
  const shownFiles = files.filter((file: any) => {
    if (f.get("kind") !== "all" && fileKind(file) !== f.get("kind")) return false;
    if (f.get("by") !== "all" && personName(file.addedfrom) !== f.get("by")) return false;
    if (!f.inDate(file.dateadded || file.createdAt)) return false;
    return matchText(f.search, file.file_name, file.filetype, personName(file.addedfrom));
  });

  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} />;

  return (
    <div className="space-y-4">
      <TabToolbar
        f={f}
        placeholder={tr("Search file name...")}
        dateField="Date added"
        shown={shownFiles.length}
        total={files.length}
        filters={[
          { key: "kind", label: "File Types", options: uniqueOpts(files, fileKind) },
          { key: "by", label: "Uploaders", options: uniqueOpts(files, (x) => personName(x.addedfrom)) },
        ]}
      />
      {!readOnly && (
        <>
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const list = Array.from(e.target.files || []);
              if (list.length) upload.mutate(list);
              e.target.value = "";
            }}
          />
          <div
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const list = Array.from(e.dataTransfer.files || []);
              if (list.length) upload.mutate(list);
            }}
            className="border-2 border-dashed border-border rounded-2xl p-8 flex flex-col items-center gap-2 cursor-pointer hover:border-primary/50 hover:bg-muted/30 transition-colors"
          >
            <Upload className="h-5 w-5 text-muted-foreground" />
            <span className="text-sm font-bold text-muted-foreground">
              {upload.isPending ? "Uploading..." : "Drop files here or click to upload"}
            </span>
          </div>
          {progress && (
            <div data-testid="project-upload-progress" className="rounded-xl border border-border p-3 space-y-1.5">
              <div className="flex justify-between gap-3 text-xs">
                <span className="truncate text-muted-foreground">{progress.label}</span>
                <span className="font-bold">{progress.pct < 100 ? `${progress.pct}%` : tr("Saving...")}</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div className="h-full bg-primary transition-all" style={{ width: `${progress.pct}%` }} />
              </div>
            </div>
          )}
        </>
      )}

      <TableContainer>
        <Table>
          <TableHeader>
            <TableRow>
              {["File", "Type", "Uploaded By", "Date", ""].map((h, i) => <TableHead key={i}>{h}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shownFiles.length === 0 ? (
              <TableEmpty colSpan={5}>{emptyText(f, "No files uploaded to this project.")}</TableEmpty>
            ) : (
              shownFiles.map((file: any) => (
                <TableRow key={file._id}>
                  <TableCell>
                    <a href={fileUrl(file.attachment_key)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-primary hover:underline font-medium">
                      <Paperclip className="h-4 w-4 shrink-0" /> {file.file_name}
                    </a>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{file.filetype || "-"}</TableCell>
                  <TableCell className="text-muted-foreground">{personName(file.addedfrom) || "-"}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(file.dateadded || file.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    {!readOnly && (
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => { if (window.confirm(`Delete "${file.file_name}"?`)) remove.mutate(file._id); }}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </div>
  );
}

// ── Discussions ───────────────────────────────────────────────────────────

export function ProjectDiscussionsTab({ projectId, currentUserId, isAdmin }: { projectId: string; currentUserId?: string; isAdmin?: boolean }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const key = ["project-discussions", projectId];
  const [openId, setOpenId] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [newForm, setNewForm] = useState({ subject: "", description: "" });
  const [comment, setComment] = useState("");

  const { data: discussions = [], isLoading, error } = useQuery<any[]>({
    queryKey: key,
    queryFn: () => apiClient.get(`/project-discussions?project=${projectId}`).then(listOf),
  });
  const open = discussions.find((d: any) => d._id === openId);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: key });
    queryClient.invalidateQueries({ queryKey: ["project-activity", projectId] });
  };

  const create = useMutation({
    mutationFn: () => apiClient.post("/project-discussions", { ...newForm, project: projectId }),
    onSuccess: (d: any) => { refresh(); setShowNew(false); setNewForm({ subject: "", description: "" }); setOpenId(d?._id || null); },
    onError: (err: any) => toast({ title: tr("Error"), description: errText(err), variant: "destructive" }),
  });
  const addComment = useMutation({
    mutationFn: () => apiClient.post(`/project-discussions/${openId}/comments`, { text: comment }),
    onSuccess: () => { refresh(); setComment(""); },
    onError: (err: any) => toast({ title: tr("Error"), description: errText(err), variant: "destructive" }),
  });
  const deleteComment = useMutation({
    mutationFn: (commentId: string) => apiClient.delete(`/project-discussions/${openId}/comments/${commentId}`),
    onSuccess: refresh,
    onError: (err: any) => toast({ title: tr("Error"), description: errText(err), variant: "destructive" }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/project-discussions/${id}`),
    onSuccess: () => { refresh(); setOpenId(null); toast({ title: tr("Discussion deleted") }); },
    onError: (err: any) => toast({ title: tr("Error"), description: errText(err), variant: "destructive" }),
  });

  const f = useTabFilters();
  const shownDiscussions = discussions.filter((d: any) => {
    if (f.get("by") !== "all" && personName(d.created_by) !== f.get("by")) return false;
    const comments = d.comments || [];
    if (f.get("replies") === "none" && comments.length > 0) return false;
    if (f.get("replies") === "some" && comments.length === 0) return false;
    if (!f.inDate(d.last_activity || d.createdAt)) return false;
    // Search also looks inside the comments.
    return matchText(f.search, d.subject, d.description, ...comments.map((c: any) => c.text));
  });

  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} />;

  if (open) {
    return (
      <Card className="rounded-2xl">
        <CardContent className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <button onClick={() => setOpenId(null)} className="flex items-center gap-1 text-xs font-bold text-primary hover:underline">
                <ChevronLeft className="h-3.5 w-3.5" /> {tr("All discussions")}
              </button>
              <h3 className="text-lg font-black">{open.subject}</h3>
              <p className="text-xs text-muted-foreground">
                {tr("Started by")} {personName(open.created_by) || "Unknown"} · {formatDateTime(open.createdAt)}
              </p>
            </div>
            <Button variant="ghost" size="icon" className="text-destructive" onClick={() => { if (window.confirm("Delete this discussion and all its comments?")) remove.mutate(open._id); }}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          {open.description && <p className="text-sm whitespace-pre-wrap break-words text-foreground/80"><Linkify text={open.description} /></p>}

          <div className="space-y-3 border-t pt-4">
            {(open.comments || []).length === 0 && <p className="text-sm text-muted-foreground italic">{tr("No comments yet.")}</p>}
            {(open.comments || []).map((c: any) => (
              <div key={c._id} className="bg-muted/40 rounded-xl p-3 border border-border/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{personName(c.added_by) || "Unknown"}</span>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-bold text-muted-foreground">{formatDateTime(c.dateadded)}</span>
                    {(isAdmin || idOf(c.added_by) === currentUserId) && (
                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => deleteComment.mutate(c._id)}>
                        <X className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                </div>
                <p className="text-sm whitespace-pre-wrap break-words mt-1"><Linkify text={c.text} /></p>
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder={tr("Write a comment...")} rows={2} className="resize-none" />
            <Button className="self-end gap-1" disabled={!comment.trim() || addComment.isPending} onClick={() => addComment.mutate()}>
              <Send className="h-4 w-4" /> {tr("Post")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <TabToolbar
        f={f}
        placeholder={tr("Search subject or comments...")}
        dateField="Last activity"
        shown={shownDiscussions.length}
        total={discussions.length}
        filters={[
          { key: "by", label: "Started By", options: uniqueOpts(discussions, (d) => personName(d.created_by)) },
          { key: "replies", label: "Discussions", options: [{ value: "some", label: "With comments" }, { value: "none", label: "No comments yet" }] },
        ]}
      >
        <Button size="sm" className="rounded-xl gap-2" onClick={() => setShowNew(true)}>
          <Plus className="h-4 w-4" /> {tr("New Discussion")}
        </Button>
      </TabToolbar>
      {showNew && (
        <Card className="rounded-2xl">
          <CardContent className="p-5 space-y-3">
            <div>
              <Label className="text-xs font-bold">{tr("Subject *")}</Label>
              <Input value={newForm.subject} onChange={(e) => setNewForm((p) => ({ ...p, subject: e.target.value }))} />
            </div>
            <div>
              <Label className="text-xs font-bold">{tr("Description")}</Label>
              <Textarea value={newForm.description} onChange={(e) => setNewForm((p) => ({ ...p, description: e.target.value }))} rows={3} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowNew(false)}>{tr("Cancel")}</Button>
              <Button size="sm" disabled={!newForm.subject.trim() || create.isPending} onClick={() => create.mutate()}>
                {create.isPending ? "Saving..." : "Save"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
      <TableContainer>
        <Table>
          <TableHeader>
            <TableRow>
              {["Subject", "Started By", "Comments", "Last Activity"].map((h) => <TableHead key={h}>{h}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shownDiscussions.length === 0 ? (
              <TableEmpty colSpan={4}>{emptyText(f, "No discussions yet. Start one to talk about this project.")}</TableEmpty>
            ) : (
              shownDiscussions.map((d: any) => (
                <TableRow key={d._id} className="cursor-pointer" onClick={() => setOpenId(d._id)}>
                  <TableCell className="font-medium text-primary flex items-center gap-2"><MessageSquare className="h-4 w-4" /> {d.subject}</TableCell>
                  <TableCell className="text-muted-foreground">{personName(d.created_by) || "-"}</TableCell>
                  <TableCell className="text-muted-foreground">{(d.comments || []).length}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDateTime(d.last_activity || d.updatedAt)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </div>
  );
}

// ── Gantt ─────────────────────────────────────────────────────────────────

const DAY = 24 * 60 * 60 * 1000;
const dayStart = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

export function ProjectGanttTab({ tasks, project }: { tasks: any[]; project: any }) {
  const f = useTabFilters();
  const statusSel = f.get("status");
  const visibleTasks = useMemo(
    () =>
      tasks.filter((t: any) =>
        (statusSel === "all" || String(Number(t.status) || 1) === statusSel) && matchText(f.search, t.name)
      ),
    [tasks, statusSel, f.search]
  );
  const toolbar = (
    <TabToolbar
      f={f}
      placeholder={tr("Search tasks on the chart...")}
      shown={visibleTasks.length}
      total={tasks.length}
      filters={[{ key: "status", label: "Statuses", options: TASK_STATUSES.map((s) => ({ value: String(s.id), label: s.label })) }]}
    />
  );
  const rows = useMemo(() => {
    return visibleTasks
      .map((t: any) => {
        const startRaw = t.startdate || t.dateadded || t.createdAt;
        if (!startRaw) return null;
        const start = dayStart(new Date(startRaw));
        let end = t.duedate ? dayStart(new Date(t.duedate)) : new Date(start.getTime());
        if (end < start) end = new Date(start.getTime());
        return { task: t, start, end, noDue: !t.duedate };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => a.start.getTime() - b.start.getTime()) as { task: any; start: Date; end: Date; noDue: boolean }[];
  }, [visibleTasks]);

  if (rows.length === 0) {
    return (
      <div className="space-y-4">
        {toolbar}
        <Card className="rounded-2xl"><CardContent className="p-10 text-center text-sm text-muted-foreground">{emptyText(f, "No tasks to show on the chart yet.")}</CardContent></Card>
      </div>
    );
  }

  const dates = rows.flatMap((r) => [r.start.getTime(), r.end.getTime()]);
  if (project?.start_date) dates.push(dayStart(new Date(project.start_date)).getTime());
  if (project?.deadline) dates.push(dayStart(new Date(project.deadline)).getTime());
  const min = Math.min(...dates);
  const max = Math.max(...dates);
  const totalDays = Math.max(Math.round((max - min) / DAY) + 1, 1);
  const pct = (t: number) => ((t - min) / DAY / totalDays) * 100;
  const today = dayStart(new Date()).getTime();
  const showToday = today >= min && today <= max;

  // Month ticks along the top.
  const ticks: { left: number; label: string }[] = [];
  const cursor = new Date(min);
  cursor.setDate(1);
  while (cursor.getTime() <= max) {
    if (cursor.getTime() >= min) ticks.push({ left: pct(cursor.getTime()), label: cursor.toLocaleString(undefined, { month: "short", year: "2-digit" }) });
    cursor.setMonth(cursor.getMonth() + 1);
  }

  const barColor: Record<number, string> = { 1: "bg-slate-400", 2: "bg-blue-500", 3: "bg-purple-500", 4: "bg-yellow-500", 5: "bg-green-500" };

  return (
    <div className="space-y-4">
    {toolbar}
    <Card className="rounded-2xl">
      <CardContent className="p-5 space-y-3 overflow-x-auto">
        <div className="flex flex-wrap gap-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          {TASK_STATUSES.map((s) => (
            <span key={s.id} className="flex items-center gap-1"><span className={cn("h-2 w-4 rounded", barColor[s.id])} />{s.label}</span>
          ))}
        </div>
        <div className="min-w-[640px]">
          <div className="flex">
            <div className="w-56 shrink-0" />
            <div className="relative flex-1 h-6 border-b">
              {ticks.map((t, i) => (
                <span key={i} className="absolute text-[10px] font-bold text-muted-foreground" style={{ left: `${t.left}%` }}>{t.label}</span>
              ))}
            </div>
          </div>
          {rows.map(({ task, start, end, noDue }) => {
            const left = pct(start.getTime());
            const width = Math.max(((end.getTime() - start.getTime()) / DAY + 1) / totalDays * 100, 0.8);
            return (
              <div key={task._id} className="flex items-center h-9 border-b border-border/40">
                <div className="w-56 shrink-0 pr-3 text-xs font-medium truncate" title={task.name}>{task.name}</div>
                <div className="relative flex-1 h-full">
                  {showToday && <div className="absolute top-0 bottom-0 w-px bg-red-400" style={{ left: `${pct(today)}%` }} />}
                  <div
                    className={cn("absolute top-2 h-5 rounded-md", barColor[Number(task.status) || 1], noDue && "opacity-60")}
                    style={{ left: `${left}%`, width: `${width}%` }}
                    title={`${task.name}: ${formatDate(start.toISOString())} → ${noDue ? "no due date" : formatDate(end.toISOString())}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-[10px] text-muted-foreground">{tr("Bars run from each task's start date to its due date. The red line is today. Faded bars have no due date.")}</p>
      </CardContent>
    </Card>
    </div>
  );
}

// ── Tickets ───────────────────────────────────────────────────────────────

export function ProjectTicketsTab({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const { data: tickets = [], isLoading, error } = useQuery<any[]>({
    queryKey: ["project-tickets", projectId],
    queryFn: () => supportService.getTickets({ project: projectId }).then(listOf),
  });
  const f = useTabFilters();
  const ticketStatus = (t: any) => titleCase(String(t.status || "open"));
  const shownTickets = tickets.filter((t: any) => {
    if (f.get("status") !== "all" && ticketStatus(t) !== f.get("status")) return false;
    if (f.get("priority") !== "all" && (t.priority?.name || "") !== f.get("priority")) return false;
    if (f.get("department") !== "all" && (t.department?.name || "") !== f.get("department")) return false;
    if (f.get("assigned") !== "all" && personName(t.assigned) !== f.get("assigned")) return false;
    if (!f.inDate(t.date || t.createdAt)) return false;
    return matchText(f.search, t.subject, t.ticketid, t.message, personName(t.assigned));
  });
  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  return (
    <div className="space-y-4">
    <TabToolbar
      f={f}
      placeholder={tr("Search ticket subject...")}
        dateField="Created date"
      shown={shownTickets.length}
      total={tickets.length}
      filters={[
        { key: "status", label: "Statuses", options: uniqueOpts(tickets, ticketStatus) },
        { key: "priority", label: "Priorities", options: uniqueOpts(tickets, (t) => t.priority?.name) },
        { key: "department", label: "Departments", options: uniqueOpts(tickets, (t) => t.department?.name) },
        { key: "assigned", label: "Assignees", options: uniqueOpts(tickets, (t) => personName(t.assigned)) },
      ]}
    />
    <TableContainer>
      <Table>
        <TableHeader>
          <TableRow>
            {["Subject", "Department", "Priority", "Status", "Assigned", "Last Reply", "Created"].map((h) => <TableHead key={h}>{h}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shownTickets.length === 0 ? (
            <TableEmpty colSpan={7}>{emptyText(f, "No tickets linked to this project.")}</TableEmpty>
          ) : (
            shownTickets.map((t: any) => (
              <TableRow key={t._id} className="cursor-pointer" onClick={() => navigate(`/admin/support/view/${t._id}`)}>
                <TableCell className="font-medium text-primary">{t.subject}</TableCell>
                <TableCell className="text-muted-foreground">{t.department?.name || "-"}</TableCell>
                <TableCell className="text-muted-foreground">{t.priority?.name || "-"}</TableCell>
                <TableCell><Badge variant="outline" className="capitalize font-bold">{String(t.status || "open").replace(/_/g, " ")}</Badge></TableCell>
                <TableCell className="text-muted-foreground">{personName(t.assigned) || "-"}</TableCell>
                <TableCell className="text-muted-foreground">{t.lastreply ? formatDateTime(t.lastreply) : "No reply yet"}</TableCell>
                <TableCell className="text-muted-foreground">{formatDate(t.date || t.createdAt)}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableContainer>
    </div>
  );
}

// ── Contracts ─────────────────────────────────────────────────────────────

export function ProjectContractsTab({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const { symbol } = useCurrency();
  const { data: contracts = [], isLoading, error } = useQuery<any[]>({
    queryKey: ["project-contracts", projectId],
    queryFn: () => contractService.getContracts({ project: projectId }).then(listOf),
  });
  const f = useTabFilters();
  const today = todayStart();
  const shownContracts = contracts.filter((c: any) => {
    if (f.get("signed") === "yes" && !c.is_signed) return false;
    if (f.get("signed") === "no" && c.is_signed) return false;
    const end = c.dateend ? new Date(c.dateend).getTime() : null;
    if (f.get("state") === "active" && end !== null && end < today) return false;
    if (f.get("state") === "expired" && !(end !== null && end < today)) return false;
    if (f.get("state") === "soon" && !(end !== null && end >= today && end < today + 30 * DAY_MS)) return false;
    if (!f.inDate(c.datestart)) return false;
    return matchText(f.search, c.subject, c.client?.company, c.description);
  });
  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  return (
    <div className="space-y-4">
    <TabToolbar
      f={f}
      placeholder={tr("Search contract or customer...")}
        dateField="Start date"
      shown={shownContracts.length}
      total={contracts.length}
      filters={[
        { key: "signed", label: "Signatures", options: [{ value: "yes", label: "Signed" }, { value: "no", label: "Not signed" }] },
        {
          key: "state",
          label: "Contracts",
          options: [
            { value: "active", label: "Active" },
            { value: "soon", label: "Ending in 30 days" },
            { value: "expired", label: "Expired" },
          ],
        },
      ]}
    />
    <TableContainer>
      <Table>
        <TableHeader>
          <TableRow>
            {["Subject", "Customer", "Value", "Start Date", "End Date", "Signature"].map((h) => <TableHead key={h}>{h}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shownContracts.length === 0 ? (
            <TableEmpty colSpan={6}>{emptyText(f, "No contracts linked to this project.")}</TableEmpty>
          ) : (
            shownContracts.map((c: any) => (
              <TableRow key={c._id} className="cursor-pointer" onClick={() => navigate(`/admin/contracts/view/${c._id}`)}>
                <TableCell className="font-medium text-primary">{c.subject}</TableCell>
                <TableCell className="text-muted-foreground">{c.client?.company || "-"}</TableCell>
                <TableCell>{symbol}{Number(c.contract_value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</TableCell>
                <TableCell className="text-muted-foreground">{c.datestart ? formatDate(c.datestart) : "-"}</TableCell>
                <TableCell className="text-muted-foreground">{c.dateend ? formatDate(c.dateend) : "-"}</TableCell>
                <TableCell>
                  <Badge variant="outline" className={cn("font-bold", c.is_signed ? "bg-green-50 text-green-700 border-green-200" : "bg-slate-50 text-slate-600")}>
                    {c.is_signed ? "Signed" : "Not Signed"}
                  </Badge>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableContainer>
    </div>
  );
}

// ── Sales ─────────────────────────────────────────────────────────────────

const PROPOSAL_STATUS: Record<number, string> = { 1: "Draft", 2: "Sent", 3: "Open", 4: "Revised", 5: "Declined", 6: "Accepted" };
const titleCase = (s: string) => String(s || "-").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export function ProjectSalesTab({ projectId, expenses }: { projectId: string; expenses: any[] }) {
  const navigate = useNavigate();
  const { symbol } = useCurrency();
  const [section, setSection] = useState<"invoices" | "estimates" | "proposals" | "expenses">("invoices");
  const money = (n: any) => `${symbol}${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;

  const invoicesQ = useQuery<any[]>({
    queryKey: ["project-invoices", projectId],
    queryFn: () => salesService.getInvoices({ project: projectId }).then(listOf),
  });
  const estimatesQ = useQuery<any[]>({
    queryKey: ["project-estimates", projectId],
    queryFn: () => estimateService.getEstimates({ project: projectId }).then(listOf),
  });
  const proposalsQ = useQuery<any[]>({
    queryKey: ["project-proposals", projectId],
    queryFn: () => salesService.getProposals({ project: projectId }).then(listOf),
  });

  const sections = [
    { key: "invoices", label: "Invoices", count: (invoicesQ.data || []).length },
    { key: "estimates", label: "Estimates", count: (estimatesQ.data || []).length },
    { key: "proposals", label: "Proposals", count: (proposalsQ.data || []).length },
    { key: "expenses", label: "Expenses", count: expenses.length },
  ] as const;

  const active = { invoices: invoicesQ, estimates: estimatesQ, proposals: proposalsQ, expenses: null }[section];

  // One search/filter bar; it is cleared when you switch section.
  const f = useTabFilters();
  const expenseCategory = (e: any) => e.category?.name || (typeof e.category === "string" ? e.category : "");
  const statusOf: Record<string, (x: any) => string> = {
    invoices: (x) => titleCase(x.status),
    estimates: (x) => titleCase(x.status),
    proposals: (x) => PROPOSAL_STATUS[Number(x.status)] || titleCase(String(x.status)),
    expenses: (x) => (x.invoiceid ? "Invoiced" : x.billable ? "Billable, not invoiced" : "Not billable"),
  };
  const textOf: Record<string, (x: any) => any[]> = {
    invoices: (x) => [x.number, x.client?.company],
    estimates: (x) => [x.number, x.client?.company],
    proposals: (x) => [x.number, x.subject, x.proposal_to],
    expenses: (x) => [x.expense_name, x.name, x.note, expenseCategory(x)],
  };
  const rawList: any[] = section === "expenses" ? expenses : (active?.data as any[]) || [];
  const filterList = (list: any[]) =>
    list.filter((x: any) => {
      if (f.get("status") !== "all" && statusOf[section](x) !== f.get("status")) return false;
      if (section === "expenses" && f.get("category") !== "all" && expenseCategory(x) !== f.get("category")) return false;
      if (!f.inDate(x.date)) return false;
      return matchText(f.search, ...textOf[section](x));
    });
  const invoices = filterList(invoicesQ.data || []);
  const estimates = filterList(estimatesQ.data || []);
  const proposals = filterList(proposalsQ.data || []);
  const shownExpenses = filterList(expenses);
  const shownCount = { invoices, estimates, proposals, expenses: shownExpenses }[section].length;

  return (
    <div className="space-y-4">
      <div className="flex gap-2 flex-wrap">
        {sections.map((s) => (
          <Button key={s.key} size="sm" variant={section === s.key ? "default" : "outline"} className="rounded-xl gap-2" onClick={() => { setSection(s.key); f.reset(); }}>
            {s.label} <Badge variant="secondary" className="rounded-full px-1.5">{s.count}</Badge>
          </Button>
        ))}
      </div>
      <TabToolbar
        f={f}
        placeholder={section === "expenses" ? "Search expense or category..." : section === "proposals" ? "Search number, subject or recipient..." : "Search number or customer..."}
        dateField="Date"
        shown={shownCount}
        total={rawList.length}
        filters={[
          { key: "status", label: "Statuses", options: uniqueOpts(rawList, statusOf[section]) },
          ...(section === "expenses" ? [{ key: "category", label: "Categories", options: uniqueOpts(expenses, expenseCategory) }] : []),
        ]}
      />

      {active?.isLoading ? <Loading /> : active?.error ? <ErrorBox error={active.error} /> : (
        <TableContainer>
          <Table>
            {section === "invoices" && (
              <>
                <TableHeader><TableRow>{["Invoice #", "Customer", "Date", "Due Date", "Amount", "Status"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
                <TableBody>
                  {invoices.length === 0 ? <TableEmpty colSpan={6}>{emptyText(f, "No invoices for this project. Use \"Invoice Project\" to create one.")}</TableEmpty> :
                    invoices.map((inv: any) => (
                      <TableRow key={inv._id} className="cursor-pointer" onClick={() => navigate(`/admin/invoices/edit/${inv._id}`)}>
                        <TableCell className="font-medium text-primary">{inv.number || inv._id.slice(-6).toUpperCase()}</TableCell>
                        <TableCell className="text-muted-foreground">{inv.client?.company || "-"}</TableCell>
                        <TableCell className="text-muted-foreground">{inv.date ? formatDate(inv.date) : "-"}</TableCell>
                        <TableCell className="text-muted-foreground">{inv.duedate ? formatDate(inv.duedate) : "-"}</TableCell>
                        <TableCell className="font-bold">{money(inv.total)}</TableCell>
                        <TableCell><Badge variant="outline" className="font-bold">{titleCase(inv.status)}</Badge></TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </>
            )}
            {section === "estimates" && (
              <>
                <TableHeader><TableRow>{["Estimate #", "Customer", "Date", "Expiry", "Amount", "Status"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
                <TableBody>
                  {estimates.length === 0 ? <TableEmpty colSpan={6}>{emptyText(f, "No estimates for this project.")}</TableEmpty> :
                    estimates.map((e: any) => (
                      <TableRow key={e._id} className="cursor-pointer" onClick={() => navigate(`/admin/estimates/edit/${e._id}`)}>
                        <TableCell className="font-medium text-primary">{e.number || e._id.slice(-6).toUpperCase()}</TableCell>
                        <TableCell className="text-muted-foreground">{e.client?.company || "-"}</TableCell>
                        <TableCell className="text-muted-foreground">{e.date ? formatDate(e.date) : "-"}</TableCell>
                        <TableCell className="text-muted-foreground">{e.expirydate ? formatDate(e.expirydate) : "-"}</TableCell>
                        <TableCell className="font-bold">{money(e.total)}</TableCell>
                        <TableCell><Badge variant="outline" className="font-bold">{titleCase(e.status)}</Badge></TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </>
            )}
            {section === "proposals" && (
              <>
                <TableHeader><TableRow>{["Proposal #", "Subject", "To", "Date", "Open Till", "Amount", "Status"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
                <TableBody>
                  {proposals.length === 0 ? <TableEmpty colSpan={7}>{emptyText(f, "No proposals for this project.")}</TableEmpty> :
                    proposals.map((p: any) => (
                      <TableRow key={p._id} className="cursor-pointer" onClick={() => navigate(`/admin/proposals/edit/${p._id}`)}>
                        <TableCell className="font-medium text-primary">{p.number || `PRO-${p._id.slice(-6).toUpperCase()}`}</TableCell>
                        <TableCell>{p.subject || "-"}</TableCell>
                        <TableCell className="text-muted-foreground">{p.proposal_to || "-"}</TableCell>
                        <TableCell className="text-muted-foreground">{p.date ? formatDate(p.date) : "-"}</TableCell>
                        <TableCell className="text-muted-foreground">{p.open_till ? formatDate(p.open_till) : "-"}</TableCell>
                        <TableCell className="font-bold">{money(p.total)}</TableCell>
                        <TableCell><Badge variant="outline" className="font-bold">{PROPOSAL_STATUS[Number(p.status)] || titleCase(String(p.status))}</Badge></TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </>
            )}
            {section === "expenses" && (
              <>
                <TableHeader><TableRow>{["Name", "Category", "Date", "Amount", "Billable", "Invoiced"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
                <TableBody>
                  {shownExpenses.length === 0 ? <TableEmpty colSpan={6}>{emptyText(f, "No expenses recorded on this project.")}</TableEmpty> :
                    shownExpenses.map((e: any) => (
                      <TableRow key={e._id} className="cursor-pointer" onClick={() => navigate(`/admin/expenses/edit/${e._id}`)}>
                        <TableCell className="font-medium text-primary">{e.expense_name || e.name || e.note || "Expense"}</TableCell>
                        <TableCell className="text-muted-foreground">{e.category?.name || (typeof e.category === "string" ? e.category : "-")}</TableCell>
                        <TableCell className="text-muted-foreground">{e.date ? formatDate(e.date) : "-"}</TableCell>
                        <TableCell className="font-bold">{money(e.amount)}</TableCell>
                        <TableCell className="text-muted-foreground">{e.billable ? "Yes" : "No"}</TableCell>
                        <TableCell className="text-muted-foreground">{e.invoiceid ? "Yes" : "No"}</TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </>
            )}
          </Table>
        </TableContainer>
      )}
    </div>
  );
}

// ── Notes ─────────────────────────────────────────────────────────────────

export function ProjectNotesTab({ projectId, readOnly }: { projectId: string; readOnly?: boolean }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const key = ["project-notes", projectId];
  const [text, setText] = useState("");

  const { data: notes = [], isLoading, error } = useQuery<any[]>({
    queryKey: key,
    queryFn: () => noteService.getAll(projectId, "project").then(listOf),
  });

  const create = useMutation({
    mutationFn: () => noteService.create({ description: text.trim(), rel_id: projectId, rel_type: "project" }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: key }); setText(""); toast({ title: tr("Note added") }); },
    onError: (err: any) => toast({ title: tr("Error"), description: errText(err), variant: "destructive" }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => noteService.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
    onError: (err: any) => toast({ title: tr("Error"), description: errText(err), variant: "destructive" }),
  });

  const f = useTabFilters();
  const shownNotes = notes.filter((n: any) => {
    if (f.get("by") !== "all" && personName(n.addedfrom) !== f.get("by")) return false;
    if (!f.inDate(n.dateadded || n.createdAt)) return false;
    return matchText(f.search, n.description, personName(n.addedfrom));
  });

  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} />;

  return (
    <div className="space-y-4">
      <TabToolbar
        f={f}
        placeholder={tr("Search notes...")}
        dateField="Date added"
        shown={shownNotes.length}
        total={notes.length}
        filters={[{ key: "by", label: "Authors", options: uniqueOpts(notes, (n) => personName(n.addedfrom)) }]}
      />
      {!readOnly && (
        <Card className="rounded-2xl">
          <CardContent className="p-5 space-y-3">
            <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("Write a private note about this project...")} rows={3} />
            <div className="flex justify-end">
              <Button size="sm" disabled={!text.trim() || create.isPending} onClick={() => create.mutate()}>
                {create.isPending ? "Saving..." : "Add Note"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
      {shownNotes.length === 0 ? (
        <Card className="rounded-2xl"><CardContent className="p-10 text-center text-sm text-muted-foreground">{emptyText(f, "No notes yet.")}</CardContent></Card>
      ) : (
        shownNotes.map((n: any) => (
          <Card key={n._id} className="rounded-2xl">
            <CardContent className="p-4 flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-bold text-muted-foreground">
                  {personName(n.addedfrom) || "Unknown"} · {formatDateTime(n.dateadded || n.createdAt)}
                </p>
                <p className="text-sm whitespace-pre-wrap break-words"><Linkify text={n.description} /></p>
              </div>
              {!readOnly && (
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive shrink-0" onClick={() => { if (window.confirm("Delete this note?")) remove.mutate(n._id); }}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

// ── Activity ──────────────────────────────────────────────────────────────

export function ProjectActivityTab({ projectId }: { projectId: string }) {
  const { data: logs = [], isLoading, error } = useQuery<any[]>({
    queryKey: ["project-activity", projectId],
    queryFn: () => apiClient.get(`/activity-logs?rel_id=${projectId}&rel_type=project`).then(listOf),
  });
  const f = useTabFilters();
  const who = (l: any) => personName(l.staffid) || "System";
  const shownLogs = logs.filter((l: any) => {
    if (f.get("by") !== "all" && who(l) !== f.get("by")) return false;
    if (!f.inDate(l.date || l.createdAt)) return false;
    return matchText(f.search, l.description, who(l));
  });
  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const toolbar = (
    <TabToolbar
      f={f}
      placeholder={tr("Search activity...")}
        dateField="Date"
      shown={shownLogs.length}
      total={logs.length}
      filters={[
        { key: "by", label: "People", options: uniqueOpts(logs, who) },
      ]}
    />
  );
  if (shownLogs.length === 0) {
    return (
      <div className="space-y-4">
        {toolbar}
        <Card className="rounded-2xl"><CardContent className="p-10 text-center text-sm text-muted-foreground">{emptyText(f, "No activity yet.")}</CardContent></Card>
      </div>
    );
  }
  return (
    <div className="space-y-4">
    {toolbar}
    <Card className="rounded-2xl">
      <CardContent className="p-5">
        <ol className="relative border-l border-border ml-2 space-y-4">
          {shownLogs.map((l: any) => (
            <li key={l._id} className="ml-4">
              <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-background bg-primary" />
              <p className="text-sm font-medium">{l.description}</p>
              <p className="text-xs text-muted-foreground">
                {personName(l.staffid) || "System"} · {formatDateTime(l.date || l.createdAt)}
              </p>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
    </div>
  );
}
