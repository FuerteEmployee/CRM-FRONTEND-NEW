// Dashboard "Team Activity" card: every staff member's live status for today
// (working / idle / on break / offline / not checked in), hours, current task
// and task counts. Refreshes every 30 seconds. Shown to admins and roles with
// Setup > Roles > "Dashboard Team Activity". Data: GET /work/team-activity.
import { useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Users, Search, Timer, CheckCircle2, ListTodo, AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { utilityService } from "@/api/services/utility.service";
import { StaffWorkReportDialog } from "@/components/reports/StaffWorkReportDialog";
import { formatDuration } from "@/lib/duration";
import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";

export type TeamStatus = "working" | "idle" | "break" | "offline" | "not_in";

export interface TeamMember {
  staffId: string;
  name: string;
  email: string;
  departments: string[];
  status: TeamStatus;
  checkIn: string | null;
  workedSeconds: number;
  currentTask: { id: string; name: string; since: string } | null;
  doneToday: number;
  openTasks: number;
  overdueTasks: number;
  lastActivity: string | null;
}

interface TeamActivity {
  staff: TeamMember[];
  departments: string[];
  idleMinutes: number;
  generatedAt: string;
}

export const STATUS: Record<TeamStatus, { label: string; dot: string; text: string }> = {
  working: { label: "Working", dot: "bg-emerald-500", text: "text-emerald-600" },
  idle: { label: "Idle", dot: "bg-amber-400", text: "text-amber-600" },
  break: { label: "On break", dot: "bg-sky-400", text: "text-sky-600" },
  offline: { label: "Offline", dot: "bg-slate-400", text: "text-slate-500" },
  not_in: { label: "Not checked in", dot: "bg-slate-300", text: "text-slate-400" },
};
const ORDER: TeamStatus[] = ["working", "idle", "break", "offline", "not_in"];
const COLLAPSED = 8;

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";

const minutesAgo = (iso: string | null) => (iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)) : null);

/** One line under the hours: what they are doing right now. */
const nowLine = (m: TeamMember): string => {
  if (m.currentTask) return `▶ ${m.currentTask.name}`;
  if (m.status === "idle") {
    const mins = minutesAgo(m.lastActivity);
    return mins != null ? `${tr("Idle for")} ${mins} ${tr("min")}` : tr("No activity yet");
  }
  if (m.status === "not_in") return tr("Not checked in");
  if (m.status === "break") return tr("On break");
  if (m.status === "offline") return tr("Stopped work");
  return tr("Active");
};

export function TeamActivityCard() {
  const base = useLocation().pathname.startsWith("/staff") ? "/staff" : "/admin";
  const [search, setSearch] = useState("");
  const [dept, setDept] = useState("all");
  const [status, setStatus] = useState<TeamStatus | "all">("all");
  const [expanded, setExpanded] = useState(false);
  const [openFor, setOpenFor] = useState<TeamMember | null>(null);

  const { data, isLoading, isError } = useQuery<TeamActivity>({
    queryKey: ["dashboard-team-activity"],
    queryFn: async () => (await utilityService.teamActivity()) as TeamActivity,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const staff = data?.staff || [];
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const s of staff) c[s.status] = (c[s.status] || 0) + 1;
    return c;
  }, [staff]);
  const doneToday = staff.reduce((n, s) => n + (s.doneToday || 0), 0);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff
      .filter((s) => (dept === "all" || s.departments.includes(dept)))
      .filter((s) => (status === "all" || s.status === status))
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q))
      .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.name.localeCompare(b.name));
  }, [staff, search, dept, status]);
  const visible = expanded ? shown : shown.slice(0, COLLAPSED);

  return (
    <Card className="border-border/70" data-testid="team-activity-card">
      <CardHeader className="pb-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-primary" />
            {tr("Team Activity")}
            <span className="text-xs font-normal text-muted-foreground">· {tr("Today")}</span>
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr("Search staff")}
                aria-label={tr("Search staff")}
                className="h-8 w-40 pl-7 text-xs"
              />
            </div>
            {(data?.departments?.length || 0) > 0 && (
              <Select value={dept} onValueChange={setDept}>
                <SelectTrigger className="h-8 w-36 text-xs" aria-label={tr("Department")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tr("All departments")}</SelectItem>
                  {data!.departments.map((d) => (
                    <SelectItem key={d} value={d}>{d}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        {/* Summary chips double as a status filter */}
        <div className="flex flex-wrap gap-2 text-xs">
          {ORDER.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatus(status === st ? "all" : st)}
              aria-pressed={status === st}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition-colors",
                status === st ? "border-primary bg-primary/10" : "border-border hover:bg-muted"
              )}
            >
              <span className={cn("h-2 w-2 rounded-full", STATUS[st].dot)} />
              <span className="font-semibold">{counts[st] || 0}</span>
              <span className="text-muted-foreground">{tr(STATUS[st].label)}</span>
            </button>
          ))}
          <span className="flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1">
            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
            <span className="font-semibold">{doneToday}</span>
            <span className="text-muted-foreground">{tr("tasks done today")}</span>
          </span>
        </div>
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{tr("Loading team activity...")}</p>
        ) : isError ? (
          <p className="py-6 text-center text-sm text-destructive">{tr("Could not load team activity.")}</p>
        ) : shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{tr("No staff found.")}</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {visible.map((m) => (
                <button
                  key={m.staffId}
                  type="button"
                  onClick={() => setOpenFor(m)}
                  data-testid="team-member"
                  className="rounded-xl border border-border/70 bg-card p-3 text-left transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
                >
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Avatar className="h-9 w-9">
                        <AvatarFallback className="text-xs font-semibold">{initials(m.name)}</AvatarFallback>
                      </Avatar>
                      <span
                        className={cn("absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-card", STATUS[m.status].dot)}
                        title={tr(STATUS[m.status].label)}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{m.name}</p>
                      <p className={cn("text-[11px] font-medium", STATUS[m.status].text)}>{tr(STATUS[m.status].label)}</p>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-1 text-xs">
                    <Timer className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="font-semibold">{formatDuration(m.workedSeconds)}</span>
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground" title={nowLine(m)}>{nowLine(m)}</p>
                  <div className="mt-2 flex items-center gap-3 text-xs">
                    <span className="flex items-center gap-1" title={tr("Tasks done today")}>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> {m.doneToday}
                    </span>
                    <span className="flex items-center gap-1" title={tr("Open tasks")}>
                      <ListTodo className="h-3.5 w-3.5 text-blue-600" /> {m.openTasks}
                    </span>
                    {m.overdueTasks > 0 && (
                      <span className="flex items-center gap-1 text-destructive" title={tr("Overdue tasks")}>
                        <AlertTriangle className="h-3.5 w-3.5" /> {m.overdueTasks}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
            {shown.length > COLLAPSED && (
              <div className="mt-3 flex justify-center">
                <Button variant="ghost" size="sm" onClick={() => setExpanded(!expanded)} className="gap-1 text-xs">
                  {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {expanded ? tr("Show less") : `${tr("View all staff")} (${shown.length})`}
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>

      {openFor && (
        <StaffWorkReportDialog
          key={openFor.staffId}
          open
          onOpenChange={(o) => !o && setOpenFor(null)}
          staffId={openFor.staffId}
          staffName={openFor.name}
          period="today"
          base={base}
        />
      )}
    </Card>
  );
}
