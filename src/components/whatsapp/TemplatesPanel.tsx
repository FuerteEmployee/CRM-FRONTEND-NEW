import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, Plus, RefreshCw, Search, Send, Trash2 } from "lucide-react";
import { whatsappCampaignService } from "@/api/services/whatsappCampaign.service";
import { useToast } from "@/hooks/use-toast";
import { usePermissions } from "@/hooks/usePermissions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TablePagination, TableRow } from "@/components/ui/table";
import { PhonePreview, type TemplateButton } from "./PhonePreview";
import { EMPTY_DRAFT, TemplateEditor, type TemplateDraft } from "./TemplateEditor";
import { tr } from "@/lib/i18nText";

interface Template {
  id: string; metaId: string; name: string; label: string; language: string; category: string; status: string; body: string;
  headerFormat?: string | null; headerText?: string; footer?: string; sampleImage?: string; buttons?: TemplateButton[]; rejectedReason?: string; createdAt?: string | null;
}

const PAGE_SIZE = 10;
const STATUS: Record<string, [string, string]> = {
  APPROVED: ["Active", "bg-emerald-50 text-emerald-700 border-emerald-200"],
  PENDING: ["Pending", "bg-amber-50 text-amber-700 border-amber-200"],
  REJECTED: ["Rejected", "bg-red-50 text-red-700 border-red-200"],
  PAUSED: ["Paused", "bg-slate-50 text-slate-600 border-slate-200"],
  DISABLED: ["Disabled", "bg-slate-50 text-slate-600 border-slate-200"],
};
const word = (s = "") => tr(s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " "));
const statusName = (s: string) => (STATUS[s] ? tr(STATUS[s][0]) : word(s));
const typeName = (t: Template) => (!t.headerFormat ? tr("Text") : t.headerFormat === "TEXT" ? tr("Headline text") : word(t.headerFormat));
const selectClass = "h-9 rounded-md border border-input bg-background px-2 text-sm";
const madeOn = (v?: string | null) => (v ? new Date(v).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "-");
const keyOf = (t: Template) => t.metaId || `${t.name}-${t.language}`;

/** Every template of the connected number, with a phone preview of the chosen one. onUse starts a campaign with it. */
export function TemplatesPanel({ onUse, businessName }: { onUse?: (templateId: string) => void; businessName?: string }) {
  const { toast } = useToast();
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<TemplateDraft | null>(null);
  const [selected, setSelected] = useState("");
  const [removing, setRemoving] = useState<Template | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => { setPage(1); }, [search, status, type, category]);

  const { data, isLoading, error, refetch } = useQuery<any>({ queryKey: ["whatsapp-templates-all"], queryFn: () => whatsappCampaignService.getAllTemplates() });
  const all: Template[] = data?.data || [];
  const options = (get: (t: Template) => string) => [...new Set(all.map(get).filter(Boolean))].sort();
  const q = search.trim().toLowerCase();
  const shown = all.filter((t) => (!status || t.status === status) && (!type || typeName(t) === type) && (!category || t.category === category) && (!q || `${t.name} ${t.label} ${t.body}`.toLowerCase().includes(q)));
  const rows = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const current = shown.find((t) => keyOf(t) === selected) || rows[0];

  // Always asks Meta again, skipping the 5-minute server cache.
  const refresh = async () => {
    setRefreshing(true);
    try {
      await whatsappCampaignService.getAllTemplates(true);
      await refetch();
      queryClient.invalidateQueries({ queryKey: ["whatsapp-templates"] });
    } catch (err) {
      toast({ title: tr("Could not refresh"), description: (err as Error).message, variant: "destructive" });
    } finally {
      setRefreshing(false);
    }
  };

  const remove = useMutation({
    mutationFn: (t: Template) => whatsappCampaignService.deleteTemplate(t.metaId),
    onSuccess: () => {
      toast({ title: tr("Template deleted") });
      setRemoving(null);
      queryClient.invalidateQueries({ queryKey: ["whatsapp-templates-all"] });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-templates"] });
    },
    onError: (err: Error) => toast({ title: tr("Delete failed"), description: err.message, variant: "destructive" }),
  });

  // The copy needs its own name; a header image has to be chosen again.
  const copy = (t: Template) => setDraft({
    ...EMPTY_DRAFT, name: `${t.name}_copy`, category: t.category === "UTILITY" ? "UTILITY" : "MARKETING", language: t.language, body: t.body, footer: t.footer || "",
    headerType: t.headerFormat === "TEXT" ? "TEXT" : t.headerFormat === "IMAGE" ? "IMAGE" : "NONE", header: t.headerText || "",
    buttons: (t.buttons || []).filter((b) => ["QUICK_REPLY", "URL", "PHONE_NUMBER", "COPY_CODE"].includes(b.type)),
  });

  if (draft) return <TemplateEditor initial={draft} businessName={businessName} onClose={() => setDraft(null)} />;

  const pick = (label: string, value: string, set: (v: string) => void, list: string[], name: (v: string) => string) => (
    <select aria-label={label} className={selectClass} value={value} onChange={(e) => set(e.target.value)}><option value="">{label}</option>{list.map((v) => <option key={v} value={v}>{name(v)}</option>)}</select>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" className="h-9 w-9" aria-label={tr("Refresh")} title={tr("Refresh")} onClick={refresh} disabled={refreshing}><RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /></Button>
        <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="h-9 w-[220px] pl-9" placeholder={tr("Search template")} value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        {pick(tr("All status"), status, setStatus, options((t) => t.status), statusName)}
        {pick(tr("All types"), type, setType, options(typeName), (v) => v)}
        {pick(tr("All categories"), category, setCategory, options((t) => t.category), word)}
        {can("WhatsApp", "Create") && <Button className="ml-auto h-9" onClick={() => setDraft(EMPTY_DRAFT)}><Plus className="mr-1 h-4 w-4" />{tr("Create Template")}</Button>}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="overflow-hidden">
          <Table>
            <TableHeader><TableRow><TableHead>{tr("Template name")}</TableHead><TableHead>{tr("Status")}</TableHead><TableHead>{tr("Type")}</TableHead><TableHead>{tr("Category")}</TableHead><TableHead>{tr("Language")}</TableHead><TableHead>{tr("Created At")}</TableHead><TableHead className="text-right">{tr("Actions")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {isLoading ? <TableEmpty colSpan={7}><Loader2 className="mx-auto h-5 w-5 animate-spin" /></TableEmpty>
                : error ? <TableEmpty colSpan={7}><span className="text-destructive">{(error as Error).message}</span></TableEmpty>
                : !rows.length ? <TableEmpty colSpan={7}>{all.length ? tr("No templates match these filters.") : data?.message ? tr("Connect a WhatsApp number first (Connect tab).") : tr("No templates yet. Press Create Template to make the first one.")}</TableEmpty>
                : rows.map((t) => (
                  <TableRow key={keyOf(t)} data-state={current && keyOf(current) === keyOf(t) ? "selected" : undefined} className="cursor-pointer" onClick={() => setSelected(keyOf(t))}>
                    <TableCell><button type="button" className="text-left font-semibold text-primary hover:underline">{t.label}</button>{t.status === "REJECTED" && t.rejectedReason && <span className="block text-xs text-red-600">{tr("Meta:")} {word(t.rejectedReason)}</span>}</TableCell>
                    <TableCell><Badge variant="outline" className={STATUS[t.status]?.[1] || ""}>{statusName(t.status)}</Badge></TableCell>
                    <TableCell>{typeName(t)}</TableCell><TableCell>{word(t.category)}</TableCell><TableCell>{t.language}</TableCell><TableCell className="whitespace-nowrap text-muted-foreground">{madeOn(t.createdAt)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                      {onUse && can("WhatsApp", "Create") && <Button size="icon" variant="ghost" className="h-8 w-8" disabled={t.status !== "APPROVED"} aria-label={`${tr("Send in a campaign")}: ${t.label}`} title={tr("Send in a campaign")} onClick={() => onUse(t.id)}><Send className="h-4 w-4 text-primary" /></Button>}
                      {can("WhatsApp", "Create") && <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`${tr("Make a copy")}: ${t.label}`} title={tr("Make a copy")} onClick={() => copy(t)}><Copy className="h-4 w-4 text-primary" /></Button>}
                      {can("WhatsApp", "Delete") && t.metaId && <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`${tr("Delete")}: ${t.label}`} title={tr("Delete")} onClick={() => setRemoving(t)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
          <TablePagination page={page} pageSize={PAGE_SIZE} total={shown.length} onPageChange={setPage} />
        </Card>
        <PhonePreview title={businessName} message={current ? { headerFormat: current.headerFormat, headerText: current.headerText, image: current.sampleImage, body: current.body, footer: current.footer, buttons: current.buttons } : null} />
      </div>

      <Dialog open={!!removing} onOpenChange={(v) => !v && setRemoving(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{tr("Delete this template?")} {removing?.label} ({removing?.language})</DialogTitle>
            <DialogDescription>{tr("It is deleted from your WhatsApp account at Meta too and can't be brought back. If it was approved, the same name can't be used again for 30 days.")}</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="outline" onClick={() => setRemoving(null)}>{tr("Cancel")}</Button><Button variant="destructive" disabled={remove.isPending} onClick={() => removing && remove.mutate(removing)}>{remove.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{tr("Delete")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
