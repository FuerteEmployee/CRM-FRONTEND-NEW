// Reports > Work Overview: clicking a box (Customers, Projects, Staff, Pending
// tasks, Overdue, Due today, Done in period, Work time) opens this popup with
// the list behind the number — which tasks, whose they are, which project /
// customer, who is working on what right now. Data: GET /reports/work-detail.
import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Building2, CheckSquare, Clock, Coffee, FolderKanban, Search, Target, Timer, User } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { utilityService } from "@/api/services/utility.service";
import type { ExportKind } from "@/lib/reportExport";
import { ExportMenu, runExport, LoadError, Loading, useCompanyName, fmtDate, hm, clockTime, periodLabel, OwnRecordsNote } from "@/pages/ReportPages";
import { tr } from "@/lib/i18nText";

export type WorkDetailKind = "pending" | "overdue" | "dueToday" | "done" | "projects" | "customers" | "staff" | "work";

const TITLES: Record<WorkDetailKind, { title: string; desc: string }> = {
  pending: { title: "Pending tasks", desc: "Every open task, whose it is and which project / customer it is for" },
  overdue: { title: "Overdue tasks", desc: "Open tasks past their due date — who has them and how many days late" },
  dueToday: { title: "Tasks due today", desc: "Open tasks due today and who has them" },
  done: { title: "Tasks done in the period", desc: "Tasks completed in the chosen period and who completed them" },
  projects: { title: "Projects — who is working on what", desc: "Each project's progress and the staff on it, with their open / done tasks" },
  customers: { title: "Customers — work done vs pending", desc: "Each customer's tasks done and pending, and the staff working for them" },
  staff: { title: "Staff — what everyone is doing", desc: "Working now / on a break, the task timer running, and each person's open work" },
  work: { title: "Work time — who worked when", desc: "Start Work … Stop Work per staff member in the chosen period (breaks taken out)" },
};
const TASK_KINDS: WorkDetailKind[] = ["pending", "overdue", "dueToday", "done"];
const STATUS_TONE: Record<string, string> = {
  "Not Started": "bg-slate-100 text-slate-700 border-slate-200",
  "In Progress": "bg-blue-50 text-blue-700 border-blue-200",
  Testing: "bg-violet-50 text-violet-700 border-violet-200",
  "Awaiting Feedback": "bg-amber-50 text-amber-700 border-amber-200",
  Complete: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "On Hold": "bg-amber-50 text-amber-700 border-amber-200",
  Finished: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Cancelled: "bg-red-50 text-red-700 border-red-200",
};
const useBase = () => (useLocation().pathname.startsWith("/staff") ? "/staff" : "/admin");
const Bar = ({ value }: { value: number }) => (
  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
    <div className={`h-1.5 rounded-full ${value >= 75 ? "bg-emerald-500" : value >= 40 ? "bg-blue-500" : value > 0 ? "bg-amber-500" : "bg-slate-300"}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
  </div>
);
const nowLabel = (n: string) => (n === "running" ? "Working now" : n === "paused" ? "On a break" : "Not working now");
const nowDot = (n: string) => (n === "running" ? "bg-emerald-500" : n === "paused" ? "bg-amber-500" : "bg-slate-300");
const secHm = (s: number) => hm((s || 0) / 3600);

export function WorkDetailDialog({ kind, period, from = "", to = "", onClose }: { kind: WorkDetailKind | null; period: string; from?: string; to?: string; onClose: () => void }) {
  const base = useBase();
  const companyName = useCompanyName();
  const [search, setSearch] = useState("");
  const isTasks = !!kind && TASK_KINDS.includes(kind);
  const [groupBy, setGroupBy] = useState<"staff" | "project" | "customer" | "none">("staff");
  const q = useQuery({
    queryKey: ["work-detail", kind, period, from, to],
    queryFn: () => utilityService.getWorkDetail(kind, period, from, to),
    enabled: !!kind,
  });
  const data: any = q.data || {};
  const term = search.trim().toLowerCase();

  const rows: any[] = useMemo(() => {
    const list: any[] = Array.isArray(data.rows) ? data.rows : [];
    if (!term) return list;
    return list.filter((r) => JSON.stringify([r.name, r.description, r.project?.name, r.customer?.name, r.lead?.name, r.assignees?.map((a: any) => a.name), r.staff?.map((s: any) => s.name), r.projects, r.currentTask?.name, r.email]).toLowerCase().includes(term));
  }, [data.rows, term]);

  // Task lists grouped by staff / project / customer
  const groups = useMemo(() => {
    if (!isTasks) return [];
    if (groupBy === "none") return [{ key: "all", label: "", rows }];
    const m = new Map<string, { key: string; label: string; rows: any[] }>();
    const add = (key: string, label: string, r: any) => {
      const g = m.get(key) || { key, label, rows: [] };
      g.rows.push(r);
      m.set(key, g);
    };
    rows.forEach((r) => {
      if (groupBy === "staff") (r.assignees?.length ? r.assignees : [{ _id: "none", name: "Not assigned" }]).forEach((a: any) => add(a._id, a.name, r));
      else if (groupBy === "project") add(r.project?._id || "none", r.project?.name || (r.lead ? "Lead tasks" : "No project"), r);
      else add(r.customer?._id || "none", r.customer?.name || "No customer", r);
    });
    return [...m.values()].sort((a, b) => (a.key === "none" ? 1 : b.key === "none" ? -1 : b.rows.length - a.rows.length || a.label.localeCompare(b.label)));
  }, [rows, groupBy, isTasks]);

  if (!kind) return null;
  const meta = TITLES[kind];

  const onExport = (k: ExportKind) => {
    const subtitle = [`Period: ${periodLabel(period, from, to)}`, term ? `Search: ${search.trim()}` : ""].filter(Boolean).join(" · ");
    let headers: string[] = [];
    let body: any[][] = [];
    if (isTasks) {
      headers = ["Task", "Assigned to", "Project", "Customer", "Status", "Priority", "Due", kind === "done" ? "Completed" : "Days late", "Hours", "Description"];
      body = rows.map((r) => [r.name, r.assignees.map((a: any) => a.name).join(", ") || "-", r.project?.name || (r.lead ? `Lead: ${r.lead.name}` : "-"), r.customer?.name || "-", r.statusLabel, r.priority, fmtDate(r.duedate), kind === "done" ? fmtDate(r.datefinished) : r.overdueDays || "", hm(r.hours), r.description]);
    } else if (kind === "projects") {
      headers = ["Project", "Customer", "Status", "Deadline", "Progress", "Done / Total", "Open", "Overdue", "Hours", "Staff (open / done)"];
      body = rows.map((r) => [r.name, r.customer?.name || "-", r.statusLabel, fmtDate(r.deadline), `${r.progress}%`, `${r.done} / ${r.total}`, r.open, r.overdue, hm(r.hours), r.staff.map((s: any) => `${s.name} (${s.open}/${s.done})`).join(", ")]);
    } else if (kind === "customers") {
      headers = ["Customer", "Projects", "Progress", "Done / Total", "Pending", "Overdue", "Next due", "Staff (open / done)"];
      body = rows.map((r) => [r.name, r.projects.join(", ") || "-", `${r.progress}%`, `${r.done} / ${r.total}`, r.open, r.overdue, fmtDate(r.nextDue), r.staff.map((s: any) => `${s.name} (${s.open}/${s.done})`).join(", ")]);
    } else if (kind === "staff") {
      headers = ["Staff", "Now", "Task timer", "Open", "Overdue", "Due today", "Done in period", "Work time"];
      body = rows.map((r) => [r.name, nowLabel(r.now), r.currentTask?.name || "-", r.open, r.overdue, r.dueToday, r.doneInPeriod, secHm(r.workedSeconds)]);
    } else {
      headers = ["Staff", "Now", "Started", "Stopped", "Work time", "Break", "Sessions"];
      body = rows.map((r) => [r.name, nowLabel(r.now), r.firstStart ? `${fmtDate(r.firstStart)} ${clockTime(r.firstStart)}` : "Not started", r.now !== "off" ? "still working" : r.lastEnd ? `${fmtDate(r.lastEnd)} ${clockTime(r.lastEnd)}` : "-", secHm(r.workedSeconds), secHm(r.breakSeconds), r.sessions.length]);
    }
    runExport(k, { title: meta.title, subtitle, companyName, sections: [{ title: meta.title, headers, rows: body }], fileName: `work_detail_${kind}` });
  };

  const taskRow = (r: any) => (
    <div key={r._id} className="px-4 py-3 space-y-1.5">
      <div className="flex flex-wrap items-start gap-2">
        <Link to={`${base}/tasks?taskId=${r._id}`} className="font-semibold text-sm hover:underline">{r.name}</Link>
        <Badge variant="outline" className={`rounded-full text-[10px] ${STATUS_TONE[r.statusLabel] || ""}`}>{r.statusLabel}</Badge>
        {r.priority === "High" || r.priority === "Urgent" ? <Badge variant="outline" className="rounded-full text-[10px] bg-red-50 text-red-700 border-red-200">{r.priority}</Badge> : null}
        {r.overdueDays > 0 && <Badge variant="outline" className="rounded-full text-[10px] bg-red-50 text-red-700 border-red-200">{r.overdueDays} day{r.overdueDays > 1 ? "s" : ""} late</Badge>}
        <span className="ml-auto text-[11px] text-muted-foreground whitespace-nowrap">
          {kind === "done" ? <>{tr("Done")} {fmtDate(r.datefinished)} {clockTime(r.datefinished)}</> : r.duedate ? <>{tr("Due")} {fmtDate(r.duedate)}</> : "No due date"}
        </span>
      </div>
      {r.description && <p className="text-xs text-muted-foreground line-clamp-2">{r.description}</p>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        {r.project && <Link to={`${base}/projects/view/${r.project._id}`} className="inline-flex items-center gap-1 hover:underline"><FolderKanban className="h-3 w-3" />{r.project.name}</Link>}
        {r.customer && <Link to={`${base}/customers/${r.customer._id}`} className="inline-flex items-center gap-1 hover:underline"><Building2 className="h-3 w-3" />{r.customer.name}</Link>}
        {r.lead && <span className="inline-flex items-center gap-1"><Target className="h-3 w-3" />{tr("Lead:")} {r.lead.name}</span>}
        <span className="inline-flex items-center gap-1"><User className="h-3 w-3" />{r.assignees.map((a: any) => a.name).join(", ") || "Not assigned"}</span>
        {r.checklist.total > 0 && <span className="inline-flex items-center gap-1"><CheckSquare className="h-3 w-3" />{r.checklist.done}/{r.checklist.total}</span>}
        {r.hours > 0 && <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{hm(r.hours)}</span>}
      </div>
    </div>
  );

  const staffChips = (list: any[]) => (
    <div className="flex flex-wrap gap-1.5">
      {list.length === 0 ? <span className="text-[11px] text-muted-foreground">{tr("No one assigned yet")}</span> : list.map((s: any) => (
        <span key={s._id} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${s.open ? "bg-blue-50 border-blue-200 text-blue-800" : "bg-muted/40"}`}>
          <User className="h-3 w-3" />{s.name}<span className="text-muted-foreground"> · {s.open} {tr("open ·")} {s.done} done</span>
        </span>
      ))}
    </div>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-5xl w-[95vw] max-h-[88vh] p-0 gap-0 flex flex-col overflow-hidden">
        <DialogHeader className="px-5 pt-5 pb-3 border-b space-y-1">
          <DialogTitle className="text-lg">{meta.title} {!q.isLoading && <span className="text-muted-foreground font-medium">({rows.length}{term && data.rows ? ` of ${data.rows.length}` : ""})</span>}</DialogTitle>
          <DialogDescription>{meta.desc} · {periodLabel(period, from, to)}</DialogDescription>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none z-10" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr("Search task, staff, project, customer…")} aria-label={tr("Search")} className="h-9 pl-9 text-xs rounded-lg" />
            </div>
            {isTasks && (
              <Select value={groupBy} onValueChange={(v) => setGroupBy(v as any)}>
                <SelectTrigger className="w-[170px] h-9 rounded-lg text-xs font-bold" aria-label={tr("Group by")}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="staff" className="text-xs">{tr("Group by staff")}</SelectItem>
                  <SelectItem value="project" className="text-xs">{tr("Group by project")}</SelectItem>
                  <SelectItem value="customer" className="text-xs">{tr("Group by customer")}</SelectItem>
                  <SelectItem value="none" className="text-xs">{tr("No grouping")}</SelectItem>
                </SelectContent>
              </Select>
            )}
            <ExportMenu onExport={onExport} disabled={q.isLoading || !rows.length} />
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <LoadError error={q.error} what="this list" />
          {data.access && !data.access.allStaff && <OwnRecordsNote what="this list (only your own work; to see all staff, your role needs Reports > View All Staff Work)" />}
          {q.isLoading ? <Loading /> : rows.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">{term ? "Nothing matches the search." : "Nothing here for the chosen period."}</p>
          ) : isTasks ? (
            groups.map((g) => (
              <div key={g.key} className="rounded-xl border overflow-hidden">
                {g.label && (
                  <div className="px-4 py-2 bg-muted/40 border-b flex items-center gap-2 text-xs font-bold">
                    {groupBy === "staff" ? <User className="h-3.5 w-3.5" /> : groupBy === "project" ? <FolderKanban className="h-3.5 w-3.5" /> : <Building2 className="h-3.5 w-3.5" />}
                    {g.label}<span className="text-muted-foreground font-medium"> · {g.rows.length} task{g.rows.length > 1 ? "s" : ""}</span>
                  </div>
                )}
                <div className="divide-y">{g.rows.map(taskRow)}</div>
              </div>
            ))
          ) : kind === "projects" ? (
            rows.map((r) => (
              <div key={r._id} className="rounded-xl border p-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`${base}/projects/view/${r._id}`} className="font-semibold text-sm hover:underline">{r.name}</Link>
                  <Badge variant="outline" className={`rounded-full text-[10px] ${STATUS_TONE[r.statusLabel] || ""}`}>{r.statusLabel}</Badge>
                  {r.customer && <Link to={`${base}/customers/${r.customer._id}`} className="text-xs text-muted-foreground hover:underline">{r.customer.name}</Link>}
                  <span className={`ml-auto text-[11px] ${r.late ? "text-red-600 font-bold" : "text-muted-foreground"}`}>{r.deadline ? `Deadline ${fmtDate(r.deadline)}${r.late ? " (passed)" : ""}` : "No deadline"}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex-1"><Bar value={r.progress} /></div>
                  <span className="text-[11px] whitespace-nowrap"><b>{r.done}/{r.total}</b> {tr("done ·")} {r.progress}% · <span className={r.overdue ? "text-red-600 font-bold" : ""}>{r.overdue} overdue</span> · {hm(r.hours)}</span>
                </div>
                <div><p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-1">{tr("Working on it")}</p>{staffChips(r.staff)}</div>
              </div>
            ))
          ) : kind === "customers" ? (
            rows.map((r) => (
              <div key={r._id} className="rounded-xl border p-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`${base}/customers/${r._id}`} className="font-semibold text-sm hover:underline">{r.name}</Link>
                  <span className="text-xs text-muted-foreground truncate">{r.projects.join(", ")}</span>
                  <span className="ml-auto text-[11px] text-muted-foreground">{r.nextDue ? `Next due ${fmtDate(r.nextDue)}` : ""}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex-1"><Bar value={r.progress} /></div>
                  <span className="text-[11px] whitespace-nowrap"><b>{r.done}/{r.total}</b> {tr("done ·")} <b>{r.open}</b> {tr("pending ·")} <span className={r.overdue ? "text-red-600 font-bold" : ""}>{r.overdue} overdue</span></span>
                </div>
                {staffChips(r.staff)}
              </div>
            ))
          ) : kind === "staff" ? (
            <div className="rounded-xl border divide-y">
              {rows.map((r) => (
                <div key={r._id} className="px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <span className="inline-flex items-center gap-2 min-w-[180px]">
                    <span className={`h-2.5 w-2.5 rounded-full ${nowDot(r.now)}`} title={nowLabel(r.now)} />
                    <span className="font-semibold text-sm">{r.name}</span>
                  </span>
                  <span className="text-xs text-muted-foreground min-w-[220px]">
                    {r.currentTask ? <span className="inline-flex items-center gap-1 text-emerald-700"><Timer className="h-3.5 w-3.5" />{r.currentTask.name} {tr("· since")} {clockTime(r.currentTask.since)}</span>
                      : r.now === "paused" ? <span className="inline-flex items-center gap-1 text-amber-700"><Coffee className="h-3.5 w-3.5" />{tr("On a break")}</span>
                      : nowLabel(r.now)}
                  </span>
                  <span className="text-xs"><b>{r.open}</b> {tr("open ·")} <span className={r.overdue ? "text-red-600 font-bold" : ""}>{r.overdue} overdue</span> · {r.dueToday} {tr("due today ·")} <b>{r.doneInPeriod}</b> {tr("done · work")} {secHm(r.workedSeconds)}</span>
                  <Link to={`${base}/reports/staff-work?staff=${r._id}`} className="ml-auto text-xs text-primary hover:underline" onClick={onClose}>{tr("Day report →")}</Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border divide-y">
              {rows.map((r) => (
                <div key={r._id} className="px-4 py-3 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="inline-flex items-center gap-2 min-w-[180px]">
                      <span className={`h-2.5 w-2.5 rounded-full ${r.sessions.length ? nowDot(r.now) : "bg-red-400"}`} />
                      <span className="font-semibold text-sm">{r.name}</span>
                    </span>
                    {r.sessions.length ? (
                      <span className="text-xs">
                        {fmtDate(r.firstStart)} {clockTime(r.firstStart)} – {r.now !== "off" ? <b className="text-emerald-700">now</b> : r.lastEnd ? `${clockTime(r.lastEnd)}` : "-"}
                        <span className="text-muted-foreground"> {tr("· worked")} </span><b>{secHm(r.workedSeconds)}</b>
                        {r.breakSeconds > 0 && <span className="text-muted-foreground"> {tr("· break")} {secHm(r.breakSeconds)}</span>}
                      </span>
                    ) : <span className="text-xs font-bold text-red-600">{tr("Work not started")}</span>}
                  </div>
                  {r.sessions.length > 1 && (
                    <p className="text-[11px] text-muted-foreground pl-[18px]">
                      {r.sessions.map((s: any, i: number) => `${clockTime(s.start)}–${s.end ? clockTime(s.end) : "now"}${s.endedBy === "auto" ? " (auto-stopped)" : ""}`).join("  ·  ")}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
