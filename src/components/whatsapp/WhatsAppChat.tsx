import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, Check, CheckCheck, FileText, Loader2, MessageCircle, Paperclip, Search, Send, X } from "lucide-react";

import { whatsappInboxService } from "@/api/services/whatsappInbox.service";
import { whatsappCampaignService } from "@/api/services/whatsappCampaign.service";
import { useToast } from "@/hooks/use-toast";
import { WA_UNREAD_KEY } from "@/hooks/useWhatsAppUnread";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18nText";

interface Conversation {
  _id: string; // mobile
  lastMessage: string;
  lastMessageAt: string;
  lastType?: string;
  lastDirection?: "in" | "out";
  senderName?: string;
  unreadCount: number;
}
interface Message {
  _id: string; direction: "in" | "out"; message: string; msg_type: string; media_url?: string | null;
  wa_message_id?: string | null; delivery_status?: string; auto_replied?: boolean; received_at: string;
}
interface Template { id: string; label: string; body: string; requiresImage: boolean; variables: { index: number; source: string }[] }

const SHOWN = 100;
const TYPE_NAMES: Record<string, string> = { image: "Photo", document: "Document", audio: "Voice message", video: "Video", sticker: "Sticker", location: "Location" };
const typeName = (t?: string) => tr(TYPE_NAMES[t || ""] || "Message that can't be shown here");
const clock = (v: string) => new Date(v).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const dayName = (v: string) => {
  const d = new Date(v);
  const ago = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(v).setHours(0, 0, 0, 0)) / 86400000);
  return ago === 0 ? tr("Today") : ago === 1 ? tr("Yesterday") : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};
const listTime = (v: string) => (dayName(v) === tr("Today") ? clock(v) : dayName(v) === tr("Yesterday") ? tr("Yesterday") : new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "2-digit" }));
const phoneOf = (mobile: string) => (/^\d{10}$/.test(mobile) ? `${mobile.slice(0, 5)} ${mobile.slice(5)}` : mobile);
/** Why one of our messages never left the CRM, or "". */
const notSent = (m: Message) => (m.direction !== "out" ? "" : !m.wa_message_id || m.delivery_status === "failed" ? tr("Not sent") : m.wa_message_id.startsWith("SIMULATED") ? tr("Not sent: Live sends was off") : "");

const Avatar = ({ name }: { name?: string }) => (
  <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-100 text-sm font-semibold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100">{(name || "").trim().charAt(0).toUpperCase() || "#"}</span>
);

const Ticks = ({ status }: { status?: string }) =>
  status === "read" ? <CheckCheck aria-label={tr("Read")} className="h-3.5 w-3.5 text-sky-500" /> : status === "delivered" ? <CheckCheck aria-label={tr("Delivered")} className="h-3.5 w-3.5" /> : <Check aria-label={tr("Sent")} className="h-3.5 w-3.5" />;

const Bubble = ({ m }: { m: Message }) => {
  const problem = notSent(m);
  return (
    <div className={cn("flex", m.direction === "out" ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[85%] rounded-lg px-3 py-1.5 text-sm shadow-sm sm:max-w-[65%]", m.direction === "out" ? "rounded-tr-none bg-[#d9fdd3] text-slate-900 dark:bg-emerald-900 dark:text-emerald-50" : "rounded-tl-none bg-card")}>
        {m.media_url && (m.msg_type === "image"
          ? <a href={m.media_url} target="_blank" rel="noreferrer"><img src={m.media_url} alt={tr("Photo")} className="mb-1 max-h-60 rounded" /></a>
          : <a href={m.media_url} target="_blank" rel="noreferrer" className="mb-1 flex items-center gap-1 underline"><FileText className="h-4 w-4" /> {typeName(m.msg_type)}</a>)}
        {m.message ? <p className="whitespace-pre-wrap break-words">{m.message}</p> : !m.media_url && <p className="italic opacity-70">{typeName(m.msg_type)}</p>}
        <p className="mt-0.5 flex items-center justify-end gap-1 text-[11px] opacity-70">{m.auto_replied && <span>{tr("Auto reply")} ·</span>}{clock(m.received_at)}{m.direction === "out" && !problem && <Ticks status={m.delivery_status} />}</p>
        {problem && <p className="flex items-center gap-1 text-[11px] font-medium text-red-600 dark:text-red-300"><AlertCircle className="h-3 w-3" />{problem}</p>}
      </div>
    </div>
  );
};

/** Only an approved template can reach someone who last wrote over 24 hours ago. */
const TemplateDialog = ({ mobile, name, onClose, onSent }: { mobile: string; name: string; onClose: () => void; onSent: () => void }) => {
  const { toast } = useToast();
  const [templateId, setTemplateId] = useState("");
  const [params, setParams] = useState<string[]>([]);
  const [image, setImage] = useState<File | null>(null);
  const { data } = useQuery<any>({ queryKey: ["whatsapp-templates"], queryFn: () => whatsappCampaignService.getTemplates(false) });
  const templates: Template[] = data?.data || [];
  const selected = templates.find((t) => t.id === templateId);
  const choose = (id: string) => {
    setTemplateId(id);
    setImage(null);
    setParams((templates.find((t) => t.id === id)?.variables || []).map((_, i) => (i === 0 ? name : "")));
  };
  const send = useMutation({
    mutationFn: () => {
      if (!selected?.requiresImage || !image) return whatsappInboxService.sendTemplateToConversation(mobile, { templateId, bodyParams: params });
      const fd = new FormData();
      fd.append("templateId", templateId);
      fd.append("bodyParams", JSON.stringify(params));
      fd.append("image", image);
      return whatsappInboxService.sendTemplateToConversation(mobile, fd);
    },
    onSuccess: () => { toast({ title: tr("Template sent") }); onSent(); onClose(); },
    onError: (err: Error) => toast({ title: tr("Template not sent"), description: err.message, variant: "destructive" }),
  });
  const ready = !!selected && params.every((p) => p.trim()) && (!selected.requiresImage || !!image) && !send.isPending;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{tr("Send template to")} {name || phoneOf(mobile)}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>{tr("Approved template")}</Label>
            <Select value={templateId} onValueChange={choose}><SelectTrigger aria-label={tr("Approved template")}><SelectValue placeholder={tr("Choose a template")} /></SelectTrigger>
              <SelectContent>{templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}</SelectContent></Select>
            {selected && <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{selected.body}</p>}
          </div>
          {selected?.requiresImage && <div><Label>{tr("Header image")}</Label><Input type="file" accept="image/jpeg,image/png" onChange={(e) => setImage(e.target.files?.[0] || null)} /></div>}
          {params.map((p, i) => <div key={i}><Label>{`{{${i + 1}}}`}{i === 0 ? " (name)" : ""}</Label><Input value={p} onChange={(e) => setParams(params.map((x, j) => (j === i ? e.target.value : x)))} /></div>)}
        </div>
        <DialogFooter><Button onClick={() => send.mutate()} disabled={!ready}>{send.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{tr("Send")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** One person's messages and the reply box. Mounted anew per person, so a half-written reply never goes to somebody else. */
const Thread = ({ mobile, name, businessName, onBack }: { mobile: string; name: string; businessName?: string; onBack: () => void }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [templateOpen, setTemplateOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);

  const { data, isLoading, error, dataUpdatedAt } = useQuery<any>({
    queryKey: ["whatsapp-conversation-messages", mobile],
    queryFn: () => whatsappInboxService.getConversationMessages(mobile),
    refetchInterval: 10000,
  });
  const messages: Message[] = data?.data || [];
  const last = messages[messages.length - 1]?._id;

  // Opening a chat marks it as read on the server: refresh the badges at once.
  useEffect(() => {
    if (!dataUpdatedAt) return;
    queryClient.invalidateQueries({ queryKey: ["whatsapp-conversations"] });
    queryClient.invalidateQueries({ queryKey: WA_UNREAD_KEY });
  }, [last, !!dataUpdatedAt, queryClient]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stay at the newest message, unless the person is reading further up.
  useLayoutEffect(() => {
    if (atEnd.current && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [last]);
  // The box grows with the text.
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [draft]);

  // Re-checked regularly: the window opens again as soon as the customer writes.
  const { data: windowData } = useQuery<any>({ queryKey: ["whatsapp-window", mobile], queryFn: () => whatsappInboxService.getWindowStatus(mobile), refetchInterval: 30000 });
  const windowClosed = !!windowData && !windowData.withinWindow;

  const refresh = () => {
    atEnd.current = true;
    for (const queryKey of [["whatsapp-conversation-messages", mobile], ["whatsapp-conversations"], ["whatsapp-window", mobile]]) queryClient.invalidateQueries({ queryKey });
  };
  const reply = useMutation({
    mutationFn: () => {
      if (!attachment) return whatsappInboxService.replyToConversation(mobile, { text: draft });
      const fd = new FormData();
      fd.append("text", draft);
      fd.append("file", attachment);
      return whatsappInboxService.replyToConversation(mobile, fd);
    },
    onSuccess: () => { setDraft(""); setAttachment(null); refresh(); boxRef.current?.focus(); },
    // Meta can refuse a reply, e.g. after the 24-hour window closed.
    onError: (err: Error) => {
      toast({ title: tr("Not sent"), description: err.message, variant: "destructive" });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-window", mobile] });
    },
  });
  const canSend = (!!draft.trim() || !!attachment) && !reply.isPending && !windowClosed;

  return (
    <>
      <header className="flex items-center gap-3 border-b bg-card px-3 py-2">
        <Button variant="ghost" size="icon" className="h-8 w-8 md:hidden" aria-label={tr("Back to chats")} onClick={onBack}><ArrowLeft className="h-4 w-4" /></Button>
        <Avatar name={name} />
        <div className="min-w-0"><p className="truncate font-semibold">{name || phoneOf(mobile)}</p>{name && <p className="text-xs text-muted-foreground">{phoneOf(mobile)}</p>}</div>
      </header>

      <div ref={listRef} data-testid="wa-messages" className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-[#efeae2] p-3 dark:bg-muted/40" onScroll={(e) => { const el = e.currentTarget; atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
        {isLoading && <Loader2 className="mx-auto h-5 w-5 animate-spin" />}
        {error && <p role="alert" className="text-center text-sm text-destructive">{(error as Error).message}</p>}
        {messages.map((m, i) => (
          <div key={m._id} className="space-y-2">
            {(i === 0 || dayName(messages[i - 1].received_at) !== dayName(m.received_at)) && <p className="text-center"><span className="rounded-md bg-card px-2 py-1 text-[11px] text-muted-foreground shadow-sm">{dayName(m.received_at)}</span></p>}
            <Bubble m={m} />
          </div>
        ))}
      </div>

      {windowClosed ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-card p-3 pr-16">
          <span className="flex-1 text-xs text-amber-700 dark:text-amber-400">{tr("The 24-hour reply window is closed — only an approved template can be sent now.")}</span>
          <Button size="sm" onClick={() => setTemplateOpen(true)}>{tr("Send template")}</Button>
        </div>
      ) : (
        // Room on the right: the floating assistant button rests there and would cover Send.
        <div className="border-t bg-card p-2 pr-16">
          {attachment && <div className="mb-2 flex w-fit max-w-full items-center gap-2 rounded-md bg-muted px-2 py-1 text-xs"><Paperclip className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{attachment.name}</span><button type="button" aria-label={tr("Remove file")} onClick={() => setAttachment(null)}><X className="h-3.5 w-3.5" /></button></div>}
          <div className="flex items-end gap-2">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,application/pdf" className="hidden" onChange={(e) => { setAttachment(e.target.files?.[0] || null); e.target.value = ""; }} />
            <Button type="button" size="icon" variant="ghost" className="h-10 w-10 shrink-0" aria-label={tr("Attach image or PDF")} title={tr("Attach image or PDF")} onClick={() => fileRef.current?.click()}><Paperclip className="h-5 w-5" /></Button>
            <textarea ref={boxRef} rows={1} autoFocus aria-label={tr("Message")} placeholder={businessName ? `${tr("Reply as")} ${businessName}` : tr("Type a message…")} value={draft} onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (canSend) reply.mutate(); } }}
              className="min-h-10 flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm leading-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            <Button size="icon" className="h-10 w-10 shrink-0" aria-label={tr("Send")} onClick={() => reply.mutate()} disabled={!canSend}>{reply.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</Button>
          </div>
        </div>
      )}
      {templateOpen && <TemplateDialog mobile={mobile} name={name} onClose={() => setTemplateOpen(false)} onSent={refresh} />}
    </>
  );
};

/** WhatsApp inbox: people on the left, the chosen chat on the right, filling the rest of the screen. */
export function WhatsAppChat({ businessName }: { businessName?: string }) {
  const [active, setActive] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [limit, setLimit] = useState(SHOWN);
  const { data, isLoading, error } = useQuery<any>({ queryKey: ["whatsapp-conversations"], queryFn: () => whatsappInboxService.getConversations(), refetchInterval: 15000 });
  const all: Conversation[] = data?.data || [];

  // What is above it varies (plan notice, wrapped tabs), so the height is measured:
  // the reply box is then always on the screen.
  const frame = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(560);
  useLayoutEffect(() => {
    const measure = () => {
      if (!frame.current) return;
      const top = frame.current.getBoundingClientRect().top + window.scrollY;
      setHeight(Math.max(340, window.innerHeight - top - 16));
    };
    measure();
    window.addEventListener("resize", measure);
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    watch?.observe(document.body);
    return () => { window.removeEventListener("resize", measure); watch?.disconnect(); };
  }, []);

  const q = search.trim().toLowerCase();
  const digits = q.replace(/[\s+()-]/g, "").replace(/^(0|91)(?=\d{10}$)/, "");
  const found = all.filter((c) => (!onlyUnread || c.unreadCount > 0 || c._id === active) && (!q || (c.senderName || "").toLowerCase().includes(q) || (/^\d+$/.test(digits) && c._id.includes(digits)) || (c.lastMessage || "").toLowerCase().includes(q)));
  const current = all.find((c) => c._id === active);

  return (
    <div ref={frame} style={{ height }} className="-mb-4 grid grid-cols-1 overflow-hidden rounded-lg border bg-card shadow-sm md:-mb-6 md:grid-cols-[320px_minmax(0,1fr)]">
      <aside className={cn("min-h-0 flex-col border-r", active ? "hidden md:flex" : "flex")}>
        <div className="space-y-2 border-b p-3">
          <div className="relative"><Search className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input type="search" aria-label={tr("Search name or number")} placeholder={tr("Search name or number")} value={search} onChange={(e) => { setSearch(e.target.value); setLimit(SHOWN); }} className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /></div>
          <div className="flex gap-2">{[false, true].map((v) => <button key={String(v)} type="button" aria-pressed={onlyUnread === v} onClick={() => setOnlyUnread(v)} className={cn("rounded-full px-3 py-1 text-xs font-medium", onlyUnread === v ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100" : "bg-muted text-muted-foreground")}>{v ? tr("Unread") : tr("All")}</button>)}</div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {isLoading ? <Loader2 className="mx-auto mt-6 h-5 w-5 animate-spin" />
            : error ? <p role="alert" className="p-4 text-sm text-destructive">{(error as Error).message}</p>
            : !found.length ? <p className="p-4 text-sm text-muted-foreground">{all.length ? tr("No chat matches.") : tr("No conversations yet")}</p>
            : found.slice(0, limit).map((c) => (
              <button key={c._id} type="button" aria-current={active === c._id} onClick={() => setActive(c._id)} className={cn("flex w-full items-center gap-3 border-b px-3 py-2.5 text-left hover:bg-muted/50", active === c._id && "bg-muted")}>
                <Avatar name={c.senderName} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2"><span className={cn("truncate text-sm", c.unreadCount > 0 ? "font-bold" : "font-medium")}>{c.senderName || phoneOf(c._id)}</span><span className={cn("shrink-0 text-[11px]", c.unreadCount > 0 ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>{listTime(c.lastMessageAt)}</span></span>
                  <span className="flex items-center justify-between gap-2"><span className="truncate text-xs text-muted-foreground">{c.lastDirection === "out" && `${tr("You")}: `}{c.lastMessage || typeName(c.lastType)}</span>{c.unreadCount > 0 && <span aria-label={`${c.unreadCount} ${tr("Unread")}`} className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-emerald-600 px-1.5 text-[11px] font-semibold text-white">{c.unreadCount}</span>}</span>
                </span>
              </button>
            ))}
          {found.length > limit && <Button variant="ghost" className="w-full" onClick={() => setLimit(limit + SHOWN)}>{tr("Show more")}</Button>}
        </div>
      </aside>
      <section className={cn("min-h-0 min-w-0 flex-col", active ? "flex" : "hidden md:flex")}>
        {active ? <Thread key={active} mobile={active} name={current?.senderName || ""} businessName={businessName} onBack={() => setActive(null)} />
          : <div className="flex flex-1 flex-col items-center justify-center gap-2 text-sm text-muted-foreground"><MessageCircle className="h-10 w-10 text-emerald-600" />{tr("Select a conversation")}</div>}
      </section>
    </div>
  );
}
