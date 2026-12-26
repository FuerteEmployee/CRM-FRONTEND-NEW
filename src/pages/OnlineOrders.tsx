import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TablePagination, TableRow } from "@/components/ui/table";
import { SkeletonTableRows } from "@/components/ui/skeleton-table-rows";
import { Loader2, Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { salesOrderService } from "@/api/services/integration.service";
import { hasIntegrations, ORDERS_MODULE } from "@/lib/salesOrders";
import { tr } from "@/lib/i18nText";

const PAGE_SIZE = 25;
const PAYMENT = ["paid", "pending", "partially_paid", "authorized", "refunded", "partially_refunded", "voided"];
const FULFILLMENT = ["unfulfilled", "partially_fulfilled", "fulfilled", "cancelled"];
const GOOD = "bg-emerald-50 text-emerald-700 border-emerald-200";
const WAIT = "bg-amber-50 text-amber-700 border-amber-200";
const BAD = "bg-red-50 text-red-700 border-red-200";

const label = (s?: string) => (s ? tr(s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ")) : "-");
const payClass = (s: string) => (s === "paid" ? GOOD : ["refunded", "voided"].includes(s) ? BAD : WAIT);
const shipState = (o: any) => (o.cancelled_at ? "cancelled" : o.fulfillment_status);
const shipClass = (s: string) => (s === "fulfilled" ? GOOD : s === "cancelled" ? BAD : WAIT);
const when = (v?: string) => (v ? new Date(v).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "-");
export const money = (n: number, currency?: string) => {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: currency || "INR" }).format(n || 0);
  } catch {
    return `${currency} ${(n || 0).toFixed(2)}`;
  }
};
const selectClass = "h-9 rounded-md border border-input bg-background px-2 text-sm";

const Address = ({ title, a }: { title: string; a: any }) => (
  <div className="text-sm">
    <p className="font-semibold mb-1">{title}</p>
    {a ? [a.name, a.address1, a.address2, [a.city, a.province, a.zip].filter(Boolean).join(", "), a.country, a.phone].filter(Boolean).map((l: string, i: number) => <p key={i} className="text-muted-foreground">{l}</p>) : <p className="text-muted-foreground">-</p>}
  </div>
);

const OrderDialog = ({ id, onClose }: { id: string; onClose: () => void }) => {
  const { data: o, isLoading, error } = useQuery<any>({ queryKey: ["sales-order", id], queryFn: () => salesOrderService.getById(id) });
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-[760px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{o ? `${tr("Order")} ${o.order_number}` : tr("Order")}</DialogTitle>
          <DialogDescription>{o ? `${when(o.external_created_at)} · ${o.integration_id?.display_name || o.source_provider}` : ""}</DialogDescription>
        </DialogHeader>
        {isLoading ? <Loader2 className="h-5 w-5 animate-spin mx-auto" /> : error || !o ? <p className="text-sm text-destructive">{(error as Error)?.message}</p> : (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className={payClass(o.payment_status)}>{label(o.payment_status)}</Badge>
              <Badge variant="outline" className={shipClass(shipState(o))}>{label(shipState(o))}</Badge>
            </div>
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="text-sm"><p className="font-semibold mb-1">{tr("Customer")}</p>{[o.customer?.name, o.customer?.phone, o.customer?.email].filter(Boolean).map((l: string) => <p key={l} className="text-muted-foreground break-all">{l}</p>)}</div>
              <Address title={tr("Ship to")} a={o.shipping_address} />
              <Address title={tr("Bill to")} a={o.billing_address} />
            </div>
            <div className="overflow-x-auto border rounded-md">
              <Table>
                <TableHeader><TableRow><TableHead>{tr("Item")}</TableHead><TableHead className="text-right">{tr("Qty")}</TableHead><TableHead className="text-right">{tr("Rate")}</TableHead><TableHead className="text-right">{tr("Amount")}</TableHead></TableRow></TableHeader>
                <TableBody>
                  {o.items.map((l: any, i: number) => (
                    <TableRow key={i}>
                      <TableCell>{l.title}<span className="block text-xs text-muted-foreground">{[l.variant, l.sku].filter(Boolean).join(" · ")}</span></TableCell>
                      <TableCell className="text-right">{l.qty}</TableCell>
                      <TableCell className="text-right">{money(l.rate, o.currency)}</TableCell>
                      <TableCell className="text-right">{money(l.amount, o.currency)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="ml-auto max-w-[280px] text-sm space-y-1">
              {[["Subtotal", o.subtotal], ["Discount", o.total_discount], ["Shipping", o.total_shipping], ["Tax", o.total_tax]].map(([k, v]) => (
                <div key={k as string} className="flex justify-between text-muted-foreground"><span>{tr(k as string)}</span><span>{money(v as number, o.currency)}</span></div>
              ))}
              <div className="flex justify-between font-bold border-t pt-1"><span>{tr("Total")}</span><span>{money(o.total, o.currency)}</span></div>
            </div>
            {o.note && <p className="text-sm"><b>{tr("Note")}:</b> {o.note}</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

// Orders received from connected stores. Read-only: changes are made in the store.
const OnlineOrders = () => {
  const { user, canView } = usePermissions();
  const allowed = hasIntegrations(user) && canView(ORDERS_MODULE);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [payment, setPayment] = useState("");
  const [fulfillment, setFulfillment] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => { setPage(1); }, [debounced, payment, fulfillment, from, to]);

  const params = {
    page, limit: PAGE_SIZE,
    ...(debounced && { search: debounced }), ...(payment && { payment }), ...(fulfillment && { fulfillment }),
    ...(from && { from: new Date(`${from}T00:00:00`).toISOString() }), ...(to && { to: new Date(`${to}T23:59:59.999`).toISOString() }),
  };
  const { data, isLoading, error, refetch } = useQuery<any>({
    queryKey: ["sales-orders", params],
    queryFn: () => salesOrderService.list(params),
    enabled: allowed,
    placeholderData: keepPreviousData,
    refetchInterval: 30000,
  });

  if (!allowed) return <Navigate to="/admin/dashboard" replace />;
  const filtered = !!(debounced || payment || fulfillment || from || to);

  return (
    <DashboardLayout>
      <div className="space-y-6 pb-10">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{tr("Online Orders")}</h1>
          <p className="text-sm text-muted-foreground">{tr("Orders from your connected online stores. New ones appear by themselves.")}</p>
        </div>
        <Card className="overflow-hidden">
          <CardHeader className="border-b p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input className="h-9 w-[260px] max-w-full pl-9" placeholder={tr("Order no., name, phone, email")} value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <select aria-label={tr("Payment")} className={selectClass} value={payment} onChange={(e) => setPayment(e.target.value)}>
                <option value="">{tr("All payments")}</option>{PAYMENT.map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
              <select aria-label={tr("Delivery")} className={selectClass} value={fulfillment} onChange={(e) => setFulfillment(e.target.value)}>
                <option value="">{tr("All deliveries")}</option>{FULFILLMENT.map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
              <Input aria-label={tr("From")} type="date" className="h-9 w-auto" value={from} onChange={(e) => setFrom(e.target.value)} />
              <Input aria-label={tr("To")} type="date" className="h-9 w-auto" value={to} onChange={(e) => setTo(e.target.value)} />
              {filtered && <Button size="sm" variant="ghost" onClick={() => { setSearch(""); setDebounced(""); setPayment(""); setFulfillment(""); setFrom(""); setTo(""); }}>{tr("Clear")}</Button>}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{tr("Order")}</TableHead><TableHead>{tr("Date")}</TableHead><TableHead>{tr("Customer")}</TableHead><TableHead>{tr("Items")}</TableHead>
                    <TableHead className="text-right">{tr("Total")}</TableHead><TableHead>{tr("Payment")}</TableHead><TableHead>{tr("Delivery")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? <SkeletonTableRows colSpan={7} /> : error ? (
                    <TableEmpty colSpan={7}><span className="text-destructive">{(error as Error).message}</span> <Button size="sm" variant="outline" onClick={() => refetch()}>{tr("Try again")}</Button></TableEmpty>
                  ) : !data?.orders?.length ? (
                    <TableEmpty colSpan={7}>{filtered ? tr("No orders match these filters.") : tr("No orders yet. Connect your store in Setup > Settings > Integrations > Connected Apps.")}</TableEmpty>
                  ) : data.orders.map((o: any) => (
                    <TableRow key={o._id} className="cursor-pointer" onClick={() => setOpenId(o._id)}>
                      <TableCell><button type="button" className="font-semibold text-primary hover:underline">{o.order_number || o.external_order_id}</button></TableCell>
                      <TableCell className="whitespace-nowrap">{when(o.external_created_at)}</TableCell>
                      <TableCell>{o.customer?.name || "-"}<span className="block text-xs text-muted-foreground">{o.customer?.phone || o.customer?.email}</span></TableCell>
                      <TableCell>{(o.items || []).reduce((n: number, l: any) => n + (l.qty || 0), 0)}</TableCell>
                      <TableCell className="text-right font-medium whitespace-nowrap">{money(o.total, o.currency)}</TableCell>
                      <TableCell><Badge variant="outline" className={payClass(o.payment_status)}>{label(o.payment_status)}</Badge></TableCell>
                      <TableCell><Badge variant="outline" className={shipClass(shipState(o))}>{label(shipState(o))}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <TablePagination page={page} pageSize={PAGE_SIZE} total={data?.total || 0} onPageChange={setPage} />
          </CardContent>
        </Card>
      </div>
      {openId && <OrderDialog id={openId} onClose={() => setOpenId(null)} />}
    </DashboardLayout>
  );
};

export default OnlineOrders;
