import { Badge } from "@/components/ui/badge";
import { tr } from "@/lib/i18nText";

// Shared by Online Orders and Online Customers: labels, colours, money, dates.
const GOOD = "bg-emerald-50 text-emerald-700 border-emerald-200";
const WAIT = "bg-amber-50 text-amber-700 border-amber-200";
const BAD = "bg-red-50 text-red-700 border-red-200";
const MOVING = "bg-sky-50 text-sky-700 border-sky-200";
const QUIET = "bg-slate-50 text-slate-700 border-slate-200";

export const label = (s?: string) => (s === "pending" ? tr("Payment pending") : s ? tr(s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ")) : "-");
export const payClass = (s: string) => (s === "paid" ? GOOD : ["refunded", "voided"].includes(s) ? BAD : WAIT);
export const shipState = (o: any) => (o.cancelled_at ? "cancelled" : o.fulfillment_status);
export const shipClass = (s: string) => (s === "fulfilled" ? GOOD : s === "cancelled" ? BAD : WAIT);
const FAILED = ["attempted_delivery", "not_delivered", "failure"];
const deliveryClass = (s: string) => (["delivered", "picked_up"].includes(s) ? GOOD : FAILED.includes(s) ? BAD : ["in_transit", "out_for_delivery", "carrier_picked_up"].includes(s) ? MOVING : s === "delayed" ? WAIT : QUIET);
export const deliveryLabel = (s: string) => (s === "failure" ? tr("Failed delivery") : label(s));
/** Where the parcel is, like Shopify's own "Delivery status". */
export const DeliveryBadge = ({ status }: { status?: string }) =>
  status ? <Badge variant="outline" className={`whitespace-nowrap ${deliveryClass(status)}`}>{deliveryLabel(status)}</Badge> : null;
/** Links come from outside, so only real web addresses are made clickable. */
export const webUrl = (u?: string) => (/^https?:\/\//i.test(u || "") ? u : undefined);
export const when = (v?: string) => (v ? new Date(v).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "-");
export const money = (n: number, currency?: string) => {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: currency || "INR" }).format(n || 0);
  } catch {
    return `${currency} ${(n || 0).toFixed(2)}`;
  }
};
export const selectClass = "h-9 rounded-md border border-input bg-background px-2 text-sm";
