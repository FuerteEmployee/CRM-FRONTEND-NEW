/** When the reminders of one cart go out, for the examples on the settings screen.
 *  Same rules as the server (CRM-BACKEND src/services/cartReminders.js). Minutes
 *  are counted from midnight of the day the cart was left. */
export interface ReminderSettings { delay: number; days: number; perDay: number; gapHours: number; /** "HH:MM"; null = with a gap between messages */ times: string[] | null; firstNow: boolean }

const DAY = 1440;
/** Shiprocket tells the CRM about a cart about this long after it was left. */
const SHIPROCKET = 15;
const MOST = 200;

export const isNight = (minute: number) => minute % DAY < 9 * 60 || minute % DAY >= 21 * 60;

export const reminderPlan = (s: ReminderSettings, left: number): number[] => {
  const due = left + SHIPROCKET + s.delay;
  const end = due + s.days * DAY;
  const sent: number[] = [];
  const isFull = (day: number) => sent.filter((m) => Math.floor(m / DAY) === day).length >= s.perDay;

  if (!s.times) {
    for (let next = due; next < end && sent.length < MOST; ) {
      sent.push(next);
      const day = Math.floor(next / DAY);
      next = Math.max(next + s.gapHours * 60, isFull(day) ? (day + 1) * DAY : 0);
    }
    return sent;
  }
  const times = s.times.map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))).sort((a, b) => a - b);
  if (!times.length) return sent;
  // A chosen time right after the first message is left out.
  const gap = s.firstNow ? Math.min(60, ...times.map((t, i) => ((times[i + 1] ?? times[0] + DAY) - t) / 2)) : 0;
  if (s.firstNow && !isNight(due)) sent.push(due);
  for (let day = Math.floor(due / DAY); day * DAY < end && sent.length < MOST; day++) {
    for (const t of times) {
      const at = day * DAY + t;
      if (at >= due && at < end && !isFull(day) && (!sent.length || at >= sent[sent.length - 1] + gap)) sent.push(at);
    }
  }
  return sent;
};
