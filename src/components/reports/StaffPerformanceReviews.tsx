// Reports > Staff Performance > one staff member > "Increment review":
// save the final increment + a note (the server snapshots the score), see
// the review history, delete a review, and download this staff member's
// review as a PDF. Saving / deleting needs admin or Reports > Save
// Performance Review; the list shows to everyone who can open the report.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { History, Save, Trash2, FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { utilityService } from "@/api/services/utility.service";
import { formatDate } from "@/lib/dateFormat";
import { exportReport } from "@/lib/reportExport";
import { tr } from "@/lib/i18nText";

const errText = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback;

/** This staff member's review as a PDF: score, parts, numbers, points, months, history. */
export async function downloadReviewPdf(data: any, reviews: any[], companyName?: string) {
  const r = data?.row;
  if (!r) return;
  const part = (k: string) => (r.parts?.[k] == null ? "—" : String(r.parts[k]));
  await exportReport("pdf", {
    title: `Performance Review — ${r.name}`,
    subtitle: `Period: ${formatDate(data.period?.from)} – ${formatDate(data.period?.to)} · ${[r.role, r.department, r.branch].filter(Boolean).join(" · ")}`,
    companyName,
    kpis: [
      { label: "Score", value: r.score == null ? "—" : `${r.score} / 100` },
      { label: "Grade", value: r.grade || "—" },
      { label: "Suggested increment", value: r.increment == null ? "—" : `${r.increment}%` },
      ...(reviews[0] ? [{ label: "Final increment (last review)", value: `${reviews[0].finalIncrement}%` }] : []),
    ],
    sections: [
      {
        title: "Score parts",
        headers: ["Part", "Weight %", "Score", "Details"],
        rows: [
          ["Attendance", data.weights?.attendance, part("attendance"), `${r.presentDays} of ${r.expectedDays} days present, ${r.lateDays} late, ${r.leaveDays} leave`],
          ["Work hours", data.weights?.hours, part("hours"), `${r.workedHours} h of ${r.targetHours} h target`],
          ["Tasks", data.weights?.tasks, part("tasks"), `${r.tasksCompleted} of ${r.tasksAssigned} done, ${r.tasksOnTime} on time`],
          ["Quality", data.weights?.quality, part("quality"), `${r.tasksOverdue} overdue`],
          ["Sales", data.weights?.sales, part("sales"), `${r.leadsConverted} of ${r.leadsAssigned} leads converted`],
        ],
      },
      { title: "Good points", headers: ["Good points"], rows: (data.points?.good?.length ? data.points.good : ["—"]).map((t: string) => [t]) },
      { title: "Points to improve", headers: ["Points to improve"], rows: (data.points?.improve?.length ? data.points.improve : ["—"]).map((t: string) => [t]) },
      ...((data.monthly || []).length > 1 ? [{
        title: "Month by month",
        headers: ["Month", "Score", "Present / Expected", "Late", "Hours", "Tasks done"],
        rows: data.monthly.map((m: any) => [m.month, m.score ?? "—", `${m.presentDays} / ${m.expectedDays}`, m.lateDays, m.workedHours, `${m.tasksCompleted} / ${m.tasksAssigned}`]),
      }] : []),
      ...(reviews.length ? [{
        title: "Review history",
        headers: ["Saved on", "Period", "Score", "Grade", "Suggested %", "Final %", "Note", "Reviewed by"],
        rows: reviews.map((v) => [formatDate(v.createdAt), `${formatDate(v.periodFrom)} – ${formatDate(v.periodTo)}`, v.score ?? "—", v.grade || "—",
          v.suggestedIncrement ?? "—", v.finalIncrement, v.note || "", v.reviewedBy]),
      }] : []),
    ],
    fileName: `performance_review_${String(r.name).replace(/\W+/g, "_")}`,
  });
}

export function StaffPerformanceReviews({ staffId, params, data, companyName }: { staffId: string; params: string; data: any; companyName?: string }) {
  const qc = useQueryClient();
  const r = data?.row;
  const [inc, setInc] = useState<string>(r?.increment == null ? "" : String(r.increment));
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const q = useQuery({
    queryKey: ["staffPerformanceReviews", staffId],
    queryFn: () => utilityService.getStaffPerformanceReviews(staffId),
    enabled: !!staffId,
  });
  const reviews: any[] = (q.data as any)?.reviews || [];
  const canSave = !!(q.data as any)?.canSave;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["staffPerformanceReviews", staffId] });
    qc.invalidateQueries({ queryKey: ["staffPerformance"] });
  };

  const save = async () => {
    const n = Number(inc);
    if (inc.trim() === "" || !Number.isFinite(n) || n < 0 || n > 100) {
      toast.error(tr("Final increment must be a number from 0 to 100."));
      return;
    }
    setSaving(true);
    try {
      await utilityService.saveStaffPerformanceReview(staffId, params, { finalIncrement: n, note });
      toast.success(tr("Review saved"));
      setNote("");
      refresh();
    } catch (e) {
      toast.error(errText(e, tr("Could not save the review")));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm(tr("Delete this review?"))) return;
    try {
      await utilityService.deleteStaffPerformanceReview(id);
      toast.success(tr("Review deleted"));
      refresh();
    } catch (e) {
      toast.error(errText(e, tr("Could not delete the review")));
    }
  };

  const pdf = async () => {
    try {
      await downloadReviewPdf(data, reviews, companyName);
      toast.success(tr("Exported as PDF"));
    } catch (e) {
      console.error(e);
      toast.error(tr("Could not create the export file"));
    }
  };

  return (
    <div className="rounded-2xl border p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5"><History className="h-3.5 w-3.5" />{tr("Increment review")}</p>
        <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={pdf} disabled={!r}><FileDown className="h-3.5 w-3.5" />{tr("Review PDF")}</Button>
      </div>

      {canSave && (
        <div className="grid sm:grid-cols-[160px_1fr_auto] gap-3 items-start">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-muted-foreground">{tr("Final increment %")}</label>
            <Input type="number" min={0} max={100} step="0.5" value={inc} onChange={(e) => setInc(e.target.value)} className="h-9" />
            {r?.increment != null && <p className="text-[10px] text-muted-foreground">{tr("Suggested")}: {r.increment}%</p>}
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-muted-foreground">{tr("Note (reason, goals for next year)")}</label>
            <Textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 5000))} rows={2} className="text-sm" />
          </div>
          <Button className="sm:mt-5 gap-1.5" onClick={save} disabled={saving}><Save className="h-4 w-4" />{saving ? tr("Saving…") : tr("Save review")}</Button>
        </div>
      )}

      {reviews.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs printable-table">
            <thead>
              <tr className="text-muted-foreground text-left border-b">
                <th className="py-1.5 pr-2">{tr("Saved on")}</th>
                <th className="py-1.5 px-2">{tr("Period")}</th>
                <th className="py-1.5 px-2 text-center">{tr("Score")}</th>
                <th className="py-1.5 px-2 text-center">{tr("Suggested")}</th>
                <th className="py-1.5 px-2 text-center">{tr("Final")}</th>
                <th className="py-1.5 px-2">{tr("Note")}</th>
                <th className="py-1.5 px-2">{tr("Reviewed by")}</th>
                {canSave && <th className="py-1.5 pl-2" />}
              </tr>
            </thead>
            <tbody>
              {reviews.map((v) => (
                <tr key={v._id} className="border-b last:border-0 align-top">
                  <td className="py-1.5 pr-2 whitespace-nowrap">{formatDate(v.createdAt)}</td>
                  <td className="py-1.5 px-2 whitespace-nowrap">{formatDate(v.periodFrom)} – {formatDate(v.periodTo)}</td>
                  <td className="py-1.5 px-2 text-center font-bold">{v.score ?? "—"}{v.grade ? ` (${v.grade})` : ""}</td>
                  <td className="py-1.5 px-2 text-center">{v.suggestedIncrement == null ? "—" : `${v.suggestedIncrement}%`}</td>
                  <td className="py-1.5 px-2 text-center font-black text-primary">{v.finalIncrement}%</td>
                  <td className="py-1.5 px-2 whitespace-pre-wrap max-w-[260px]">{v.note || "—"}</td>
                  <td className="py-1.5 px-2 whitespace-nowrap">{v.reviewedBy || "—"}</td>
                  {canSave && (
                    <td className="py-1.5 pl-2">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-red-600" title={tr("Delete")} onClick={() => remove(v._id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{q.isLoading ? tr("Loading…") : tr("No review saved yet.")}</p>
      )}
    </div>
  );
}
