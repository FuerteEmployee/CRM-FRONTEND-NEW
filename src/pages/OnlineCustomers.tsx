import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TablePagination, TableRow } from "@/components/ui/table";
import { SkeletonTableRows } from "@/components/ui/skeleton-table-rows";
import { SourceTag } from "@/components/SourceTag";
import { Loader2, Search, UserPlus } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { salesCustomerService } from "@/api/services/integration.service";
import { hasIntegrations, ORDERS_MODULE, sourceName } from "@/lib/salesOrders";
import { DeliveryBadge, label, money, payClass, selectClass, shipClass, shipState, when } from "@/components/online-orders/ui";
import { tr } from "@/lib/i18nText";

const PAGE_SIZE = 25;
const CHANNELS = [["whatsapp", "WhatsApp"], ["sms", "SMS"], ["email", "Email"]] as const;

/** The channels this shopper agreed to get marketing on. */
const Consent = ({ consent }: { consent?: Record<string, string> }) => {
  const yes = CHANNELS.filter(([k]) => consent?.[k] === "subscribed");
  return yes.length ? (
    <div className="flex flex-wrap gap-1">{yes.map(([k, name]) => <Badge key={k} variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">{name}</Badge>)}</div>
  ) : <span className="text-xs text-muted-foreground">{tr("Not given")}</span>;
};

const CustomerPanel = ({ id, onClose }: { id: string; onClose: () => void }) => {
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const { data: c, isLoading, error } = useQuery<any>({ queryKey: ["sales-customer", id], queryFn: () => salesCustomerService.getById(id) });
  const add = useMutation<any>({
    mutationFn: () => salesCustomerService.addToCustomers(id),
    onSuccess: (r) => {
      toast.success(r.created ? tr("Added to Customers") : tr("Already in Customers, now linked"));
      queryClient.invalidateQueries({ queryKey: ["sales-customer", id] });
      queryClient.invalidateQueries({ queryKey: ["sales-customers"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{c?.name || c?.email || c?.phone || tr("Customer")}</SheetTitle>
          <SheetDescription>{c ? `${tr("Customer since")} ${when(c.external_created_at)}` : ""}</SheetDescription>
        </SheetHeader>
        {isLoading ? <Loader2 className="h-5 w-5 animate-spin mx-auto mt-6" /> : error || !c ? <p className="text-sm text-destructive mt-4">{(error as Error)?.message}</p> : (
          <div className="space-y-5 mt-5">
            <div className="flex flex-wrap gap-2"><SourceTag source={c.source_provider} />{c.integration_id?.display_name && <Badge variant="outline">{c.integration_id.display_name}</Badge>}</div>
            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="font-semibold mb-1">{tr("Contact")}</p>
                {[c.phone, c.email].filter(Boolean).map((l: string) => <p key={l} className="text-muted-foreground break-all">{l}</p>)}
                {!c.phone && !c.email && <p className="text-muted-foreground">-</p>}
              </div>
              <div>
                <p className="font-semibold mb-1">{tr("Address")}</p>
                <p className="text-muted-foreground">{[c.address, c.city, c.state, c.zip, c.country].filter(Boolean).join(", ") || "-"}</p>
              </div>
              <div><p className="font-semibold mb-1">{tr("Total orders")}</p><p className="text-muted-foreground">{c.orders_count}</p></div>
              <div><p className="font-semibold mb-1">{tr("Total spent")}</p><p className="text-muted-foreground">{money(c.total_spent, c.currency)}</p></div>
              <div className="sm:col-span-2"><p className="font-semibold mb-1">{tr("Agreed to marketing on")}</p><Consent consent={c.consent} /></div>
            </div>

            <div className="rounded-lg border p-3 text-sm">
              {c.client_id ? (
                <p>{tr("In Customers as")} <Link className="font-semibold text-primary hover:underline" to={`/admin/customers/${c.client_id._id}`}>{c.client_id.company}</Link></p>
              ) : can("Customers", "Create") ? (
                <>
                  <Button size="sm" disabled={add.isPending} onClick={() => add.mutate()}>{add.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <UserPlus className="h-4 w-4 mr-2" />}{tr("Add to Customers")}</Button>
                  <p className="text-xs text-muted-foreground mt-2">{tr("Needed only to make an invoice or quotation. WhatsApp campaigns sent to Customers will then include this person.")}</p>
                </>
              ) : <p className="text-muted-foreground">{tr("Not in Customers")}</p>}
            </div>

            <div>
              <p className="font-semibold text-sm mb-2">{tr("Orders")}</p>
              {!c.orders.length ? <p className="text-sm text-muted-foreground">{tr("No orders of this customer are in the CRM.")}</p> : (
                <div className="border rounded-md divide-y">
                  {c.orders.map((o: any) => (
                    <div key={o._id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                      <div><p className="font-semibold">{o.order_number || o.external_order_id}</p><p className="text-xs text-muted-foreground">{when(o.external_created_at)}</p></div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className={payClass(o.payment_status)}>{label(o.payment_status)}</Badge>
                        <Badge variant="outline" className={shipClass(shipState(o))}>{label(shipState(o))}</Badge>
                        <DeliveryBadge status={o.delivery_status} />
                        <span className="font-medium">{money(o.total, o.currency)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

// Shoppers of connected stores. Kept apart from Customers (see SalesCustomer.js).
const OnlineCustomers = () => {
  const { user, canView } = usePermissions();
  const allowed = hasIntegrations(user) && canView(ORDERS_MODULE);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [source, setSource] = useState("");
  const [consent, setConsent] = useState("");
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => { setPage(1); }, [debounced, source, consent, sort]);

  const params = { page, limit: PAGE_SIZE, sort, ...(debounced && { search: debounced }), ...(source && { source }), ...(consent && { consent }) };
  const { data, isLoading, error, refetch } = useQuery<any>({
    queryKey: ["sales-customers", params],
    queryFn: () => salesCustomerService.list(params),
    enabled: allowed,
    placeholderData: keepPreviousData,
    refetchInterval: debounced ? false : 30000, // a search reads many rows: not repeated by itself
  });

  if (!allowed) return <Navigate to="/admin/dashboard" replace />;
  const filtered = !!(debounced || source || consent);

  return (
    <DashboardLayout>
      <div className="space-y-6 pb-10">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{tr("Online Customers")}</h1>
          <p className="text-sm text-muted-foreground">{tr("People from your connected online stores. New ones appear by themselves.")}</p>
        </div>
        <Card className="overflow-hidden">
          <CardHeader className="border-b p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input className="h-9 w-[260px] max-w-full pl-9" placeholder={tr("Name, phone, email, city")} value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <select aria-label={tr("Source")} className={selectClass} value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">{tr("All sources")}</option>{(data?.sources || []).map((s: string) => <option key={s} value={s}>{sourceName(s)}</option>)}
              </select>
              <select aria-label={tr("Agreed to marketing on")} className={selectClass} value={consent} onChange={(e) => setConsent(e.target.value)}>
                <option value="">{tr("Marketing: everyone")}</option>{CHANNELS.map(([k, name]) => <option key={k} value={k}>{tr("Agreed")}: {name}</option>)}
              </select>
              <select aria-label={tr("Sort by")} className={selectClass} value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="recent">{tr("Newest first")}</option><option value="spent">{tr("Highest spending")}</option><option value="orders">{tr("Most orders")}</option>
              </select>
              {filtered && <Button size="sm" variant="ghost" onClick={() => { setSearch(""); setDebounced(""); setSource(""); setConsent(""); }}>{tr("Clear")}</Button>}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{tr("Customer")}</TableHead><TableHead>{tr("Source")}</TableHead><TableHead>{tr("Phone")}</TableHead><TableHead>{tr("City")}</TableHead>
                    <TableHead className="text-right">{tr("Orders")}</TableHead><TableHead className="text-right">{tr("Total spent")}</TableHead><TableHead>{tr("Agreed to marketing on")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? <SkeletonTableRows colSpan={7} /> : error ? (
                    <TableEmpty colSpan={7}><span className="text-destructive">{(error as Error).message}</span> <Button size="sm" variant="outline" onClick={() => refetch()}>{tr("Try again")}</Button></TableEmpty>
                  ) : !data?.customers?.length ? (
                    <TableEmpty colSpan={7}>{filtered ? tr("No customers match these filters.") : tr("No customers yet. They come in within 15 minutes, or press Sync now in Connected Apps. The store's app needs the read_customers permission.")}</TableEmpty>
                  ) : data.customers.map((c: any) => (
                    <TableRow key={c._id} className="cursor-pointer" onClick={() => setOpenId(c._id)}>
                      <TableCell><button type="button" className="font-semibold text-primary hover:underline">{c.name || c.email || c.phone || "-"}</button><span className="block text-xs text-muted-foreground">{c.name ? c.email : ""}</span></TableCell>
                      <TableCell><SourceTag source={c.source_provider} /></TableCell>
                      <TableCell className="whitespace-nowrap">{c.phone || "-"}</TableCell>
                      <TableCell>{c.city || "-"}</TableCell>
                      <TableCell className="text-right">{c.orders_count}</TableCell>
                      <TableCell className="text-right font-medium whitespace-nowrap">{money(c.total_spent, c.currency)}</TableCell>
                      <TableCell><Consent consent={c.consent} /></TableCell>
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
      {openId && <CustomerPanel id={openId} onClose={() => setOpenId(null)} />}
    </DashboardLayout>
  );
};

export default OnlineCustomers;
