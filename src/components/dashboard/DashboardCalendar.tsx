// Dashboard "Calendar" widget: a small month with a dot per event, and the
// chosen day's events next to it. Same data as the Calendar page (own + public
// events, plus the due dates / reminders feed the server already limits to
// what this person may see). Moving, hiding and width come from WidgetBoard.
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { addMonths, eachDayOfInterval, endOfDay, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek } from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { calendarEventService } from "@/api/services/calendar_event.service";
import { useSettings } from "@/context/SettingsContext";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18nText";

type CalEvent = { _id: string; title: string; start: string; color?: string; allDay?: boolean; link?: string };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const asList = (v: any): CalEvent[] => (Array.isArray(v) ? v : Array.isArray(v?.data) ? v.data : []);
const dayKey = (d: Date) => format(d, "yyyy-MM-dd");

export function DashboardCalendar({ basePath = "/admin" }: { basePath?: string }) {
  const navigate = useNavigate();
  // Setup > Settings > Calendar: first day of week.
  const { getSetting } = useSettings();
  const weekStartsOn = Math.min(Math.max(parseInt(String(getSetting("calFirstDay", "0") ?? "0"), 10) || 0, 0), 6) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState(() => new Date());

  const from = startOfWeek(month, { weekStartsOn });
  const to = endOfDay(endOfWeek(endOfMonth(month), { weekStartsOn }));
  const days = eachDayOfInterval({ start: from, end: to });

  const own = useQuery({ queryKey: ["dashboard-calendar-events"], queryFn: async () => asList(await calendarEventService.getEvents()) });
  const feed = useQuery({
    queryKey: ["dashboard-calendar-feed", from.toISOString(), to.toISOString()],
    queryFn: async () => asList(await calendarEventService.getFeed(from.toISOString(), to.toISOString())),
  });

  const byDay = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    for (const e of [...(own.data || []), ...(feed.data || [])]) {
      const d = new Date(e.start);
      if (!e.start || isNaN(d.getTime())) continue;
      const k = dayKey(d);
      map.set(k, [...(map.get(k) || []), e]);
    }
    map.forEach((list) => list.sort((a, b) => Number(!a.allDay) - Number(!b.allDay) || +new Date(a.start) - +new Date(b.start)));
    return map;
  }, [own.data, feed.data]);

  const goMonth = (step: number) => {
    const next = addMonths(month, step);
    setMonth(next);
    setSelected(isSameMonth(next, new Date()) ? new Date() : next);
  };
  const open = (e: CalEvent) => {
    // Feed links point at /admin and at /projects/<id>; use this person's own pages.
    const link = (e.link || "/admin/calendar").replace(/^\/admin/, basePath).replace(/\/projects\/(?=[0-9a-f]{24}$)/, "/projects/view/");
    navigate(link);
  };

  const today = byDay.get(dayKey(selected)) || [];
  const loading = own.isLoading || feed.isLoading;
  const failed = own.isError || feed.isError;

  return (
    <Card data-testid="dashboard-calendar">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 p-4 pb-2 pr-12">
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarDays className="h-4 w-4 text-primary" /> {tr("Calendar")}
        </CardTitle>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={tr("Previous month")} onClick={() => goMonth(-1)}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="min-w-[7.5rem] text-center text-sm font-semibold">{format(month, "MMMM yyyy")}</span>
          <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={tr("Next month")} onClick={() => goMonth(1)}><ChevronRight className="h-4 w-4" /></Button>
          <Button variant="link" size="sm" className="h-7 px-2 text-xs" onClick={() => navigate(`${basePath}/calendar`)}>{tr("Open calendar")}</Button>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 p-4 pt-2 sm:grid-cols-2">
        <div>
          <div className="grid grid-cols-7 text-center text-[10px] font-semibold uppercase text-muted-foreground">
            {[...DAYS.slice(weekStartsOn), ...DAYS.slice(0, weekStartsOn)].map((d) => <div key={d} className="py-1">{tr(d)}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-y-0.5">
            {days.map((d) => {
              const list = byDay.get(dayKey(d)) || [];
              const isSel = isSameDay(d, selected);
              return (
                <button
                  key={dayKey(d)}
                  type="button"
                  onClick={() => setSelected(d)}
                  aria-pressed={isSel}
                  aria-label={`${format(d, "d MMMM yyyy")}${list.length ? `, ${list.length} ${list.length === 1 ? tr("event") : tr("events")}` : ""}`}
                  className="flex flex-col items-center gap-0.5 rounded-lg py-0.5 hover:bg-muted"
                >
                  <span className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium",
                    !isSameMonth(d, month) && "text-muted-foreground/40",
                    isSameDay(d, new Date()) && "ring-1 ring-primary text-primary",
                    isSel && "bg-primary text-primary-foreground",
                  )}>
                    {format(d, "d")}
                  </span>
                  <span className="flex h-1.5 gap-0.5">
                    {list.slice(0, 3).map((e) => <span key={e._id} className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: e.color || "#3b82f6" }} />)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="min-w-0">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">{format(selected, "EEEE, d MMMM")}</p>
          <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
            {today.map((e) => (
              <button key={e._id} type="button" onClick={() => open(e)} className="flex w-full items-start gap-2 rounded-lg border p-2 text-left hover:bg-muted/50">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: e.color || "#3b82f6" }} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-xs font-medium">{e.title}</span>
                  <span className="text-[11px] text-muted-foreground">{e.allDay ? tr("All day") : format(new Date(e.start), "h:mm a")}</span>
                </span>
              </button>
            ))}
            {!today.length && (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {loading ? tr("Loading...") : failed ? tr("Could not load the calendar") : tr("Nothing on this day")}
              </p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
