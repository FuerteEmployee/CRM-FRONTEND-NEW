import { Badge } from "@/components/ui/badge";
import { sourceName } from "@/lib/salesOrders";

// Which store an online order or customer came from.
const COLORS: Record<string, string> = {
  shopify: "bg-lime-50 text-lime-800 border-lime-300",
  amazon: "bg-orange-50 text-orange-800 border-orange-300",
  woocommerce: "bg-purple-50 text-purple-800 border-purple-300",
};

export const SourceTag = ({ source }: { source?: string }) =>
  source ? <Badge variant="outline" className={COLORS[source] || "bg-slate-50 text-slate-700 border-slate-300"}>{sourceName(source)}</Badge> : null;
