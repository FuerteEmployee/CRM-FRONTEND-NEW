// Readable view of the AI Scribe result stored on a meeting: summary (in the
// scribe language), the English copy, agenda, decisions, action items, open
// questions, items to review and suggested CRM updates. Older records used
// *_hi keys (decision_hi, task_hi, …) — both shapes are shown.

import type { ReactNode } from "react";
import { Linkify } from "@/components/chat/LinkifiedText";
import { tr } from "@/lib/i18nText";

const text = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v));
const pick = (obj: any, key: string) => text(obj?.[key] ?? obj?.[`${key}_hi`]);
const list = (v: unknown): any[] => (Array.isArray(v) ? v.filter((x) => x != null && x !== "") : []);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1" aria-label={title}>
      <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{title}</h4>
      {children}
    </section>
  );
}

export function MeetingSummaryView({ meeting }: { meeting: any }) {
  const data = meeting?.scribe_data && typeof meeting.scribe_data === "object" ? meeting.scribe_data : {};
  const summary = text(meeting?.summary);
  const summaryEn = text(meeting?.summary_en);
  const agenda = list(data.agenda);
  const decisions = list(data.decisions);
  const actions = list(data.action_items);
  const questions = list(data.open_questions ?? data.open_questions_hi);
  const review = list(data.needs_review);
  const updates = list(data.crm_updates_suggested);

  if (!summary && !summaryEn && !agenda.length && !decisions.length && !actions.length && !questions.length) return null;

  return (
    <div className="space-y-3 p-3 bg-emerald-50/50 border border-emerald-200 rounded-xl text-sm" data-testid="meeting-summary">
      <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-800">{tr("Meeting Summary")}</h3>
      {summary && (
        <Section title="Summary">
          <p className="whitespace-pre-wrap break-words text-slate-800"><Linkify text={summary} /></p>
        </Section>
      )}
      {summaryEn && summaryEn !== summary && (
        <Section title="Summary (English)">
          <p className="whitespace-pre-wrap break-words text-slate-700"><Linkify text={summaryEn} /></p>
        </Section>
      )}
      {agenda.length > 0 && (
        <Section title="Agenda discussed">
          <ol className="list-decimal pl-5 space-y-1">
            {agenda.map((a: any, i: number) => (
              <li key={i}>
                <span className="font-medium">{typeof a === "string" ? a : pick(a, "topic")}</span>
                {a?.start_time && <span className="text-xs text-slate-500"> · {a.start_time}</span>}
                {list(a?.points ?? a?.points_hi).length > 0 && (
                  <ul className="list-disc pl-5 text-slate-700">
                    {list(a.points ?? a.points_hi).map((p: any, j: number) => <li key={j}>{text(p)}</li>)}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </Section>
      )}
      {decisions.length > 0 && (
        <Section title="Decisions">
          <ul className="list-disc pl-5 space-y-0.5">
            {decisions.map((d: any, i: number) => (
              <li key={i}>
                {typeof d === "string" ? d : pick(d, "decision")}
                {list(d?.agreed_by).length > 0 && <span className="text-xs text-slate-500"> {tr("— agreed by")} {list(d.agreed_by).join(", ")}</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {actions.length > 0 && (
        <Section title="Action items">
          <ul className="list-disc pl-5 space-y-0.5">
            {actions.map((a: any, i: number) => (
              <li key={i}>
                {typeof a === "string" ? a : pick(a, "task")}
                <span className="text-xs text-slate-500">
                  {" "}— {text(a?.owner) || "No owner"}
                  {text(a?.due_date) && ` · due ${text(a.due_date)}`}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {questions.length > 0 && (
        <Section title="Open questions">
          <ul className="list-disc pl-5 space-y-0.5">
            {questions.map((q: any, i: number) => <li key={i}>{typeof q === "string" ? q : pick(q, "question")}</li>)}
          </ul>
        </Section>
      )}
      {review.length > 0 && (
        <Section title="Needs review">
          <ul className="list-disc pl-5 space-y-0.5 text-amber-800">
            {review.map((r: any, i: number) => <li key={i}>{text(r)}</li>)}
          </ul>
        </Section>
      )}
      {updates.length > 0 && (
        <Section title="Suggested CRM updates (not applied)">
          <ul className="list-disc pl-5 space-y-0.5 text-slate-700">
            {updates.map((u: any, i: number) => (
              <li key={i}>
                {[text(u?.entity), text(u?.id)].filter(Boolean).join(" ")}: {text(u?.field)} → {text(u?.suggested_value)}
                {text(u?.reason) && <span className="text-xs text-slate-500"> ({text(u.reason)})</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
