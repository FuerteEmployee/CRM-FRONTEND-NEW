import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, Bell, Image as ImageIcon, Loader2, Megaphone, MousePointerClick, Plus, Trash2, Type, Upload } from "lucide-react";
import { whatsappCampaignService } from "@/api/services/whatsappCampaign.service";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PhonePreview, type TemplateButton } from "./PhonePreview";
import { tr } from "@/lib/i18nText";

type HeaderType = "NONE" | "TEXT" | "IMAGE";
export interface TemplateDraft { name: string; category: string; language: string; headerType: HeaderType; header: string; body: string; footer: string; buttons: TemplateButton[]; examples?: string[] }

export const EMPTY_DRAFT: TemplateDraft = { name: "", category: "MARKETING", language: "en_US", headerType: "NONE", header: "", body: "", footer: "", buttons: [] };

const LANGUAGES = [
  { value: "en_US", label: "English (US)" },
  { value: "en", label: "English" },
  { value: "en_GB", label: "English (UK)" },
  { value: "hi", label: "Hindi" },
  { value: "gu", label: "Gujarati" },
  { value: "mr", label: "Marathi" },
];

// Highest {{n}} in the body — "{{1}} … {{1}}" is one variable.
const countVariables = (text: string) =>
  Math.max(0, ...(text.match(/\{\{(\d+)\}\}/g) || []).map((m) => Number(m.replace(/\D/g, ""))));

// Meta allows 10 buttons, of which 1 offer code, 2 links and 1 phone.
const BUTTON_TYPES = [
  { type: "COPY_CODE", label: "Copy Code", max: 1 },
  { type: "URL", label: "URL Button", max: 2 },
  { type: "PHONE_NUMBER", label: "Phone Number", max: 1 },
  { type: "QUICK_REPLY", label: "Quick Reply", max: 10 },
];

/** A big box to choose one option. */
const Choice = ({ on, onClick, icon, title, hint, center }: { on: boolean; onClick: () => void; icon: ReactNode; title: string; hint?: string; center?: boolean }) => (
  <button type="button" role="radio" aria-checked={on} onClick={onClick}
    className={`flex gap-3 rounded-lg border p-3 text-left text-sm transition-colors ${center ? "min-w-[96px] flex-col items-center justify-center text-center" : "items-start"} ${on ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:border-primary/50"}`}>
    <span className={`mt-0.5 ${on ? "text-primary" : "text-muted-foreground"}`}>{icon}</span>
    <span className="flex-1"><span className="block font-semibold">{title}</span>{hint && <span className="text-xs text-muted-foreground">{hint}</span>}</span>
    {!center && <span className={`mt-1 h-3.5 w-3.5 shrink-0 rounded-full border-2 ${on ? "border-primary bg-primary ring-2 ring-inset ring-background" : "border-muted-foreground/40"}`} />}
  </button>
);

const Part = ({ title, hint, children }: { title: string; hint: string; children: ReactNode }) => (
  <section className="space-y-4 border-b pb-6 last:border-0 last:pb-0"><div><h3 className="font-semibold">{title}</h3><p className="text-xs text-muted-foreground">{hint}</p></div>{children}</section>
);

/** Full-page form that sends a new template to Meta for review, with a live phone preview. */
export const TemplateEditor = ({ initial, businessName, onClose }: { initial: TemplateDraft; businessName?: string; onClose: () => void }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(initial);
  const [examples, setExamples] = useState<string[]>(initial.examples || []);
  const [image, setImage] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [withButtons, setWithButtons] = useState(initial.buttons.length > 0);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const set = (patch: Partial<TemplateDraft>) => setForm((f) => ({ ...f, ...patch }));

  const varCount = useMemo(() => countVariables(form.body), [form.body]);
  useEffect(() => {
    setExamples((prev) => Array.from({ length: varCount }, (_, i) => prev[i] || (i === 0 ? "Ramesh" : "")));
  }, [varCount]);
  useEffect(() => {
    if (!image) return setImageUrl("");
    const url = URL.createObjectURL(image);
    setImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  const pickImage = (file?: File | null) => {
    if (!file) return;
    if (!/^image\/(jpeg|png)$/.test(file.type)) return void toast({ title: tr("Use a JPG or PNG image"), variant: "destructive" });
    if (file.size > 5 * 1024 * 1024) return void toast({ title: tr("Image is larger than 5 MB"), variant: "destructive" });
    setImage(file);
  };

  /** Puts text around the selection (or at the cursor) of the message. */
  const insert = (before: string, after = "") => {
    const el = bodyRef.current;
    const [a, b] = el ? [el.selectionStart, el.selectionEnd] : [form.body.length, form.body.length];
    const body = form.body.slice(0, a) + before + form.body.slice(a, b) + after + form.body.slice(b);
    if (body.length > 1024) return;
    set({ body });
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + before.length, b + before.length); });
  };

  const setButton = (i: number, patch: Partial<TemplateButton>) => set({ buttons: form.buttons.map((b, j) => (j === i ? { ...b, ...patch } : b)) });
  const buttons = withButtons ? form.buttons : [];
  const left = (t: { type: string; max: number }) => Math.max(0, Math.min(t.max - form.buttons.filter((b) => b.type === t.type).length, 10 - form.buttons.length));

  const send = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        name: form.name, category: form.category, language: form.language, body: form.body, footer: form.footer,
        header: form.headerType === "TEXT" ? form.header : "", headerType: form.headerType === "IMAGE" ? "IMAGE" : "TEXT", bodyExamples: examples, buttons,
      };
      if (form.headerType !== "IMAGE" || !image) return whatsappCampaignService.createTemplate(payload);
      const fd = new FormData();
      Object.entries(payload).forEach(([k, v]) => fd.append(k, typeof v === "object" ? JSON.stringify(v) : String(v)));
      fd.append("image", image);
      return whatsappCampaignService.createTemplate(fd);
    },
    onSuccess: () => {
      toast({ title: tr("Submitted to Meta for review"), description: tr("It will show up here as Pending until Meta approves it.") });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-templates-all"] });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-templates"] });
      onClose();
    },
    onError: (err: Error) => toast({ title: tr("Submission failed"), description: err.message, variant: "destructive" }),
  });

  const missing = !form.name ? tr("Enter a template name")
    : form.headerType === "TEXT" && !form.header.trim() ? tr("Enter the headline text")
    : form.headerType === "IMAGE" && !image ? tr("Choose a sample image")
    : !form.body.trim() ? tr("Enter the message")
    : examples.some((e) => !e.trim()) ? tr("Enter an example for each variable")
    : withButtons && !buttons.length ? tr("Add a button, or choose None")
    : form.category !== "MARKETING" && buttons.some((b) => b.type === "COPY_CODE") ? tr("Copy Code works only with the Marketing category")
    : buttons.some((b) => (b.type === "COPY_CODE" ? !b.example?.trim() : !b.text.trim()) || (b.type === "URL" && !b.url?.trim()) || (b.type === "PHONE_NUMBER" && !b.phone_number?.trim())) ? tr("Fill in every button")
    : "";

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={tr("Back to templates")} onClick={onClose}><ArrowLeft className="h-4 w-4" /></Button>
        <div><h2 className="text-xl font-semibold">{tr("Create WhatsApp Template")}</h2><p className="text-xs text-muted-foreground">{tr("Meta checks every new template. You can use it after it is approved.")}</p></div>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card><CardContent className="space-y-6 p-5">
          <Part title={tr("Template details")} hint={tr("A name to find it later, its language and what it is for.")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label htmlFor="wt-name">{tr("Template name")} *</Label><Input id="wt-name" maxLength={512} value={form.name} onChange={(e) => set({ name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") })} placeholder={tr("e.g. diwali_offer_2026")} /></div>
              <div><Label>{tr("Language")} *</Label><Select value={form.language} onValueChange={(language) => set({ language })}><SelectTrigger aria-label={tr("Language")}><SelectValue /></SelectTrigger><SelectContent>{LANGUAGES.map((l) => <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div role="radiogroup" aria-label={tr("Category")} className="space-y-1.5"><Label>{tr("Select category")} *</Label>
              <div className="grid gap-3 sm:grid-cols-2">
                <Choice on={form.category === "MARKETING"} onClick={() => set({ category: "MARKETING" })} icon={<Megaphone className="h-4 w-4" />} title={tr("Marketing")} hint={tr("Offers, news and cart reminders")} />
                <Choice on={form.category === "UTILITY"} onClick={() => set({ category: "UTILITY" })} icon={<Bell className="h-4 w-4" />} title={tr("Utility")} hint={tr("Order, delivery and payment updates")} />
              </div>
            </div>
          </Part>

          <Part title={tr("Template content")} hint={tr("What the customer reads.")}>
            <div role="radiogroup" aria-label={tr("Content type")} className="space-y-1.5"><Label>{tr("Select content type")}</Label>
              <div className="flex flex-wrap gap-3">
                <Choice center on={form.headerType === "NONE"} onClick={() => set({ headerType: "NONE" })} icon={<Ban className="h-4 w-4" />} title={tr("None")} />
                <Choice center on={form.headerType === "TEXT"} onClick={() => set({ headerType: "TEXT" })} icon={<Type className="h-4 w-4" />} title={tr("Headline text")} />
                <Choice center on={form.headerType === "IMAGE"} onClick={() => set({ headerType: "IMAGE" })} icon={<ImageIcon className="h-4 w-4" />} title={tr("Image")} />
              </div>
            </div>
            {form.headerType === "TEXT" && <Input aria-label={tr("Headline text")} value={form.header} maxLength={60} onChange={(e) => set({ header: e.target.value })} placeholder={tr("e.g. Special offer for you")} />}
            {form.headerType === "IMAGE" && (
              <div>
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 py-3 text-sm text-muted-foreground hover:border-primary/50"><Upload className="h-4 w-4 shrink-0" /><span className="truncate">{image ? image.name : tr("Choose a JPG or PNG sample image")}</span>
                  <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => { pickImage(e.target.files?.[0]); e.target.value = ""; }} /></label>
                <p className="mt-1 text-xs text-muted-foreground">{tr("Only for Meta's review — every campaign can send its own image. JPG or PNG, max 5 MB, recommended 1080×1080 (square) or 1080×566 (landscape).")}</p>
              </div>
            )}
            <div>
              <Label htmlFor="wt-body">{tr("Message")} *</Label>
              <div className="rounded-md border focus-within:ring-2 focus-within:ring-ring">
                <Textarea id="wt-body" ref={bodyRef} rows={6} maxLength={1024} className="border-0 focus-visible:ring-0" value={form.body} onChange={(e) => set({ body: e.target.value })} placeholder={"Hi {{1}}, our {{2}} is live!"} />
                <div className="flex items-center gap-1 border-t px-2 py-1">
                  <Button type="button" size="sm" variant="ghost" className="h-7 text-primary" onClick={() => insert(`{{${varCount + 1}}}`)}><Plus className="mr-1 h-3.5 w-3.5" />{tr("Add variable")}</Button>
                  <Button type="button" size="sm" variant="ghost" className="h-7 w-7 p-0 font-bold" aria-label={tr("Bold")} onClick={() => insert("*", "*")}>B</Button>
                  <Button type="button" size="sm" variant="ghost" className="h-7 w-7 p-0 italic" aria-label={tr("Italic")} onClick={() => insert("_", "_")}>I</Button>
                  <span className="ml-auto text-xs text-muted-foreground">{form.body.length}/1024</span>
                </div>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{"{{1}}"} {tr("is filled with each person's name. Add")} {"{{2}}"}, {"{{3}}"}{tr("… for values you type in the campaign.")}</p>
            </div>
            {varCount > 0 && (
              <div className="space-y-2 rounded-md bg-muted/40 p-3"><Label className="text-xs">{tr("Example values (Meta needs one for each variable)")}</Label>
                {examples.map((ex, i) => <div key={i} className="flex items-center gap-2"><span className="w-12 text-xs text-muted-foreground">{`{{${i + 1}}}`}</span><Input aria-label={`${tr("Example")} ${i + 1}`} value={ex} onChange={(e) => setExamples(examples.map((x, j) => (j === i ? e.target.value : x)))} placeholder={i === 0 ? "Ramesh" : "Diwali Sale"} /></div>)}
              </div>
            )}
            <div><Label htmlFor="wt-foot">{tr("Footer (optional)")}</Label><Input id="wt-foot" value={form.footer} maxLength={60} onChange={(e) => set({ footer: e.target.value })} placeholder={tr("e.g. Reply STOP to opt out")} /></div>
          </Part>

          <Part title={tr("Template action")} hint={tr("Buttons below the message.")}>
            <div role="radiogroup" aria-label={tr("Action type")} className="grid gap-3 sm:grid-cols-2">
              <Choice center on={!withButtons} onClick={() => setWithButtons(false)} icon={<Ban className="h-4 w-4" />} title={tr("None")} />
              <Choice center on={withButtons} onClick={() => setWithButtons(true)} icon={<MousePointerClick className="h-4 w-4" />} title={tr("Button click")} />
            </div>
            {withButtons && (
              <div className="space-y-3">
                {form.buttons.map((b, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
                    <div className="flex w-full items-center justify-between"><span className="text-xs font-medium text-muted-foreground">{tr(BUTTON_TYPES.find((t) => t.type === b.type)?.label || b.type)}</span><Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label={`${tr("Remove button")} ${i + 1}`} onClick={() => set({ buttons: form.buttons.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4 text-destructive" /></Button></div>
                    {b.type === "COPY_CODE" ? (
                      <div className="w-full"><Input aria-label={tr("Offer code")} maxLength={15} value={b.example || ""} onChange={(e) => setButton(i, { example: e.target.value.replace(/[^a-z0-9]/gi, "").toUpperCase() })} placeholder="DIWALI20" />
                        <p className="mt-1 text-xs text-muted-foreground">{tr("Letters and numbers, up to 15. Everyone gets this same code. WhatsApp writes the button text itself: Copy offer code.")}</p></div>
                    ) : <Input className="min-w-[130px] flex-1" aria-label={`${tr("Button text")} ${i + 1}`} maxLength={25} value={b.text} onChange={(e) => setButton(i, { text: e.target.value })} placeholder={tr("Button text")} />}
                    {b.type === "URL" && <Input className="min-w-[180px] flex-1" aria-label={tr("Link")} value={b.url || ""} onChange={(e) => setButton(i, { url: e.target.value })} placeholder="https://..." />}
                    {b.type === "PHONE_NUMBER" && <Input className="min-w-[180px] flex-1" aria-label={tr("Phone number")} value={b.phone_number || ""} onChange={(e) => setButton(i, { phone_number: e.target.value })} placeholder="919876543210" />}
                  </div>
                ))}
                <div className="flex flex-wrap gap-3 rounded-lg border border-primary p-4 ring-1 ring-primary/30">{BUTTON_TYPES.map((t) => {
                  const marketingOnly = t.type === "COPY_CODE" && form.category !== "MARKETING";
                  return (
                    <Button key={t.type} type="button" size="sm" aria-label={tr(t.label)} title={marketingOnly ? tr("Copy Code works only with the Marketing category") : `${tr("You can add")}: ${left(t)}`} disabled={marketingOnly || !left(t)} onClick={() => set({ buttons: [...form.buttons, { type: t.type, text: "" }] })}>
                      <Plus className="mr-1.5 h-4 w-4" />{tr(t.label)}<span className="ml-2 grid h-5 min-w-5 place-items-center rounded-full bg-primary-foreground px-1 text-[11px] font-semibold text-primary">{left(t)}</span>
                    </Button>
                  );
                })}</div>
              </div>
            )}
          </Part>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="outline" onClick={onClose}>{tr("Cancel")}</Button>
            <div className="flex items-center gap-3">{missing && <span className="text-xs text-muted-foreground">{missing}</span>}
              <Button disabled={!!missing || send.isPending} onClick={() => send.mutate()}>{send.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{tr("Submit to Meta")}</Button></div>
          </div>
        </CardContent></Card>
        <div className="space-y-3 lg:sticky lg:top-20">
          <PhonePreview title={businessName} message={{ headerFormat: form.headerType === "NONE" ? null : form.headerType, headerText: form.header, image: imageUrl, footer: form.footer, buttons: [...buttons.filter((b) => b.type === "QUICK_REPLY"), ...buttons.filter((b) => b.type !== "QUICK_REPLY")], body: form.body.replace(/\{\{(\d+)\}\}/g, (m, n) => examples[Number(n) - 1] || m) }} />
          <p className="text-center text-xs text-muted-foreground">{tr("The real message may look a little different on the phone.")}</p>
        </div>
      </div>
    </div>
  );
};
