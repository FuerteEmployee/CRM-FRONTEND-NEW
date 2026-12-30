// Reports > Staff Performance > one staff member: the period score, each part,
// the score month by month (graph + table), good points / points to improve
// and their open overdue tasks. Data: GET /reports/staff-performance/:staffId
// with the same period / weights / bands as the list page.
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ThumbsUp, TrendingUp, TrendingDown, Minus, AlertTriangle, CalendarClock } from "lucide-react";
import { ResponsiveContainer, ComposedChart, Line, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { utilityService } from "@/api/services/utility.service";
import { formatDate } from "@/lib/dateFormat";
import { tr } from "@/lib/i18nText";
import { LoadError, Loading, useCompanyName } from "@/pages/ReportPages";
import { StaffPerformanceReviews } from "@/components/reports/StaffPerformanceReviews";

const PARTS: { key: string; label: string }[] = [
  { key: "attendance", label: "Attendance" },
  { key: "hours", label: "Work hours" },
  { key: "tasks", label: "Tasks" },
  { key: "quality", label: "Quality" },
  { key: "sales", label: "Sales" },
];
const GRADE_TONE: Record<string, string> = {
  A: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30",
  B: "bg-sky-500/10 text-sky-700 border-sky-500/30",
  C: "bg-amber-500/10 text-amber-700 border-amber-500/30",
  D: "bg-red-500/10 text-red-700 border-red-500/30",
};
const barTone = (n: number) => (n >= 85 ? "bg-emerald-500" : n >= 70 ? "bg-sky-500" : n >= 55 ? "bg-amber-500" : "bg-red-500");
const scoreTone = (n: number | null) => (n == null ? "text-muted-foreground" : n >= 85 ? "text-emerald-600" : n >= 70 ? "text-sky-600" : n >= 55 ? "text-amber-600" : "text-red-600");
const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });

export function StaffPerformanceDetail({ staffId, params, onClose }: { staffId: string | null; params: string; onClose: () => void }) {
  const base = useLocation().pathname.startsWith("/staff") ? "/staff" : "/admin";
  const companyName = useCompanyName();
  const q = useQuery({
    queryKey: ["staffPerformanceDetail", staffId, params],
    queryFn: () => utilityService.getStaffPerformanceDetail(staffId, params),
    enabled: !!staffId,
  });
  const data: any = q.data || {};
  const r = data.row;
  const monthly: any[] = data.monthly || [];
  const chart = monthly.map((m) => ({
    month: monthLabel(m.month),
    score: m.score,
    attendance: m.parts?.attendance ?? null,
    tasks: m.parts?.tasks ?? null,
  }));
  const trend = data.points?.trend;

  return (
    <Dialog open={!!staffId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{r?.name || tr("Staff performance")}</DialogTitle>
          <DialogDescription>
            {r ? [r.role, r.department, r.branch].filter(Boolean).join(" · ") || "—" : ""}
            {data.period && ` · ${formatDate(data.period.from)} – ${formatDate(data.period.to)}`}
          </DialogDescription>
        </DialogHeader>

        <LoadError error={q.error} what="this staff member's performance" />
        {q.isLoading && <Loading />}

        {r && (
          <div className="space-y-5">
            {/* Score, grade, increment + each part */}
            <div className="grid md:grid-cols-[200px_1fr] gap-4">
              <div className="rounded-2xl border p-4 text-center space-y-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">{tr("Score")}</p>
                <p className={`text-4xl font-black ${scoreTone(r.score)}`}>{r.score ?? "—"}</p>
                {r.grade && <Badge variant="outline" className={`rounded-full font-black ${GRADE_TONE[r.grade]}`}>{tr("Grade")} {r.grade}</Badge>}
                <p className="text-sm font-bold pt-1">{r.increment == null ? "—" : `${r.increment}% ${tr("increment")}`}</p>
                {r.lowData && <p className="text-[10px] text-amber-600 flex items-center justify-center gap-1"><AlertTriangle className="h-3 w-3" />{tr("data is low")}</p>}
                {trend && (
                  <p className={`text-xs font-semibold flex items-center justify-center gap-1 ${trend.direction === "up" ? "text-emerald-600" : trend.direction === "down" ? "text-red-600" : "text-muted-foreground"}`}>
                    {trend.direction === "up" ? <TrendingUp className="h-3.5 w-3.5" /> : trend.direction === "down" ? <TrendingDown className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                    {trend.direction === "flat" ? tr("Steady") : `${trend.diff > 0 ? "+" : ""}${trend.diff}`}
                  </p>
                )}
              </div>
              <div className="rounded-2xl border p-4 space-y-2.5">
                {PARTS.map((p) => {
                  const v = r.parts?.[p.key];
                  return (
                    <div key={p.key} className="flex items-center gap-3">
                      <span className="w-28 text-xs font-semibold">{tr(p.label)} <span className="text-muted-foreground font-normal">{data.weights?.[p.key] ?? ""}%</span></span>
                      <div className="flex-1 h-2.5 rounded-full bg-muted overflow-hidden">
                        {v != null && <div className={`h-full ${barTone(v)}`} style={{ width: `${Math.max(2, v)}%` }} />}
                      </div>
                      <span className={`w-10 text-right text-xs font-bold ${scoreTone(v ?? null)}`}>{v ?? "—"}</span>
                    </div>
                  );
                })}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-[11px] text-muted-foreground">
                  <span>{tr("Present")}: <b className="text-foreground">{r.presentDays}/{r.expectedDays}</b> {r.lateDays ? `· ${r.lateDays} ${tr("late")}` : ""}</span>
                  <span>{tr("Hours")}: <b className="text-foreground">{r.workedHours}/{r.targetHours}</b></span>
                  <span>{tr("Tasks")}: <b className="text-foreground">{r.tasksCompleted}/{r.tasksAssigned}</b> · {r.tasksOnTime} {tr("on time")}</span>
                  <span>{tr("Leads")}: <b className="text-foreground">{r.leadsConverted}/{r.leadsAssigned}</b></span>
                </div>
              </div>
            </div>

            {/* Final increment, note, history, PDF */}
            <StaffPerformanceReviews key={staffId || ""} staffId={staffId as string} params={params} data={data} companyName={companyName} />

            {/* Good points / to improve */}
            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
                <p className="text-xs font-black uppercase tracking-wider text-emerald-700 flex items-center gap-1.5 mb-2"><ThumbsUp className="h-3.5 w-3.5" />{tr("Good points")}</p>
                {data.points?.good?.length ? (
                  <ul className="space-y-1.5 text-sm list-disc pl-4">{data.points.good.map((t: string, i: number) => <li key={i}>{tr(t)}</li>)}</ul>
                ) : <p className="text-sm text-muted-foreground">—</p>}
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
                <p className="text-xs font-black uppercase tracking-wider text-amber-700 flex items-center gap-1.5 mb-2"><AlertTriangle className="h-3.5 w-3.5" />{tr("Points to improve")}</p>
                {data.points?.improve?.length ? (
                  <ul className="space-y-1.5 text-sm list-disc pl-4">{data.points.improve.map((t: string, i: number) => <li key={i}>{tr(t)}</li>)}</ul>
                ) : <p className="text-sm text-muted-foreground">—</p>}
              </div>
            </div>

            {/* Month by month */}
            {monthly.length > 1 && (
              <div className="rounded-2xl border p-4">
                <p className="text-xs font-black uppercase tracking-wider text-muted-foreground mb-2">{tr("Month by month")}</p>
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chart} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.4} />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="attendance" name={tr("Attendance")} fill="#93c5fd" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="tasks" name={tr("Tasks")} fill="#c4b5fd" radius={[3, 3, 0, 0]} />
                      <Line dataKey="score" name={tr("Score")} stroke="#0f766e" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-xs printable-table">
                    <thead>
                      <tr className="text-muted-foreground text-left border-b">
                        <th className="py-1.5 pr-2">{tr("Month")}</th>
                        <th className="py-1.5 px-2 text-center">{tr("Score")}</th>
                        <th className="py-1.5 px-2 text-center">{tr("Present")}</th>
                        <th className="py-1.5 px-2 text-center">{tr("Late")}</th>
                        <th className="py-1.5 px-2 text-center">{tr("Hours")}</th>
                        <th className="py-1.5 pl-2 text-center">{tr("Tasks done")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {monthly.map((m) => (
                        <tr key={m.month} className="border-b last:border-0">
                          <td className="py-1.5 pr-2 font-semibold">{monthLabel(m.month)}</td>
                          <td className={`py-1.5 px-2 text-center font-bold ${scoreTone(m.score)}`}>{m.score ?? "—"}</td>
                          <td className="py-1.5 px-2 text-center">{m.presentDays}/{m.expectedDays}</td>
                          <td className="py-1.5 px-2 text-center">{m.lateDays}</td>
                          <td className="py-1.5 px-2 text-center">{m.workedHours}</td>
                          <td className="py-1.5 pl-2 text-center">{m.tasksCompleted}/{m.tasksAssigned}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Open overdue tasks */}
            {data.overdueTasks?.length > 0 && (
              <div className="rounded-2xl border p-4">
                <p className="text-xs font-black uppercase tracking-wider text-red-600 flex items-center gap-1.5 mb-2"><CalendarClock className="h-3.5 w-3.5" />{tr("Overdue tasks")} ({data.overdueTasks.length})</p>
                <ul className="divide-y">
                  {data.overdueTasks.map((t: any) => (
                    <li key={t._id} className="py-1.5 flex items-center justify-between gap-3 text-sm">
                      <Link to={`${base}/tasks?taskId=${t._id}`} className="hover:underline font-medium truncate" onClick={onClose}>{t.name}</Link>
                      <span className="text-xs text-red-600 shrink-0">{tr("Due")} {formatDate(t.duedate)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
