import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SourceTag } from "@/components/SourceTag";
import { ChevronDown, ChevronUp, Clock, CreditCard, ImageOff, Loader2, Mail, PackageCheck, PackageOpen, Phone, ShoppingCart, Truck } from "lucide-react";
import { salesOrderService } from "@/api/services/integration.service";
import { AUTO_MESSAGES, sourceName } from "@/lib/salesOrders";
import { DeliveryBadge, label, money, payClass, shipClass, shipState, webUrl, when } from "./ui";
import { tr } from "@/lib/i18nText";

const day = (v?: string) => (v ? new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "");
const time = (v?: string) => (v ? new Date(v).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "");
const pieces = (n: number) => `${n} ${n === 1 ? tr("item") : tr("items")}`;
const addressLines = (a: any): string[] => (a ? [a.name, a.address1, a.address2, [a.zip, a.city, a.province].filter(Boolean).join(" "), a.country, a.phone].filter(Boolean) : []);

const Section = ({ icon, title, note, children }: { icon: ReactNode; title: string; note?: string; children: ReactNode }) => (
  <section>
    <h3 className="flex items-center gap-2 font-semibold mb-2">
      <span className="grid h-8 w-8 place-items-center rounded-md bg-muted">{icon}</span>{title}{note && <span className="font-normal text-sm">{note}</span>}
    </h3>
    <div className="rounded-xl border bg-card p-4 shadow-sm text-sm">{children}</div>
  </section>
);

const ItemLine = ({ item, qty, image, currency }: { item: any; qty: number; image?: string; currency: string }) => (
  <div className="flex flex-wrap items-center justify-end gap-3 py-3 first:pt-0 last:pb-0 sm:flex-nowrap">
    {webUrl(image) ? <img src={image} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-md border object-cover" /> : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-md border bg-muted"><ImageOff className="h-4 w-4 text-muted-foreground" /></span>}
    <div className="min-w-0 flex-1 basis-[calc(100%-4rem)] sm:basis-0">
      <p className="font-medium break-words">{item.title}</p>
      <p className="text-xs text-muted-foreground">{item.variant && <span className="rounded bg-muted px-1.5 py-0.5 mr-2">{item.variant}</span>}{item.sku}</p>
    </div>
    <span className="whitespace-nowrap text-muted-foreground">{money(item.rate, currency)} × {qty}</span>
    <span className="w-24 text-right whitespace-nowrap">{money(item.rate * qty, currency)}</span>
  </div>
);

const Side = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="py-4 first:pt-0 text-sm"><p className="font-semibold mb-2">{title}</p>{children}</div>
);

/** One order, laid out like the order page in Shopify's admin. The saved order
 *  shows at once; pictures, payments and the timeline come live from the store. */
export const OrderPanel = ({ id, ids = [], onOpen, onClose }: { id: string; ids?: string[]; onOpen?: (id: string) => void; onClose: () => void }) => {
  const [allExtra, setAllExtra] = useState(false);
  const { data: o, isLoading, error } = useQuery<any>({ queryKey: ["sales-order", id], queryFn: () => salesOrderService.getById(id) });
  const live = useQuery<any>({ queryKey: ["sales-order-details", id], queryFn: () => salesOrderService.details(id), retry: false, staleTime: 30000 });
  const d = live.data;
  const at = ids.indexOf(id);
  const step = (n: number) => { const next = ids[at + n]; if (next) onOpen?.(next); };

  const body = () => {
    const c = o.currency;
    const now = { ...o, ...(d && { payment_status: d.payment_status || o.payment_status, fulfillment_status: d.fulfillment_status || o.fulfillment_status }) };
    const find = (key: string) => o.items.find((l: any) => l.external_id === key);
    // Quantities in shipments; whatever is left is shown as not sent.
    const sent: Record<string, number> = {};
    d?.shipments.forEach((s: any) => s.items.forEach((l: any) => { sent[l.id] = (sent[l.id] || 0) + l.qty; }));
    const rest = o.items.map((l: any) => ({ l, qty: (o.cancelled_at || !d ? l.qty : d.items[l.external_id]?.qty ?? l.qty) - (sent[l.external_id] || 0) })).filter((r: any) => r.qty > 0);
    const count = d ? Object.values<any>(d.items).reduce((n, l) => n + l.qty, 0) : o.items.reduce((n: number, l: any) => n + l.qty, 0);
    const taxText = d?.taxes.map((t: any) => `${t.title} ${t.rate}%`).join(", ");
    const sums: [string, string, ReactNode][] = [
      ["Subtotal", pieces(count), money(d ? d.subtotal : o.subtotal, c)],
      ...((d ? d.discount : o.total_discount) > 0 ? [["Discount", "", `-${money(d ? d.discount : o.total_discount, c)}`] as [string, string, ReactNode]] : []),
      ["Shipping", d?.shipping_method || "", money(d ? d.shipping : o.total_shipping, c)],
      ["Taxes", taxText || "", d?.taxes_included ? `${money(d.tax, c)} (${tr("Included")})` : money(d ? d.tax : o.total_tax, c)],
    ];
    const ship = addressLines(o.shipping_address);
    const bill = addressLines(o.billing_address);
    const sameAddress = ship.join("|") === bill.join("|");
    const extra = d?.extra || [];
    const days: Record<string, any[]> = {};
    (d?.timeline || []).forEach((e: any) => { (days[day(e.at)] ||= []).push(e); });

    return (
      <>
        <div className="flex flex-wrap items-center gap-2 pr-8">
          <SheetTitle className="text-2xl !text-foreground">{o.order_number || o.external_order_id}</SheetTitle>
          <Badge variant="outline" className={payClass(now.payment_status)}>{label(now.payment_status)}</Badge>
          <Badge variant="outline" className={shipClass(shipState(now))}>{label(shipState(now))}</Badge>
          <SourceTag source={o.source_provider} />
          {ids.length > 1 && (
            <div className="ml-auto flex">
              <Button size="icon" variant="outline" className="h-8 w-8 rounded-r-none" aria-label={tr("Previous order")} disabled={at <= 0} onClick={() => step(-1)}><ChevronUp className="h-4 w-4" /></Button>
              <Button size="icon" variant="outline" className="h-8 w-8 rounded-l-none border-l-0" aria-label={tr("Next order")} disabled={at < 0 || at >= ids.length - 1} onClick={() => step(1)}><ChevronDown className="h-4 w-4" /></Button>
            </div>
          )}
        </div>
        <SheetDescription className="mt-1">{day(o.external_created_at)}, {time(o.external_created_at)} · {o.channel || o.integration_id?.display_name || sourceName(o.source_provider)}</SheetDescription>
        {live.error && <p role="alert" className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">{tr("Live details could not be loaded from the store. Showing the saved order.")} {(live.error as Error).message}</p>}

        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="space-y-6 min-w-0">
            {o.cancelled_at && <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{tr("Cancelled on")} {when(o.cancelled_at)}{d?.cancel_reason ? ` · ${label(d.cancel_reason)}` : ""}</p>}

            {(d?.shipments || []).map((s: any) => (
              <Section key={s.name} icon={<PackageCheck className="h-4 w-4" />} title={tr("Fulfilled")} note={s.name}>
                <DeliveryBadge status={s.status} />
                <p className="mt-2 flex items-center gap-2 text-muted-foreground"><PackageCheck className="h-4 w-4" />{day(s.created_at)}</p>
                {s.tracking.map((t: any, i: number) => (
                  <p key={i} className="mt-1 flex items-center gap-2 text-muted-foreground"><Truck className="h-4 w-4 shrink-0" /><span className="break-all">{t.company} {tr("tracking")}: {webUrl(t.url) ? <a className="underline text-foreground" href={webUrl(t.url)} target="_blank" rel="noopener noreferrer">{t.number || tr("Track parcel")}</a> : t.number}</span></p>
                ))}
                {s.delivered_at ? <p className="mt-1 text-muted-foreground">{tr("Delivered on")} {when(s.delivered_at)}</p> : s.estimated_at && <p className="mt-1 text-muted-foreground">{tr("Expected by")} {day(s.estimated_at)}</p>}
                <div className="mt-3 border-t pt-3 divide-y">{s.items.map((l: any) => find(l.id) && <ItemLine key={l.id} item={find(l.id)} qty={l.qty} image={d.items[l.id]?.image} currency={c} />)}</div>
              </Section>
            ))}

            {live.isLoading ? <Loader2 className="h-5 w-5 animate-spin mx-auto" /> : rest.length > 0 && (
              <Section icon={<PackageOpen className="h-4 w-4" />} title={o.cancelled_at ? tr("Cancelled items") : d ? tr("Unfulfilled") : tr("Items")}>
                {!d && <div className="mb-3 flex flex-wrap gap-2 text-muted-foreground"><DeliveryBadge status={o.delivery_status} />{(o.tracking || []).map((t: any, i: number) => <span key={i}>{t.company} {t.number}</span>)}</div>}
                <div className="divide-y">{rest.map(({ l, qty }: any) => <ItemLine key={l.external_id} item={l} qty={qty} image={d?.items[l.external_id]?.image} currency={c} />)}</div>
              </Section>
            )}

            <Section icon={now.payment_status === "paid" ? <CreditCard className="h-4 w-4" /> : <Clock className="h-4 w-4" />} title={label(now.payment_status)}>
              {d?.payment_methods.length > 0 && <p className="mb-3 rounded-md bg-muted p-2">{tr("Payment method")}: <b>{d.payment_methods.join(", ")}</b></p>}
              <div className="space-y-2">
                {sums.map(([k, note, v]) => <div key={k} className="flex gap-3"><span className="w-20 shrink-0">{tr(k)}</span><span className="flex-1 text-muted-foreground">{note}</span><span className="whitespace-nowrap">{v}</span></div>)}
                <div className="flex justify-between font-bold"><span>{tr("Total")}</span><span>{money(d ? d.total : o.total, c)}</span></div>
                {d && (
                  <div className="border-t pt-2 space-y-2 text-muted-foreground">
                    <div className="flex justify-between"><span>{tr("Paid")}</span><span>{money(d.paid, c)}</span></div>
                    {d.refunded > 0 && <div className="flex justify-between"><span>{tr("Refunded")}</span><span>-{money(d.refunded, c)}</span></div>}
                    <div className="flex justify-between text-foreground font-medium"><span>{tr("Balance")}</span><span>{money(d.balance, c)}</span></div>
                  </div>
                )}
              </div>
            </Section>

            {d?.timeline.length > 0 && (
              <section>
                <h3 className="font-semibold mb-3">{tr("Timeline")}</h3>
                {Object.entries(days).map(([date, list]) => (
                  <div key={date} className="mb-4 text-sm">
                    <p className="mb-2 pl-6 text-muted-foreground">{date}</p>
                    <ol className="border-l ml-1.5 space-y-3">
                      {list.map((e, i) => <li key={i} className="relative pl-5 flex justify-between gap-3"><span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-sm bg-foreground ring-2 ring-background" /><span className="min-w-0 break-words">{e.text}</span><span className="whitespace-nowrap text-muted-foreground">{time(e.at)}</span></li>)}
                    </ol>
                  </div>
                ))}
              </section>
            )}
          </div>

          <aside className="divide-y lg:border-l lg:pl-5 min-w-0">
            <Side title={o.customer?.name || tr("Customer")}>
              <div className="space-y-2 text-muted-foreground">
                {o.customer_orders ? <p className="flex items-center gap-2"><ShoppingCart className="h-4 w-4" />{o.customer_orders} {o.customer_orders === 1 ? tr("order") : tr("orders")}</p> : null}
                {o.customer?.phone && <a className="flex items-center gap-2 hover:underline" href={`tel:${o.customer.phone}`}><Phone className="h-4 w-4 shrink-0" />{o.customer.phone}</a>}
                {o.customer?.email && <a className="flex items-center gap-2 hover:underline break-all" href={`mailto:${o.customer.email}`}><Mail className="h-4 w-4 shrink-0" />{o.customer.email}</a>}
              </div>
            </Side>
            {o.auto_messages && Object.keys(o.auto_messages).length > 0 && (
              <Side title={tr("WhatsApp messages")}>{Object.entries<any>(o.auto_messages).map(([k, m]) => (
                <p key={k} className="text-muted-foreground break-words">{tr(AUTO_MESSAGES[k] || k)}: {m.status === "sent" ? `${tr("Sent")} · ${when(m.at)}` : m.status === "sending" ? tr("Sending") : <span className="text-red-600">{tr("Not sent")}{m.error ? `: ${m.error}` : ""}</span>}</p>
              ))}</Side>
            )}
            <Side title={tr("Notes")}><p className="text-muted-foreground whitespace-pre-wrap break-words">{o.note || tr("No notes")}</p></Side>
            <Side title={sameAddress ? tr("Shipping and billing address") : tr("Shipping address")}>{ship.length ? ship.map((l, i) => <p key={i} className="text-muted-foreground break-words">{l}</p>) : <p className="text-muted-foreground">-</p>}</Side>
            {!sameAddress && <Side title={tr("Billing address")}>{bill.length ? bill.map((l, i) => <p key={i} className="text-muted-foreground break-words">{l}</p>) : <p className="text-muted-foreground">-</p>}</Side>}
            {extra.length > 0 && (
              <Side title={tr("Additional details")}>
                <dl className="space-y-2">{(allExtra ? extra : extra.slice(0, 4)).map((a: any, i: number) => <div key={i}><dt>{a.key}</dt><dd className={`text-muted-foreground break-all ${allExtra ? "" : "line-clamp-3"}`}>{a.value}</dd></div>)}</dl>
                <Button size="sm" variant="link" className="h-auto p-0 mt-2" onClick={() => setAllExtra(!allExtra)}>{allExtra ? tr("Show less") : tr("Show more")}</Button>
              </Side>
            )}
            <Side title={tr("Channel information")}>
              <dl className="space-y-2">
                {[[tr("Channel"), o.channel], [tr("Store"), o.integration_id?.display_name], [tr("Confirmation number"), d?.confirmation], [tr("Order ID"), o.external_order_id]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-muted-foreground">{k}</dt><dd className="break-all">{v}</dd></div>)}
              </dl>
            </Side>
            {d?.tags.length > 0 && <Side title={tr("Tags")}><div className="flex flex-wrap gap-1">{d.tags.map((t: string) => <Badge key={t} variant="secondary">{t}</Badge>)}</div></Side>}
          </aside>
        </div>
      </>
    );
  };

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full sm:max-w-5xl overflow-y-auto">
        {o && !error ? body() : (
          <>
            <SheetTitle>{tr("Order")}</SheetTitle>
            <SheetDescription className="sr-only">{tr("Order")}</SheetDescription>
            {isLoading ? <Loader2 className="h-5 w-5 animate-spin mx-auto mt-6" /> : <p className="text-sm text-destructive mt-4">{(error as Error)?.message}</p>}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};
