import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TablePagination, TableRow } from "@/components/ui/table";
import { SkeletonTableRows } from "@/components/ui/skeleton-table-rows";
import { SourceTag } from "@/components/SourceTag";
import { OrderPanel } from "@/components/online-orders/OrderPanel";
import { DeliveryBadge, deliveryLabel, label, money, payClass, selectClass, shipClass, shipState, when } from "@/components/online-orders/ui";
import { Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { salesOrderService } from "@/api/services/integration.service";
import { hasIntegrations, ORDERS_MODULE, sourceName } from "@/lib/salesOrders";
import { tr } from "@/lib/i18nText";

const PAGE_SIZE = 25;
const PAYMENT = ["paid", "pending", "partially_paid", "authorized", "refunded", "partially_refunded", "voided"];
const FULFILLMENT = ["unfulfilled", "partially_fulfilled", "fulfilled", "cancelled"];
const DELIVERY = ["tracking_added", "in_transit", "out_for_delivery", "delivered", "attempted_delivery", "not_delivered", "failure", "delayed"];

// Orders received from connected stores. Read-only: changes are made in the store.
const OnlineOrders = () => {
  const { user, canView } = usePermissions();
  const allowed = hasIntegrations(user) && canView(ORDERS_MODULE);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [source, setSource] = useState("");
  const [payment, setPayment] = useState("");
  const [fulfillment, setFulfillment] = useState("");
  const [delivery, setDelivery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => { setPage(1); }, [debounced, source, payment, fulfillment, delivery, from, to]);

  const params = {
    page, limit: PAGE_SIZE,
    ...(debounced && { search: debounced }), ...(source && { source }), ...(payment && { payment }), ...(fulfillment && { fulfillment }), ...(delivery && { delivery }),
    ...(from && { from: new Date(`${from}T00:00:00`).toISOString() }), ...(to && { to: new Date(`${to}T23:59:59.999`).toISOString() }),
  };
  const { data, isLoading, error, refetch } = useQuery<any>({
    queryKey: ["sales-orders", params],
    queryFn: () => salesOrderService.list(params),
    enabled: allowed,
    placeholderData: keepPreviousData,
    refetchInterval: debounced ? false : 30000, // a search reads many rows: not repeated by itself
  });

  if (!allowed) return <Navigate to="/admin/dashboard" replace />;
  const filtered = !!(debounced || source || payment || fulfillment || delivery || from || to);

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
                <Input className="h-9 w-[260px] max-w-full pl-9" placeholder={tr("Order no., name, phone, tracking no.")} value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <select aria-label={tr("Source")} className={selectClass} value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">{tr("All sources")}</option>{(data?.sources || []).map((s: string) => <option key={s} value={s}>{sourceName(s)}</option>)}
              </select>
              <select aria-label={tr("Payment")} className={selectClass} value={payment} onChange={(e) => setPayment(e.target.value)}>
                <option value="">{tr("All payments")}</option>{PAYMENT.map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
              <select aria-label={tr("Fulfillment")} className={selectClass} value={fulfillment} onChange={(e) => setFulfillment(e.target.value)}>
                <option value="">{tr("All fulfillment")}</option>{FULFILLMENT.map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
              <select aria-label={tr("Delivery status")} className={selectClass} value={delivery} onChange={(e) => setDelivery(e.target.value)}>
                <option value="">{tr("All deliveries")}</option>{DELIVERY.map((s) => <option key={s} value={s}>{deliveryLabel(s)}</option>)}
              </select>
              <Input aria-label={tr("From")} type="date" className="h-9 w-auto" value={from} onChange={(e) => setFrom(e.target.value)} />
              <Input aria-label={tr("To")} type="date" className="h-9 w-auto" value={to} onChange={(e) => setTo(e.target.value)} />
              {filtered && <Button size="sm" variant="ghost" onClick={() => { setSearch(""); setDebounced(""); setSource(""); setPayment(""); setFulfillment(""); setDelivery(""); setFrom(""); setTo(""); }}>{tr("Clear")}</Button>}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{tr("Order")}</TableHead><TableHead>{tr("Source")}</TableHead><TableHead>{tr("Date")}</TableHead><TableHead>{tr("Customer")}</TableHead><TableHead className="w-16 text-center">{tr("Items")}</TableHead>
                    <TableHead className="text-right">{tr("Total")}</TableHead><TableHead>{tr("Payment")}</TableHead><TableHead>{tr("Fulfillment")}</TableHead><TableHead>{tr("Delivery status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? <SkeletonTableRows colSpan={9} /> : error ? (
                    <TableEmpty colSpan={9}><span className="text-destructive">{(error as Error).message}</span> <Button size="sm" variant="outline" onClick={() => refetch()}>{tr("Try again")}</Button></TableEmpty>
                  ) : !data?.orders?.length ? (
                    <TableEmpty colSpan={9}>{filtered ? tr("No orders match these filters.") : tr("No orders yet. Connect your store in Setup > Settings > Integrations > Connected Apps.")}</TableEmpty>
                  ) : data.orders.map((o: any) => (
                    <TableRow key={o._id} className={`cursor-pointer ${o.cancelled_at ? "text-muted-foreground line-through decoration-muted-foreground/50" : ""}`} onClick={() => setOpenId(o._id)}>
                      <TableCell><button type="button" className="font-semibold text-primary hover:underline">{o.order_number || o.external_order_id}</button></TableCell>
                      <TableCell><SourceTag source={o.source_provider} /></TableCell>
                      <TableCell className="whitespace-nowrap">{when(o.external_created_at)}</TableCell>
                      <TableCell>{o.customer?.name || "-"}<span className="block text-xs text-muted-foreground">{o.customer?.phone || o.customer?.email}</span></TableCell>
                      <TableCell className="w-16 text-center">{(o.items || []).reduce((n: number, l: any) => n + (l.qty || 0), 0)}</TableCell>
                      <TableCell className="text-right font-medium whitespace-nowrap">{money(o.total, o.currency)}</TableCell>
                      <TableCell><Badge variant="outline" className={payClass(o.payment_status)}>{label(o.payment_status)}</Badge></TableCell>
                      <TableCell><Badge variant="outline" className={shipClass(shipState(o))}>{label(shipState(o))}</Badge></TableCell>
                      <TableCell><DeliveryBadge status={o.delivery_status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <TablePagination page={page} pageSize={PAGE_SIZE} total={data?.total || 0} onPageChange={setPage} />
            {data?.more && <p className="border-t px-4 py-2 text-xs text-muted-foreground">{tr("Showing the first 10,000. Use the search or filters to find the rest.")}</p>}
          </CardContent>
        </Card>
      </div>
      {openId && <OrderPanel id={openId} ids={(data?.orders || []).map((o: any) => o._id)} onOpen={setOpenId} onClose={() => setOpenId(null)} />}
    </DashboardLayout>
  );
};

export default OnlineOrders;
