// Side panel opened from the Dashboard "Team Activity" card: one staff
// member's activity timeline, tasks, time, leads, chat counts and browser use
// for a chosen period. Data: GET /work/team-activity/:staffId and, when the
// Leads / Chat / Browser tab is opened, /:staffId/more (same permission as the card).
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  PlayCircle, PauseCircle, LogIn, LogOut, CheckCircle2, Timer, Coffee, FileText, BarChart3,
  UserPlus, PhoneCall, MessageSquare, Globe, X,
} from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { utilityService } from "@/api/services/utility.service";
import { StaffWorkReportDialog } from "@/components/reports/StaffWorkReportDialog";
import { usePermissionContext } from "@/context/PermissionContext";
import { formatDuration } from "@/lib/duration";
import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";
import { STATUS, type TeamMember } from "./TeamActivityCard";

type Period = "today" | "yesterday" | "7d" | "9d" | "15d" | "30d" | "3m" | "6m" | "12m" | "custom";

interface TimelineItem { at: string; type: string; text: string; task?: string; seconds?: number; end?: string | null }
interface TaskRow { id: string; name: string; statusLabel: string; duedate: string | null; datefinished: string | null; overdue: boolean; project: string | null }
interface MemberActivity {
  range: { start: string; end: string };
  summary: { workedSeconds: number; breakSeconds: number; taskSeconds: number; firstStart: string | null; tasksDone: number; openTasks: number; overdueTasks: number };
  timeline: TimelineItem[];
  tasks: { done: TaskRow[]; open: TaskRow[] };
  time: {
    sessions: { start: string; end: string | null; status: string; endedBy: string | null; workedSeconds: number; breakSeconds: number }[];
    tasks: { taskId: string; task: string; project: string | null; seconds: number; entries: number }[];
  };
}

interface LeadRow { id: string; name: string; company: string; status: string; color: string | null; dateadded: string | null; lastcontact: string | null }
interface MemberMore {
  leads: { assignedTotal: number; created: LeadRow[]; contacted: LeadRow[]; actions: { at: string; text: string }[] };
  chat: { sent: number; received: number; conversations: number };
  browser: { totalSeconds: number; domains: { domain: string; seconds: number; visits: number; last: string | null }[] };
}
const MORE_TABS = new Set(["leads", "chat", "browser"]);

const PERIODS: { key: Period; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "7d", label: "7 days" },
  { key: "9d", label: "9 days" },
  { key: "15d", label: "15 days" },
  { key: "30d", label: "30 days" },
  { key: "3m", label: "3 months" },
  { key: "6m", label: "6 months" },
  { key: "12m", label: "12 months" },
  { key: "custom", label: "Custom range" },
];
/** "N days" / "N months" back from today (today included). */
const BACK: Partial<Record<Period, { days?: number; months?: number }>> = {
  "7d": { days: 7 }, "9d": { days: 9 }, "15d": { days: 15 }, "30d": { days: 30 },
  "3m": { months: 3 }, "6m": { months: 6 }, "12m": { months: 12 },
};

const ICON: Record<string, { icon: typeof Timer; color: string }> = {
  check_in: { icon: LogIn, color: "text-emerald-600" },
  stop: { icon: LogOut, color: "text-slate-500" },
  break: { icon: Coffee, color: "text-sky-600" },
  resume: { icon: PlayCircle, color: "text-sky-600" },
  timer: { icon: Timer, color: "text-violet-600" },
  timer_running: { icon: PlayCircle, color: "text-emerald-600" },
  task_done: { icon: CheckCircle2, color: "text-emerald-600" },
  log: { icon: FileText, color: "text-blue-600" },
};

const clock = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "-";
const dayLabel = (iso: string) => new Date(iso).toLocaleDateString([], { day: "2-digit", month: "short" });
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const Stat = ({ label, value, tone }: { label: string; value: string | number; tone?: string }) => (
  <div className="rounded-lg border border-border/70 px-2.5 py-2">
    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
    <p className={cn("text-sm font-semibold", tone)}>{value}</p>
  </div>
);

const Empty = ({ text }: { text: string }) => <p className="py-8 text-center text-sm text-muted-foreground">{text}</p>;

export function TeamMemberPanel({ member, base, onClose }: { member: TeamMember; base: string; onClose: () => void }) {
  const { canView } = usePermissionContext();
  const [period, setPeriod] = useState<Period>("today");
  const [from, setFrom] = useState(ymd(new Date()));
  const [to, setTo] = useState(ymd(new Date()));
  const [reportOpen, setReportOpen] = useState(false);
  const [tab, setTab] = useState("activity");

  // Today / Yesterday go to the server as they are; every other choice is a date range.
  const params = (() => {
    if (period === "today" || period === "yesterday") return { period };
    if (period === "custom") return { period: "custom", fromDate: from, toDate: to };
    const back = BACK[period]!;
    const start = new Date();
    if (back.days) start.setDate(start.getDate() - (back.days - 1));
    if (back.months) { start.setMonth(start.getMonth() - back.months); start.setDate(start.getDate() + 1); }
    return { period: "custom", fromDate: ymd(start), toDate: ymd(new Date()) };
  })();
  const { data, isLoading, isError } = useQuery<MemberActivity>({
    queryKey: ["team-member-activity", member.staffId, params],
    queryFn: async () => (await utilityService.teamMemberActivity(member.staffId, params)) as MemberActivity,
    refetchInterval: period === "today" ? 30_000 : false,
  });
  // Leads / Chat / Browser load only once one of those tabs is opened.
  const more = useQuery<MemberMore>({
    queryKey: ["team-member-more", member.staffId, params],
    queryFn: async () => (await utilityService.teamMemberMore(member.staffId, params)) as MemberMore,
    enabled: MORE_TABS.has(tab),
    refetchInterval: period === "today" && MORE_TABS.has(tab) ? 30_000 : false,
  });
  const m = more.data;
  const maxDomain = Math.max(1, ...(m?.browser.domains || []).map((d) => d.seconds));

  // Show the date next to times when the period covers more than one day.
  const multiDay = !!data && new Date(data.range.end).getTime() - new Date(data.range.start).getTime() > 864e5;
  const when = (iso: string) => (multiDay ? `${dayLabel(iso)} ${clock(iso)}` : clock(iso));
  const s = data?.summary;
  const st = STATUS[member.status];
  const maxTask = Math.max(1, ...(data?.time.tasks || []).map((x) => x.seconds));
  // Tasks with time logged in the period that were not completed in it.
  const doneIds = new Set((data?.tasks.done || []).map((x) => x.id));
  const workedOn = (data?.time.tasks || []).filter((x) => x.taskId && !doneIds.has(x.taskId));

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl" data-testid="team-member-panel">
        <SheetHeader className="space-y-1 text-left">
          <SheetTitle className="flex items-center gap-2">
            <span className={cn("h-2.5 w-2.5 rounded-full", st.dot)} />
            {member.name}
          </SheetTitle>
          <SheetDescription className="text-xs">
            <span className={st.text}>{tr(st.label)}</span>
            {member.checkIn && <> · {tr("Check-in")} {clock(member.checkIn)}</>}
            {member.departments.length > 0 && <> · {member.departments.join(", ")}</>}
          </SheetDescription>
        </SheetHeader>

        {/* Period */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5" data-testid="member-period">
          {PERIODS.map((p) => (
            <Button
              key={p.key}
              size="sm"
              variant={period === p.key ? "default" : "outline"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setPeriod(p.key)}
            >
              {tr(p.label)}
            </Button>
          ))}
          {period !== "today" && (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 gap-1 px-2 text-xs text-muted-foreground"
              onClick={() => { setPeriod("today"); setFrom(ymd(new Date())); setTo(ymd(new Date())); }}
            >
              <X className="h-3.5 w-3.5" /> {tr("Clear")}
            </Button>
          )}
          {period === "custom" && (
            <div className="flex items-center gap-1">
              <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-7 w-36 text-xs" aria-label={tr("From")} />
              <span className="text-xs text-muted-foreground">–</span>
              <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="h-7 w-36 text-xs" aria-label={tr("To")} />
            </div>
          )}
        </div>

        {isLoading ? (
          <Empty text={tr("Loading...")} />
        ) : isError || !data ? (
          <p className="py-8 text-center text-sm text-destructive">{tr("Could not load activity.")}</p>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <Stat label={tr("Worked")} value={formatDuration(s!.workedSeconds)} />
              <Stat label={tr("Break")} value={formatDuration(s!.breakSeconds)} />
              <Stat label={tr("Task time")} value={formatDuration(s!.taskSeconds)} />
              <Stat label={tr("Done")} value={s!.tasksDone} tone="text-emerald-600" />
              <Stat label={tr("Open")} value={s!.openTasks} tone="text-blue-600" />
              <Stat label={tr("Overdue")} value={s!.overdueTasks} tone={s!.overdueTasks ? "text-destructive" : undefined} />
            </div>

            <Tabs value={tab} onValueChange={setTab} className="mt-4">
              <TabsList className="grid h-auto w-full grid-cols-3 sm:grid-cols-6">
                <TabsTrigger value="activity" className="text-xs">{tr("Activity")}</TabsTrigger>
                <TabsTrigger value="tasks" className="text-xs">{tr("Tasks")}</TabsTrigger>
                <TabsTrigger value="time" className="text-xs">{tr("Time")}</TabsTrigger>
                <TabsTrigger value="leads" className="text-xs">{tr("Leads")}</TabsTrigger>
                <TabsTrigger value="chat" className="text-xs">{tr("Chat")}</TabsTrigger>
                <TabsTrigger value="browser" className="text-xs">{tr("Browser")}</TabsTrigger>
              </TabsList>

              {/* Activity timeline, newest first */}
              <TabsContent value="activity">
                {data.timeline.length === 0 ? (
                  <Empty text={tr("No activity in this period.")} />
                ) : (
                  <ol className="relative mt-2 space-y-3 border-l border-border pl-4">
                    {data.timeline.map((x, i) => {
                      const ic = ICON[x.type] || ICON.log;
                      const Icon = ic.icon;
                      return (
                        <li key={i} className="relative" data-testid="timeline-item">
                          <span className="absolute -left-[25px] top-0.5 rounded-full bg-background p-0.5">
                            <Icon className={cn("h-3.5 w-3.5", ic.color)} />
                          </span>
                          <p className="text-[11px] text-muted-foreground">{when(x.at)}</p>
                          <p className="text-sm">
                            {tr(x.text)}
                            {x.task && <> – <span className="font-medium">{x.task}</span></>}
                            {x.type === "timer" && x.seconds != null && (
                              <span className="text-muted-foreground"> ({formatDuration(x.seconds)})</span>
                            )}
                          </p>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </TabsContent>

              {/* Tasks: only what this person did in the chosen period */}
              <TabsContent value="tasks" className="space-y-4">
                <section>
                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> {tr("Completed")} ({data.tasks.done.length})
                  </h4>
                  {data.tasks.done.length === 0 ? (
                    <Empty text={tr("No tasks completed in this period.")} />
                  ) : (
                    <ul className="space-y-1.5">
                      {data.tasks.done.map((x) => (
                        <li key={x.id} className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200/70 bg-emerald-50/40 px-3 py-2 dark:border-emerald-500/20 dark:bg-emerald-500/5">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{x.name}</p>
                            {x.project && <p className="text-[11px] text-muted-foreground">{x.project}</p>}
                          </div>
                          {x.datefinished && <span className="shrink-0 text-[11px] text-muted-foreground">{when(x.datefinished)}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                {workedOn.length > 0 && (
                  <section>
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
                      <Timer className="h-3.5 w-3.5 text-violet-600" /> {tr("Worked on (not finished)")} ({workedOn.length})
                    </h4>
                    <ul className="space-y-1.5">
                      {workedOn.map((x) => (
                        <li key={x.taskId} className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm">{x.task}</p>
                            {x.project && <p className="text-[11px] text-muted-foreground">{x.project}</p>}
                          </div>
                          <span className="shrink-0 text-[11px] font-medium">{formatDuration(x.seconds)}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </TabsContent>

              {/* Time: work-day sessions + time per task */}
              <TabsContent value="time" className="space-y-4">
                <section>
                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
                    <PauseCircle className="h-3.5 w-3.5" /> {tr("Work-day timer")}
                  </h4>
                  {data.time.sessions.length === 0 ? (
                    <Empty text={tr("Work timer not started in this period.")} />
                  ) : (
                    <ul className="space-y-1.5">
                      {data.time.sessions.map((x, i) => (
                        <li key={i} className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-sm">
                          <span>
                            {when(x.start)} – {x.end ? clock(x.end) : <Badge variant="secondary" className="text-[10px]">{tr("running")}</Badge>}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {formatDuration(x.workedSeconds)}
                            {x.breakSeconds > 0 && <> · {tr("break")} {formatDuration(x.breakSeconds)}</>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                <section>
                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
                    <BarChart3 className="h-3.5 w-3.5" /> {tr("Time per task")}
                  </h4>
                  {data.time.tasks.length === 0 ? (
                    <Empty text={tr("No task time in this period.")} />
                  ) : (
                    <ul className="space-y-2">
                      {data.time.tasks.map((x) => (
                        <li key={x.taskId} data-testid="task-time">
                          <div className="flex items-center justify-between gap-2 text-sm">
                            <span className="truncate">{x.task}{x.project && <span className="text-muted-foreground"> · {x.project}</span>}</span>
                            <span className="shrink-0 font-medium">{formatDuration(x.seconds)}</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div className="h-1.5 rounded-full bg-violet-500" style={{ width: `${Math.round((x.seconds / maxTask) * 100)}%` }} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </TabsContent>
              {/* Leads / Chat / Browser (loaded on demand) */}
              {MORE_TABS.has(tab) && (more.isLoading ? (
                <Empty text={tr("Loading...")} />
              ) : more.isError || !m ? (
                <p className="py-8 text-center text-sm text-destructive">{tr("Could not load this tab.")}</p>
              ) : null)}

              <TabsContent value="leads" className="space-y-4">
                {m && (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      <Stat label={tr("Assigned (all)")} value={m.leads.assignedTotal} />
                      <Stat label={tr("New leads")} value={m.leads.created.length} tone="text-emerald-600" />
                      <Stat label={tr("Contacted")} value={m.leads.contacted.length} tone="text-blue-600" />
                    </div>
                    {[
                      { key: "created", title: "New leads added", icon: UserPlus, rows: m.leads.created, at: (l: LeadRow) => l.dateadded },
                      { key: "contacted", title: "Leads contacted", icon: PhoneCall, rows: m.leads.contacted, at: (l: LeadRow) => l.lastcontact },
                    ].map((g) => (
                      <section key={g.key}>
                        <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
                          <g.icon className="h-3.5 w-3.5" /> {tr(g.title)} ({g.rows.length})
                        </h4>
                        {g.rows.length === 0 ? (
                          <Empty text={tr("None in this period.")} />
                        ) : (
                          <ul className="space-y-1.5">
                            {g.rows.map((l) => (
                              <li key={l.id} className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2" data-testid="lead-row">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium">{l.name}</p>
                                  {l.company && l.company !== l.name && <p className="truncate text-[11px] text-muted-foreground">{l.company}</p>}
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  {l.status && (
                                    <Badge variant="outline" className="text-[10px]" style={l.color ? { borderColor: l.color, color: l.color } : undefined}>
                                      {l.status}
                                    </Badge>
                                  )}
                                  {g.at(l) && <span className="text-[11px] text-muted-foreground">{when(g.at(l)!)}</span>}
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    ))}
                    {m.leads.actions.length > 0 && (
                      <section>
                        <h4 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">{tr("Lead actions")} ({m.leads.actions.length})</h4>
                        <ul className="space-y-1 text-sm">
                          {m.leads.actions.map((a, i) => (
                            <li key={i} className="flex gap-2">
                              <span className="w-14 shrink-0 text-[11px] text-muted-foreground">{when(a.at)}</span>
                              <span>{a.text}</span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}
                  </>
                )}
              </TabsContent>

              <TabsContent value="chat">
                {m && (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      <Stat label={tr("Messages sent")} value={m.chat.sent} tone="text-blue-600" />
                      <Stat label={tr("Received")} value={m.chat.received} />
                      <Stat label={tr("Chats")} value={m.chat.conversations} />
                    </div>
                    <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MessageSquare className="h-3.5 w-3.5" /> {tr("Only counts are shown. Message text stays private.")}
                    </p>
                  </>
                )}
              </TabsContent>

              <TabsContent value="browser">
                {m && (m.browser.domains.length === 0 ? (
                  <Empty text={tr("No browser data in this period (the CRM browser extension may not be installed).")} />
                ) : (
                  <>
                    <p className="mb-3 flex items-center gap-1.5 text-sm">
                      <Globe className="h-4 w-4 text-primary" /> {tr("Active browser time")}: <span className="font-semibold">{formatDuration(m.browser.totalSeconds)}</span>
                    </p>
                    <ul className="space-y-2">
                      {m.browser.domains.map((d) => (
                        <li key={d.domain} data-testid="domain-row">
                          <div className="flex items-center justify-between gap-2 text-sm">
                            <span className="truncate">{d.domain}</span>
                            <span className="shrink-0 text-xs text-muted-foreground">
                              <span className="font-medium text-foreground">{formatDuration(d.seconds)}</span> · {d.visits} {tr("visits")}
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div className="h-1.5 rounded-full bg-primary" style={{ width: `${Math.round((d.seconds / maxDomain) * 100)}%` }} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                ))}
              </TabsContent>
            </Tabs>
          </>
        )}

        {canView("Reports") && (
          <div className="mt-6 flex justify-center">
            <Button variant="outline" size="sm" onClick={() => setReportOpen(true)}>{tr("Open full Staff Report")} →</Button>
          </div>
        )}
        {reportOpen && (
          <StaffWorkReportDialog
            open
            onOpenChange={(o) => !o && setReportOpen(false)}
            staffId={member.staffId}
            staffName={member.name}
            period={period === "custom" ? "custom" : period}
            from={period === "custom" ? from : ""}
            to={period === "custom" ? to : ""}
            base={base}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
