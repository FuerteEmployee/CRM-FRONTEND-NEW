import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Ban, Bike, CheckCircle2, Copy, Loader2, PackageCheck, RefreshCw, Send, ShoppingBag, ShoppingCart, Truck } from "lucide-react";
import { whatsappCampaignService } from "@/api/services/whatsappCampaign.service";
import { useToast } from "@/hooks/use-toast";
import { usePermissions } from "@/hooks/usePermissions";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AUTO_MESSAGES } from "@/lib/salesOrders";
import { PhonePreview, type TemplateButton } from "./PhonePreview";
import { EMPTY_DRAFT, TemplateEditor, type TemplateDraft } from "./TemplateEditor";
import { tr } from "@/lib/i18nText";

interface Rule { on: boolean; template: string; language: string; fields: string[]; delay_minutes?: number }
interface Store { _id: string; name: string; provider: string; rules: Record<string, Rule | undefined>; error: string; sample: Record<string, string> }
interface Template { name: string; label: string; language: string; status: string; body: string; headerFormat?: string | null; headerText?: string; footer?: string; buttons?: TemplateButton[]; variables: number; series?: boolean; problem: string }
interface Data { connected: boolean; live: boolean; triggers: string[]; fields: Record<string, string[]>; delays: number[]; stores: Store[]; templates: Template[]; counts: Record<string, Record<string, number>> }

/** What each message is for, and a ready text that can be sent to Meta as it is. */
const INFO: Record<string, { icon: typeof Truck; hint: string; body: string; fields: string[]; category?: string; footer?: string }> = {
  cart_reminder: { icon: ShoppingCart, hint: "Sent when someone enters their number at checkout but leaves without ordering", category: "MARKETING", footer: "Reply STOP to opt out", fields: ["first_name", "items", "cart_link"], body: "🛒 *Your cart is waiting!*\n\nHi {{1}} 👋\nYou left *{{2}}* in your cart.\n\n👉 *Complete your order:* {{3}}\n\n💬 Need help? Just reply to this message." },
  order_placed: { icon: ShoppingBag, hint: "Sent when a new order comes in", fields: ["first_name", "order_number", "items", "total"], body: "🎉 *Order Confirmed!*\n\nHi {{1}} 👋\nThank you for shopping with us 💖\n\n🧾 *Order ID:* {{2}}\n🛍️ *Items:* {{3}}\n💰 *Order Total:* {{4}}\n\n📦 We will message you as soon as your order is shipped." },
  shipped: { icon: Truck, hint: "Sent when the parcel gets a tracking number", fields: ["first_name", "order_number", "courier", "tracking_number", "tracking_link"], body: "🚚 *Your order is on the way!*\n\nHi {{1}} 👋\nYour order *{{2}}* has been shipped.\n\n📦 *Courier:* {{3}}\n🔢 *Tracking No:* {{4}}\n📍 *Track here:* {{5}}\n\n💬 Need help with this order? Just reply to this message." },
  out_for_delivery: { icon: Bike, hint: "Sent on the day the courier brings the parcel", fields: ["first_name", "order_number", "amount_due"], body: "🛵 *Out for delivery today!*\n\nHi {{1}} 👋\nYour order *{{2}}* will reach you today.\n\n💰 *Amount to pay:* {{3}}\n\n📞 Please keep your phone reachable for the delivery person." },
  delivered: { icon: PackageCheck, hint: "Sent when the parcel is delivered", fields: ["first_name", "order_number"], body: "✅ *Order Delivered!*\n\nHi {{1}} 👋\nYour order *{{2}}* has been delivered 🎁\n\n💬 If anything is not right with this order, just reply to this message." },
  cancelled: { icon: Ban, hint: "Sent when the order is cancelled", fields: ["first_name", "order_number"], body: "❌ *Order Cancelled*\n\nHi {{1}} 👋\nYour order *{{2}}* has been cancelled.\n\n💬 If you did not ask for this, just reply to this message." },
};
const FIELD_NAMES: Record<string, string> = {
  item_1: "Item 1 (own row)", item_2: "Item 2 (own row)", item_3: "Item 3 (own row)", item_4: "Item 4 (own row)", item_5: "Item 5 (own row)",
  first_name: "Customer's first name", customer_name: "Customer's full name", order_number: "Order number", items: "Items", total: "Order total",
  amount_due: "Amount to pay", courier: "Courier name", tracking_number: "Tracking number", tracking_link: "Tracking link", cart_link: "Link to the cart", store_name: "Store name",
};
const EXAMPLES: Record<string, string> = {
  item_1: "Pearl Earrings - ₹899.00", item_2: "Kundan Necklace - ₹1,299.00", item_3: "Gold Bangles × 2 - ₹998.00", item_4: "Rose Bracelet - ₹499.00", item_5: "Pearl Ring - ₹299.00",
  first_name: "Ramesh", customer_name: "Ramesh Patel", order_number: "#1001", items: "Pearl Earrings", total: "₹1,249.00", amount_due: "₹1,249.00",
  courier: "Delhivery", tracking_number: "AWB123456", tracking_link: "https://www.delhivery.com/track", cart_link: "https://www.example.com/cart", store_name: "My Store",
};
const PROBLEMS: Record<string, string> = { not_approved: "not approved by Meta yet", needs_media: "has a picture or video", personal_link: "has a personal link button", header_variable: "has a variable in the headline" };

const idOf = (t: { name: string; language: string }) => `${t.name}|${t.language}`;
const selectClass = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
const KEY = ["whatsapp-auto-messages"];

const delayName = (m: number) => (m < 60 ? `${m} ${tr("minutes")}` : m === 60 ? tr("1 hour") : `${m / 60} ${tr("hours")}`);
const time = (v: string) => new Date(v).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** What to paste into Shiprocket Checkout (Fastrr), and whether carts arrive. */
const CartConnection = ({ storeId }: { storeId: string }) => {
  const { toast } = useToast();
  const { data, error } = useQuery<any>({ queryKey: ["whatsapp-cart-connection", storeId], queryFn: () => whatsappCampaignService.getCartConnection(storeId), refetchInterval: 15000 });
  if (error) return <p role="alert" className="text-sm text-destructive">{(error as Error).message}</p>;
  if (!data) return <Loader2 className="h-5 w-5 animate-spin" />;
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast({ title: tr("Copied") }); } catch { toast({ title: tr("Could not copy. Select the text and copy it."), variant: "destructive" }); }
  };
  const line = (label: string, value: string) => (
    <div><Label className="text-xs">{label}</Label><div className="flex gap-2"><input readOnly aria-label={label} value={value} onFocus={(e) => e.target.select()} className="h-9 w-full rounded-md border bg-muted/40 px-2 font-mono text-xs" /><Button size="icon" variant="outline" className="h-9 w-9 shrink-0" aria-label={`${tr("Copy")}: ${label}`} onClick={() => copy(value)}><Copy className="h-4 w-4" /></Button></div></div>
  );
  return (
    <section className="space-y-3 rounded-md border p-4">
      <h3 className="font-semibold">{tr("Connect Shiprocket Checkout")}</h3>
      {data.received > 0
        ? <p className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4 shrink-0" />{tr("Working. Carts received:")} {data.received}</p>
        : <p className="text-sm text-amber-800">{tr("No cart has arrived yet. Add this in Shiprocket once:")}</p>}
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground"><li>{tr("In Shiprocket open Checkout, then Settings > Webhooks, and add a webhook.")}</li><li>{tr("Webhook type: Abandon Cart. Stage: Production.")}</li><li>{tr("Paste the three values below and save.")}</li></ol>
      {!data.url && <p role="alert" className="text-sm text-destructive">{tr("The server's public address is not set (BACKEND_PUBLIC_URL).")}</p>}
      {data.url && line("API Endpoint", data.url)}
      <div className="grid gap-3 sm:grid-cols-2">{line("Header name", data.header)}{line("Header value", data.key)}</div>
      <p className="text-xs text-muted-foreground">{tr("Keep the header value private: whoever has it can send carts to your CRM.")}</p>
      {data.latest.length > 0 && <ul className="space-y-1 border-t pt-2 text-xs text-muted-foreground">{data.latest.map((e: any) => <li key={e._id}>{time(e.received_at)}: {e.error || (e.status === "processed" ? tr("Reminder sent") : `${tr("Waiting until")} ${time(e.next_attempt_at)}`)}</li>)}</ul>}
    </section>
  );
};

/** Choose the template of one message, what fills its variables, and try it. */
const Setup = ({ trigger, store, data, businessName, onClose, onCreate }: { trigger: string; store: Store; data: Data; businessName?: string; onClose: () => void; onCreate: (d: TemplateDraft) => void }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const info = INFO[trigger];
  // Made for this message: items row by row, the newer text, or the first one.
  const readyName = `crm_${trigger}`;
  const rank = (name: string) => (name.startsWith(`${readyName}_list_`) ? 3 : name === `${readyName}_v2` ? 2 : name === readyName ? 1 : 0);
  const saved = store.rules[trigger];
  const mine = data.templates.filter((t) => rank(t.name)).sort((a, b) => Number(!!a.problem) - Number(!!b.problem) || rank(b.name) - rank(a.name));
  const ready = mine[0];
  const readyFields = (t: Template) => (rank(t.name) === 3 ? info.fields.flatMap((f) => (f === "items" ? Array.from({ length: t.variables - info.fields.length + 1 }, (_, i) => `item_${i + 1}`) : [f])) : info.fields);
  const defaults = (t?: Template) => Array.from({ length: t?.variables || 0 }, (_, i) => (t && rank(t.name) ? readyFields(t)[i] : i === 0 ? "first_name" : "") || "");
  const [picked, setPicked] = useState(saved ? `${saved.template}|${saved.language}` : ready && !ready.problem ? idOf(ready) : "");
  const current = data.templates.find((t) => idOf(t) === picked);
  const [fields, setFields] = useState<string[]>(saved && current && saved.fields.length === current.variables ? saved.fields : defaults(current));
  const [mobile, setMobile] = useState("");
  const isCart = trigger === "cart_reminder";
  const [delay, setDelay] = useState(saved?.delay_minutes || 30);

  const payload = { template: current?.name, language: current?.language, fields, ...(isCart && { delay_minutes: delay }) };
  const complete = !!current && !current.problem && fields.every(Boolean);
  const failed = (err: Error) => toast({ title: tr("That did not work"), description: err.message, variant: "destructive" });
  const save = useMutation({
    mutationFn: () => whatsappCampaignService.saveAutoMessage(store._id, trigger, { ...payload, on: true }),
    onSuccess: () => { toast({ title: tr("Saved. This message is on.") }); queryClient.invalidateQueries({ queryKey: KEY }); onClose(); },
    onError: failed,
  });
  const test = useMutation({
    mutationFn: () => whatsappCampaignService.testAutoMessage(store._id, trigger, { ...payload, mobile }),
    onSuccess: () => toast({ title: tr("Test message sent") }),
    onError: failed,
  });

  const fill = (text: string, names: string[]) => text.replace(/\{\{(\d+)\}\}/g, (m, n) => { const f = names[Number(n) - 1]; return f ? store.sample[f] || EXAMPLES[f] : m; });
  const usable = data.templates.filter((t) => !t.problem);
  const others = data.templates.filter((t) => t.problem);

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={tr("Back to auto messages")} onClick={onClose}><ArrowLeft className="h-4 w-4" /></Button>
        <div><h2 className="text-xl font-semibold">{tr(AUTO_MESSAGES[trigger])}</h2><p className="text-xs text-muted-foreground">{tr(info.hint)} · {store.name}</p></div>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card><CardContent className="space-y-6 p-5">
          {isCart && <CartConnection storeId={store._id} />}
          {!ready && (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
              <p className="min-w-[200px] flex-1">{tr("No template for this yet? Use our ready text. Meta checks it first, then you can choose it here.")}</p>
              <Button size="sm" variant="outline" onClick={() => onCreate({ ...EMPTY_DRAFT, name: readyName, category: info.category || "UTILITY", language: "en", body: info.body, footer: info.footer || "", examples: info.fields.map((f) => EXAMPLES[f]) })}>{tr("Use ready text")}</Button>
            </div>
          )}
          {ready?.problem && <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{ready.status === "REJECTED" ? tr("Meta rejected the ready text. Make a copy of it in the Templates tab and change it.") : tr("The ready text is waiting for Meta's approval. Press Refresh later.")}</p>}
          <div>
            <Label htmlFor="am-template">{tr("Template")} *</Label>
            <select id="am-template" className={selectClass} value={picked} onChange={(e) => { setPicked(e.target.value); setFields(defaults(data.templates.find((t) => idOf(t) === e.target.value))); }}>
              <option value="">{tr("Choose a template")}</option>
              {picked && !current && <option value={picked}>{picked.split("|")[0]} ({tr("not found at Meta")})</option>}
              {usable.map((t) => <option key={idOf(t)} value={idOf(t)}>{t.label} ({t.language}){t.series ? ` · ${tr("items row by row")}` : ""}</option>)}
              {others.length > 0 && <optgroup label={tr("Can't be used here")}>{others.map((t) => <option key={idOf(t)} value={idOf(t)} disabled>{t.label} ({t.language}): {tr(PROBLEMS[t.problem])}</option>)}</optgroup>}
            </select>
            {current?.series && <p className="mt-1 text-xs text-muted-foreground">{tr("Every item gets its own row. The CRM picks the version for 1 to 5 items by itself; with more items the last row says how many more.")}</p>}
          </div>
          {isCart && (
            <div><Label htmlFor="am-delay">{tr("Send it after")}</Label>
              <select id="am-delay" className={selectClass} value={delay} onChange={(e) => setDelay(Number(e.target.value))}>{data.delays.map((m) => <option key={m} value={m}>{delayName(m)}</option>)}</select>
              <p className="mt-1 text-xs text-muted-foreground">{tr("Counted from when Shiprocket tells the CRM. Nobody who has ordered gets it, and one person gets at most one in 24 hours.")}</p></div>
          )}
          {fields.length > 0 && (
            <fieldset className="space-y-2"><legend className="text-sm font-medium">{tr("What goes in each variable")}</legend>
              {fields.map((f, i) => (
                <div key={i} className="flex items-center gap-2"><span className="w-12 text-xs text-muted-foreground">{`{{${i + 1}}}`}</span>
                  <select aria-label={`${tr("Variable")} ${i + 1}`} className={selectClass} value={f} onChange={(e) => setFields(fields.map((x, j) => (j === i ? e.target.value : x)))}>
                    <option value="">{tr("Choose")}</option>{(data.fields[trigger] || []).map((x) => <option key={x} value={x}>{tr(FIELD_NAMES[x] || x)}</option>)}
                  </select></div>
              ))}
            </fieldset>
          )}
          <div>
            <Label htmlFor="am-mobile">{tr("Try it on your own number")}</Label>
            <div className="flex gap-2"><Input id="am-mobile" inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="9876543210" />
              <Button variant="outline" disabled={!complete || !mobile.trim() || !data.live || test.isPending} onClick={() => test.mutate()}>{test.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />}{tr("Send test")}</Button></div>
            <p className="mt-1 text-xs text-muted-foreground">{data.live ? isCart ? tr("Sends one real WhatsApp message with sample details.") : tr("Sends one real WhatsApp message, filled from your latest order.") : tr("Turn on Live sends in the Connect tab to send a test.")}</p>
          </div>
          <div className="flex justify-between gap-3 border-t pt-4"><Button variant="outline" onClick={onClose}>{tr("Cancel")}</Button>
            <Button disabled={!complete || save.isPending} onClick={() => save.mutate()}>{save.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{saved?.on ? tr("Save") : tr("Save and switch on")}</Button></div>
        </CardContent></Card>
        <div className="space-y-3">
          <PhonePreview title={businessName} message={current ? { headerFormat: current.headerFormat, headerText: current.headerText, body: fill(current.body, fields), footer: current.footer, buttons: current.buttons } : { body: fill(info.body, info.fields), footer: info.footer }} />
          <p className="text-center text-xs text-muted-foreground">{current ? (isCart ? tr("Shown with sample details.") : tr("Filled from one of your latest orders.")) : tr("This is our ready text.")}</p>
        </div>
      </div>
    </div>
  );
};

/** WhatsApp messages the CRM sends by itself when something happens to an order. */
export const AutoMessagesPanel = ({ businessName, onConnect }: { businessName?: string; onConnect: () => void }) => {
  const { toast } = useToast();
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const [storeId, setStoreId] = useState("");
  const [open, setOpen] = useState("");
  const [draft, setDraft] = useState<TemplateDraft | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const { data, isLoading, error } = useQuery<Data>({ queryKey: KEY, queryFn: () => whatsappCampaignService.getAutoMessages() });
  const reload = () => queryClient.invalidateQueries({ queryKey: KEY });
  const failed = (err: Error) => toast({ title: tr("That did not work"), description: err.message, variant: "destructive" });
  const toggle = useMutation({
    mutationFn: ({ id, trigger, rule, on }: { id: string; trigger: string; rule: Rule; on: boolean }) => whatsappCampaignService.saveAutoMessage(id, trigger, { template: rule.template, language: rule.language, fields: rule.fields, delay_minutes: rule.delay_minutes, on }),
    onSuccess: reload,
    onError: failed,
  });
  // Asks Meta again for the templates, skipping the server's cache.
  const refresh = async () => {
    setRefreshing(true);
    try { queryClient.setQueryData(KEY, await whatsappCampaignService.getAutoMessages(true)); } catch (err) { failed(err as Error); } finally { setRefreshing(false); }
  };

  if (isLoading) return <Loader2 className="mx-auto my-10 h-6 w-6 animate-spin" />;
  if (error || !data) return <p role="alert" className="text-sm text-destructive">{(error as Error)?.message}</p>;
  const store = data.stores.find((s) => s._id === storeId) || data.stores[0];
  if (!store) return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">{tr("Connect your store first: Setup > Settings > Integrations > Connected Apps.")}</CardContent></Card>;
  if (draft) return <TemplateEditor initial={draft} businessName={businessName} onClose={() => { setDraft(null); refresh(); }} />;
  if (open) return <Setup key={`${store._id}${open}`} trigger={open} store={store} data={data} businessName={businessName} onClose={() => setOpen("")} onCreate={setDraft} />;

  const canEdit = can("WhatsApp", "Edit");
  const anyOn = Object.values(store.rules).some((r) => r?.on);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[220px] flex-1"><h2 className="font-semibold">{tr("Messages the CRM sends by itself")}</h2><p className="text-xs text-muted-foreground">{tr("Nobody gets the same message twice for one order or cart. Nothing goes out for orders and carts from before you switch it on.")}</p></div>
        {data.stores.length > 1 && <select aria-label={tr("Store")} className={`${selectClass} !w-auto`} value={store._id} onChange={(e) => setStoreId(e.target.value)}>{data.stores.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select>}
        <Button size="sm" variant="outline" onClick={refresh} disabled={refreshing}><RefreshCw className={`mr-1 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />{tr("Refresh")}</Button>
      </div>

      {!data.live && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"><AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{data.connected ? tr("Live sends is off, so no message goes out yet.") : tr("Connect a WhatsApp number first (Connect tab).")}</span><Button size="sm" variant="outline" onClick={onConnect}>{tr("Open Connect")}</Button></div>
      )}
      {store.error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"><b>{tr("WhatsApp is refusing the messages:")}</b> {store.error}. {tr("The CRM keeps trying for 24 hours after each order event.")}</p>}
      {anyOn && <p className="rounded-md border p-3 text-sm text-muted-foreground">{tr("If Shiprocket or another app also sends these messages, switch them off there. Otherwise the customer gets two.")}</p>}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.triggers.filter((t) => INFO[t]).map((t) => {
          const rule = store.rules[t];
          const Icon = INFO[t].icon;
          const n = data.counts[t] || {};
          const sent = (n.Sent || 0) + (n.Delivered || 0) + (n.Read || 0);
          return (
            <Card key={t}><CardContent className="flex h-full flex-col gap-3 p-4">
              <div className="flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-emerald-50 text-emerald-700"><Icon className="h-5 w-5" /></span>
                <div className="flex-1"><h3 className="font-semibold">{tr(AUTO_MESSAGES[t])}</h3><p className="text-xs text-muted-foreground">{tr(INFO[t].hint)}</p></div>
                <Switch aria-label={`${tr(AUTO_MESSAGES[t])}: ${tr("on or off")}`} checked={!!rule?.on} disabled={!canEdit || toggle.isPending} onCheckedChange={(on) => (rule ? toggle.mutate({ id: store._id, trigger: t, rule, on }) : setOpen(t))} /></div>
              <p className="flex-1 text-sm">{rule ? <>{tr("Template")}: <b className="break-all">{rule.template.replace(/_/g, " ")}</b>{rule.delay_minutes && ` · ${delayName(rule.delay_minutes)}`}</> : <span className="text-muted-foreground">{tr("Not set up yet")}</span>}</p>
              <div className="flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{tr("Sent")} {sent} · {tr("Read")} {n.Read || 0} · {tr("Failed")} {n.Failed || 0}</span>
                {canEdit && <Button size="sm" variant="outline" aria-label={`${rule ? tr("Change") : tr("Set up")}: ${tr(AUTO_MESSAGES[t])}`} onClick={() => setOpen(t)}>{rule ? tr("Change") : tr("Set up")}</Button>}</div>
            </CardContent></Card>
          );
        })}
      </div>
    </div>
  );
};
