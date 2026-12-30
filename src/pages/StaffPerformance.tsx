// Reports > Staff Performance (Increment Review). One row per active staff
// member: attendance, work hours, tasks, quality and sales scores, the total
// out of 100, a grade and a suggested increment. Data: GET
// /reports/staff-performance (read-only). Admins, or Reports > View Staff
// Performance. The score weights / increment bands are editable here and kept
// in this browser (localStorage); the backend does the math.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, Info, Settings2, RotateCcw, AlertTriangle } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { utilityService } from "@/api/services/utility.service";
import { RuleFilter, useRuleFilter, type FilterField } from "@/components/ui/rule-filter";
import { applyRuleFilter } from "@/lib/ruleFilterLocal";
import { StaffPerformanceDetail } from "@/components/reports/StaffPerformanceDetail";
import type { ExportKind } from "@/lib/reportExport";
import { tr } from "@/lib/i18nText";
import { formatDate } from "@/lib/dateFormat";
import {
  ExportMenu, runExport, FilterLabel, PeriodFilter, ReportHeader, Kpi, LoadError, Loading, useCompanyName, periodLabel, needsDate,
} from "@/pages/ReportPages";

const PERIOD_OPTIONS = [
  { value: "last_12_months", label: "Last 12 Months" },
  { value: "last_6_months", label: "Last 6 Months" },
  { value: "last_3_months", label: "Last 3 Months" },
  { value: "this_year", label: "This Year" },
  { value: "last_year", label: "Last Year" },
  { value: "this_month", label: "This Month" },
  { value: "last_month", label: "Last Month" },
  { value: "custom", label: "Custom Period" },
];

type Weights = { attendance: number; hours: number; tasks: number; quality: number; sales: number };
type Band = { min: number; pct: number };
type Settings = { weights: Weights; bands: Band[]; dailyHours: number };
const DEFAULTS: Settings = {
  weights: { attendance: 25, hours: 20, tasks: 35, quality: 10, sales: 10 },
  bands: [{ min: 85, pct: 15 }, { min: 70, pct: 10 }, { min: 55, pct: 5 }, { min: 0, pct: 0 }],
  dailyHours: 8,
};
const PART_LABELS: Record<keyof Weights, string> = {
  attendance: "Attendance & punctuality",
  hours: "Work hours vs target",
  tasks: "Tasks done & on time",
  quality: "Quality (no overdue tasks)",
  sales: "Sales (lead conversion)",
};
const STORE_KEY = "staffPerformance.settings";
const loadSettings = (): Settings => {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (s?.weights && Array.isArray(s.bands)) return { ...DEFAULTS, ...s };
  } catch { /* ignore */ }
  return DEFAULTS;
};

const GRADE_TONE: Record<string, string> = {
  A: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30",
  B: "bg-sky-500/10 text-sky-700 border-sky-500/30",
  C: "bg-amber-500/10 text-amber-700 border-amber-500/30",
  D: "bg-red-500/10 text-red-700 border-red-500/30",
};
const scoreTone = (n: number | null) => (n == null ? "text-muted-foreground" : n >= 85 ? "text-emerald-600" : n >= 70 ? "text-sky-600" : n >= 55 ? "text-amber-600" : "text-red-600");
const fmt = (n: any) => (n == null ? "—" : String(n));
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

const FILTER_FIELDS: FilterField[] = [
  { key: "name", label: "Staff", type: "text" },
  { key: "role", label: "Role", type: "text" },
  { key: "department", label: "Department", type: "text" },
  { key: "branch", label: "Branch", type: "text" },
  { key: "score", label: "Score", type: "number" },
  { key: "grade", label: "Grade", type: "select", options: ["A", "B", "C", "D"].map((g) => ({ value: g, label: g })) },
  { key: "increment", label: "Suggested increment %", type: "number" },
  { key: "presentDays", label: "Present days", type: "number" },
  { key: "lateDays", label: "Late days", type: "number" },
  { key: "workedHours", label: "Worked hours", type: "number" },
  { key: "tasksCompleted", label: "Tasks done", type: "number" },
  { key: "tasksOverdue", label: "Tasks overdue", type: "number" },
  { key: "low_data", label: "Not enough data", type: "preset", test: (r: any) => !!r.lowData },
  { key: "top", label: "Grade A or B", type: "preset", test: (r: any) => r.grade === "A" || r.grade === "B" },
  { key: "needs_plan", label: "Needs improvement plan (D)", type: "preset", test: (r: any) => r.grade === "D" },
  { key: "not_reviewed", label: "No review saved yet", type: "preset", test: (r: any) => !r.lastReview },
  { key: "last_final", label: "Last review final %", type: "number", get: (r: any) => r.lastReview?.finalIncrement ?? null },
];

export default function StaffPerformance() {
  const companyName = useCompanyName();
  const [period, setPeriod] = useState("last_12_months");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [department, setDepartment] = useState("all");
  const [role, setRole] = useState("all");
  const [branch, setBranch] = useState("all");
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [openStaff, setOpenStaff] = useState<string | null>(null);
  const [ruleFilter, setRuleFilter] = useRuleFilter("report-staff-performance");
  const waiting = needsDate(period, from, to);

  const params = useMemo(() => {
    const p = new URLSearchParams({ period, fromDate: from, toDate: to, dailyHours: String(settings.dailyHours) });
    if (department !== "all") p.set("department", department);
    if (role !== "all") p.set("role", role);
    if (branch !== "all") p.set("branch", branch);
    (Object.keys(settings.weights) as (keyof Weights)[]).forEach((k) => p.set(`w_${k}`, String(settings.weights[k])));
    p.set("bands", settings.bands.map((b) => `${b.min}:${b.pct}`).join(","));
    return p.toString();
  }, [period, from, to, department, role, branch, settings]);

  const { data = {} as any, isLoading, error } = useQuery({
    queryKey: ["staffPerformance", params],
    queryFn: () => utilityService.getStaffPerformance(params),
    enabled: !waiting,
  });
  const allRows: any[] = data.rows || [];
  const rows = useMemo(() => applyRuleFilter(allRows, ruleFilter, FILTER_FIELDS), [allRows, ruleFilter]);
  const scored = rows.filter((r) => r.score != null);
  const avg = scored.length ? Math.round((scored.reduce((s, r) => s + r.score, 0) / scored.length) * 10) / 10 : null;
  const gradeCount = (g: string) => rows.filter((r) => r.grade === g).length;
  const options = data.options || { departments: [], roles: [], branches: [] };

  const onExport = (kind: ExportKind) =>
    runExport(kind, {
      title: "Staff Performance (Increment Review)",
      subtitle: `Period: ${periodLabel(period, from, to)} · Weights: ${(Object.keys(settings.weights) as (keyof Weights)[]).map((k) => `${PART_LABELS[k].split(" ")[0]} ${settings.weights[k]}%`).join(", ")}`,
      companyName,
      kpis: [
        { label: "Staff", value: String(rows.length) },
        { label: "Average score", value: fmt(avg) },
        { label: "Grade A / B / C / D", value: `${gradeCount("A")} / ${gradeCount("B")} / ${gradeCount("C")} / ${gradeCount("D")}` },
      ],
      sections: [{
        title: "Staff",
        headers: ["Staff", "Role", "Department", "Present / Expected days", "Late days", "Hours / Target", "Tasks done / assigned", "On time", "Overdue",
          "Attendance", "Hours", "Tasks", "Quality", "Sales", "Score", "Grade", "Suggested increment %", "Last review final %", "Last review date"],
        rows: rows.map((r) => [
          r.name, r.role, r.department, `${r.presentDays} / ${r.expectedDays}`, r.lateDays, `${r.workedHours} / ${r.targetHours}`,
          `${r.tasksCompleted} / ${r.tasksAssigned}`, r.tasksOnTime, r.tasksOverdue,
          fmt(r.parts?.attendance), fmt(r.parts?.hours), fmt(r.parts?.tasks), fmt(r.parts?.quality), fmt(r.parts?.sales),
          fmt(r.score), r.grade || "—", r.increment == null ? "—" : `${r.increment}%`,
          r.lastReview ? `${r.lastReview.finalIncrement}%` : "—", r.lastReview ? formatDate(r.lastReview.createdAt) : "—",
        ]),
      }],
      fileName: "staff_performance",
    });

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in pb-12">
        <ReportHeader title={tr("Staff Performance")} description={tr("Attendance, work hours and tasks in one score, with a suggested increment. The final decision is yours.")}>
          <PeriodFilter period={period} setPeriod={setPeriod} from={from} setFrom={setFrom} to={to} setTo={setTo} options={PERIOD_OPTIONS} />
          <OptionSelect label="Department" value={department} onChange={setDepartment} items={options.departments} />
          <OptionSelect label="Role" value={role} onChange={setRole} items={options.roles} />
          {options.branches.length > 0 && <OptionSelect label="Branch" value={branch} onChange={setBranch} items={options.branches} />}
          <RuleFilter moduleKey="report-staff-performance" fields={FILTER_FIELDS} value={ruleFilter} onChange={setRuleFilter} />
          <Button variant="outline" className="h-9 gap-2 text-xs font-bold rounded-lg" onClick={() => setSettingsOpen(true)}>
            <Settings2 className="h-4 w-4" /> {tr("Score settings")}
          </Button>
          <ExportMenu onExport={onExport} disabled={!rows.length} />
        </ReportHeader>

        <LoadError error={error} what="the staff performance report" />
        {data.sources && (!data.sources.attendance || !data.sources.timer) && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-800 flex items-start gap-2">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {!data.sources.attendance && tr("No HRMS attendance in this period, so attendance is left out of the score. ")}
              {!data.sources.timer && tr("No work timer data in this period; work hours come from HRMS punch hours. ")}
            </span>
          </div>
        )}

        {isLoading ? <Loading /> : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
              <Kpi label={tr("Staff")} value={rows.length} />
              <Kpi label={tr("Average score")} value={fmt(avg)} tone={scoreTone(avg)} />
              <Kpi label={tr("Grade A")} value={gradeCount("A")} tone="text-emerald-600" hint={`${settings.bands[0]?.pct ?? 0}% ${tr("increment")}`} />
              <Kpi label={tr("Grade B")} value={gradeCount("B")} tone="text-sky-600" />
              <Kpi label={tr("Grade C")} value={gradeCount("C")} tone="text-amber-600" />
              <Kpi label={tr("Grade D")} value={gradeCount("D")} tone="text-red-600" hint={tr("needs improvement plan")} />
            </div>

            <Card className="rounded-2xl border-border/50 shadow-sm overflow-hidden">
              <CardContent className="p-0 overflow-x-auto">
                <Table className="printable-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>{tr("Staff")}</TableHead>
                      <TableHead className="text-center">{tr("Attendance")}</TableHead>
                      <TableHead className="text-center">{tr("Hours")}</TableHead>
                      <TableHead className="text-center">{tr("Tasks")}</TableHead>
                      <TableHead className="text-center">{tr("Quality")}</TableHead>
                      <TableHead className="text-center">{tr("Sales")}</TableHead>
                      <TableHead className="text-center">{tr("Score")}</TableHead>
                      <TableHead className="text-center">{tr("Grade")}</TableHead>
                      <TableHead className="text-center">{tr("Suggested increment")}</TableHead>
                      <TableHead className="text-center">{tr("Last review")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!rows.length && <TableEmpty colSpan={10}>{tr("No staff for these filters.")}</TableEmpty>}
                    {rows.map((r) => (
                      <TableRow key={r.staffId}>
                        <TableCell>
                          <button type="button" className="font-semibold text-sm text-primary hover:underline text-left" onClick={() => setOpenStaff(r.staffId)} title={tr("Month by month, good points and points to improve")}>{r.name}</button>
                          <div className="text-[11px] text-muted-foreground">{[r.role, r.department, r.branch].filter(Boolean).join(" · ") || "—"}</div>
                        </TableCell>
                        <PartCell score={r.parts?.attendance} detail={`${r.presentDays}/${r.expectedDays} ${tr("days")}${r.lateDays ? ` · ${r.lateDays} ${tr("late")}` : ""}${r.leaveDays ? ` · ${r.leaveDays} ${tr("leave")}` : ""}`} />
                        <PartCell score={r.parts?.hours} detail={`${r.workedHours}/${r.targetHours} h`} />
                        <PartCell score={r.parts?.tasks} detail={`${r.tasksCompleted}/${r.tasksAssigned} ${tr("done")} · ${pct(r.tasksOnTime, r.tasksCompleted)}% ${tr("on time")}`} />
                        <PartCell score={r.parts?.quality} detail={r.tasksOverdue ? `${r.tasksOverdue} ${tr("overdue")}` : ""} />
                        <PartCell score={r.parts?.sales} detail={r.leadsAssigned ? `${r.leadsConverted}/${r.leadsAssigned} ${tr("leads")}` : ""} />
                        <TableCell className="text-center">
                          <span className={`text-lg font-black ${scoreTone(r.score)}`}>{fmt(r.score)}</span>
                          {r.lowData && (
                            <div className="text-[10px] text-amber-600 flex items-center justify-center gap-1" title={tr("Built from less than half of the score parts")}>
                              <AlertTriangle className="h-3 w-3" /> {tr("data is low")}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          {r.grade ? <Badge variant="outline" className={`rounded-full font-black ${GRADE_TONE[r.grade]}`}>{r.grade}</Badge> : "—"}
                        </TableCell>
                        <TableCell className="text-center font-bold">{r.increment == null ? "—" : `${r.increment}%`}</TableCell>
                        <TableCell className="text-center">
                          {r.lastReview ? (
                            <button type="button" className="hover:underline" onClick={() => setOpenStaff(r.staffId)}>
                              <div className="font-black text-primary">{r.lastReview.finalIncrement}%</div>
                              <div className="text-[10px] text-muted-foreground">{formatDate(r.lastReview.createdAt)}</div>
                            </button>
                          ) : <span className="text-muted-foreground">—</span>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <p className="text-[11px] text-muted-foreground flex items-start gap-1.5">
              <Award className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              {tr("Click a name for month-by-month details. A part with no data (—) is left out of the score instead of counting as zero. Working days skip Sundays, holidays and approved leave.")}
            </p>
          </>
        )}
      </div>

      <StaffPerformanceDetail staffId={openStaff} params={params} onClose={() => setOpenStaff(null)} />

      <SettingsDialog
        open={settingsOpen}
        value={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={(s) => { setSettings(s); localStorage.setItem(STORE_KEY, JSON.stringify(s)); setSettingsOpen(false); }}
      />
    </DashboardLayout>
  );
}

function PartCell({ score, detail }: { score: number | null | undefined; detail?: string }) {
  return (
    <TableCell className="text-center">
      <div className={`font-bold ${scoreTone(score ?? null)}`}>{score == null ? "—" : score}</div>
      {detail && <div className="text-[10px] text-muted-foreground whitespace-nowrap">{detail}</div>}
    </TableCell>
  );
}

function OptionSelect({ label, value, onChange, items }: { label: string; value: string; onChange: (v: string) => void; items: { id: string; name: string }[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <FilterLabel>{tr(label)}</FilterLabel>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-[150px] h-9 rounded-lg text-xs font-bold"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all" className="text-xs">{tr("All")}</SelectItem>
          {items.map((o) => <SelectItem key={o.id} value={o.id} className="text-xs">{o.name}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

function SettingsDialog({ open, value, onClose, onSave }: { open: boolean; value: Settings; onClose: () => void; onSave: (s: Settings) => void }) {
  const [draft, setDraft] = useState<Settings>(value);
  const [lastOpen, setLastOpen] = useState(false);
  if (open && !lastOpen) { setLastOpen(true); setDraft(value); }
  if (!open && lastOpen) setLastOpen(false);
  const total = Object.values(draft.weights).reduce((a, b) => a + (Number(b) || 0), 0);
  const n = (v: string, max = 100) => Math.min(max, Math.max(0, Number(v) || 0));

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("Score settings")}</DialogTitle>
          <DialogDescription>{tr("How much each part counts, and the increment for each score. Saved in this browser.")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <FilterLabel>{tr("Weights (%)")}</FilterLabel>
            {(Object.keys(PART_LABELS) as (keyof Weights)[]).map((k) => (
              <div key={k} className="flex items-center justify-between gap-3">
                <span className="text-sm">{tr(PART_LABELS[k])}</span>
                <Input type="number" min={0} max={100} className="h-8 w-20 text-right" value={draft.weights[k]}
                  onChange={(e) => setDraft({ ...draft, weights: { ...draft.weights, [k]: n(e.target.value) } })} />
              </div>
            ))}
            <p className={`text-xs ${total === 100 ? "text-muted-foreground" : "text-amber-600"}`}>{tr("Total")}: {total}% {total !== 100 && tr("(does not need to be 100; parts are compared to each other)")}</p>
          </div>
          <div className="space-y-2">
            <FilterLabel>{tr("Increment by score")}</FilterLabel>
            {draft.bands.map((b, i) => (
              <div key={i} className="flex items-center gap-2 text-sm">
                <span>{tr("Score")} ≥</span>
                <Input type="number" min={0} max={100} className="h-8 w-20 text-right" value={b.min}
                  onChange={(e) => setDraft({ ...draft, bands: draft.bands.map((x, j) => (j === i ? { ...x, min: n(e.target.value) } : x)) })} />
                <span>→</span>
                <Input type="number" min={0} max={100} className="h-8 w-20 text-right" value={b.pct}
                  onChange={(e) => setDraft({ ...draft, bands: draft.bands.map((x, j) => (j === i ? { ...x, pct: n(e.target.value) } : x)) })} />
                <span>%</span>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm">{tr("Target work hours per day")}</span>
            <Input type="number" min={1} max={24} className="h-8 w-20 text-right" value={draft.dailyHours}
              onChange={(e) => setDraft({ ...draft, dailyHours: n(e.target.value, 24) || 8 })} />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="ghost" className="gap-1.5 mr-auto" onClick={() => setDraft(DEFAULTS)}><RotateCcw className="h-4 w-4" /> {tr("Defaults")}</Button>
          <Button variant="outline" onClick={onClose}>{tr("Cancel")}</Button>
          <Button onClick={() => onSave({ ...draft, bands: [...draft.bands].sort((a, b) => b.min - a.min) })} disabled={total <= 0}>{tr("Save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
