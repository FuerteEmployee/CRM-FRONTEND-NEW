// Day separators in a chat (like WhatsApp): "Today", "Yesterday", the weekday
// within the last week, else the date in the CRM's date format. Days follow the
// company time zone (Setup > Settings > Localization), or the computer's own.
import { formatDate, getDateFormatConfig } from "@/lib/dateFormat";

const zone = () => getDateFormatConfig().timeZone || undefined;

/** "2026-12-08" — the calendar day of a moment, in the company time zone. */
export const dayKey = (value: string | Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: zone(), year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));

const dayNumber = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};

/** Text of the pill shown above the first message of a day. */
export const dayLabel = (value: string | Date, now: Date = new Date()): string => {
  const d = new Date(value);
  if (isNaN(d.getTime())) return "";
  const ago = dayNumber(dayKey(now)) - dayNumber(dayKey(d));
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  if (ago > 1 && ago < 7) return new Intl.DateTimeFormat("en-US", { timeZone: zone(), weekday: "long" }).format(d);
  return formatDate(d.toISOString());
};
