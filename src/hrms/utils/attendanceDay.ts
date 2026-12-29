import { format } from "date-fns";

// A day is still open while the first session or any later one has no punch out.
export function isDayOpen(att: any): boolean {
  const inT = att?.punchIn?.time || (typeof att?.punchIn === "string" ? att.punchIn : "");
  if (!inT) return false;
  const outT = att?.punchOut?.time || (typeof att?.punchOut === "string" ? att.punchOut : "");
  return !outT || (att.sessions || []).some((x: any) => x?.punchIn?.time && !x?.punchOut?.time);
}

// Hours worked so far on an open day (today only): finished sessions + the
// open one up to now, minus lunch (a lunch still going counts up to now).
// Null for past days / bad data.
export function runningHours(att: any, dateStr: string, now: Date = new Date()): number | null {
  const toDate = (t?: string) => (t ? new Date(`${dateStr}T${t.length === 5 ? t + ":00" : t}`) : null);
  if (format(now, "yyyy-MM-dd") !== dateStr) return null;
  const spans: Array<[Date | null, Date | null]> = [
    [toDate(att.punchIn?.time), toDate(att.punchOut?.time)],
    ...(att.sessions || []).map((x: any) => [toDate(x?.punchIn?.time), toDate(x?.punchOut?.time)] as [Date | null, Date | null]),
  ];
  let ms = 0;
  for (const [a, b] of spans) if (a && !isNaN(a.getTime())) ms += Math.max(0, (b && !isNaN(b.getTime()) ? b : now).getTime() - a.getTime());
  const li = toDate(att.lunchIn?.time), lo = toDate(att.lunchOut?.time);
  if (li && lo && lo > li) ms -= lo.getTime() - li.getTime();
  else if (li && !lo) ms -= Math.max(0, now.getTime() - li.getTime());
  return ms > 0 ? ms / 3600000 : null;
}

