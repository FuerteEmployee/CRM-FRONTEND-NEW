// Setup > Settings > Invoices > Invoice Profiles: one block per company
// letterhead used by the "GST Tax Invoice" PDF — name, address, GST numbers
// (several; the invoice picks one), bank, UPI QR (an uploaded image, else made
// from the UPI ID) and default terms. Saved with the page's
// Save button as the "invoiceProfiles" setting.
import { Plus, Trash2, Star, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { emptyInvoiceProfile, parseInvoiceProfiles, profileQrHtml, type InvoiceProfile } from "@/lib/invoiceProfiles";
import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";

type Field = { key: keyof InvoiceProfile; label: string; placeholder?: string };
const FIELDS: Field[] = [
  { key: "label", label: "Profile name", placeholder: "Fuerte Developers" },
  { key: "companyName", label: "Company name (invoice header)", placeholder: "FUERTE DEVELOPERS" },
  { key: "state", label: "State", placeholder: "Gujarat" },
  { key: "bankName", label: "Bank name" },
  { key: "accountNumber", label: "Bank A/c. No." },
  { key: "ifsc", label: "RTGS/IFSC Code" },
  { key: "upiId", label: "UPI ID (for the QR)", placeholder: "name@bank" },
  { key: "upiName", label: "UPI payee name" },
];

// Uploaded QR images are shrunk to at most 400 px (PNG) before they are saved in the setting.
const readQrImage = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) return reject(new Error("Please choose an image file."));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 400 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) { URL.revokeObjectURL(url); return reject(new Error("Could not read the image.")); }
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read the image.")); };
    img.src = url;
  });

export function InvoiceProfilesEditor({ value, onChange }: { value: unknown; onChange: (v: InvoiceProfile[]) => void }) {
  const list = parseInvoiceProfiles(value);
  const set = (id: string, patch: Partial<InvoiceProfile>) => onChange(list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const makeDefault = (id: string) => onChange(list.map((p) => ({ ...p, isDefault: p.id === id })));
  const remove = (id: string) => {
    const left = list.filter((p) => p.id !== id);
    if (left.length && !left.some((p) => p.isDefault)) left[0] = { ...left[0], isDefault: true };
    onChange(left);
  };
  const uploadQr = async (id: string, file?: File) => {
    if (!file) return;
    try { set(id, { qrImage: await readQrImage(file) }); }
    catch (e: any) { toast.error(e?.message || tr("Could not read the image.")); }
  };
  const setGstins = (p: InvoiceProfile, gstins: string[]) => set(p.id, { gstins, gstin: gstins.map((g) => g.trim()).find(Boolean)?.toUpperCase() || "" });
  const add = () => onChange([...list, { ...emptyInvoiceProfile(), isDefault: list.length === 0 }]);

  return (
    <div className="space-y-3" data-testid="invoice-profiles">
      <div>
        <Label className="text-sm font-semibold">{tr("Invoice Profiles")}</Label>
        <p className="text-xs text-muted-foreground">
          {tr("Used by the \"GST Tax Invoice\" PDF format: company header, bank, UPI QR and terms. Pick a profile on each invoice; otherwise the default one is used.")}
        </p>
      </div>

      {list.map((p) => (
        <div key={p.id} className={cn("rounded-xl border p-4 space-y-3", p.isDefault && "border-primary/60")} data-testid="invoice-profile">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-sm">{p.label || p.companyName || tr("New profile")}</p>
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant={p.isDefault ? "default" : "outline"} className="h-7 gap-1 text-xs" onClick={() => makeDefault(p.id)}>
                <Star className="h-3 w-3" /> {p.isDefault ? tr("Default") : tr("Make default")}
              </Button>
              <Button type="button" size="sm" variant="ghost" className="h-7 text-destructive" onClick={() => remove(p.id)} aria-label={tr("Remove profile")}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto]">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <div key={f.key} className="space-y-1">
                  <Label className="text-xs">{tr(f.label)}</Label>
                  <Input
                    value={String(p[f.key] ?? "")}
                    placeholder={f.placeholder}
                    onChange={(e) => set(p.id, { [f.key]: e.target.value } as Partial<InvoiceProfile>)}
                    className="h-9"
                    aria-label={tr(f.label)}
                  />
                </div>
              ))}
              <div className="space-y-1 sm:col-span-2" data-testid="profile-gstins">
                <Label className="text-xs">{tr("GST Numbers")}</Label>
                {(p.gstins.length ? p.gstins : [""]).map((g, i, all) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input
                      value={g}
                      placeholder="24AAFCF8326A1Z1"
                      onChange={(e) => setGstins(p, all.map((x, j) => (j === i ? e.target.value.toUpperCase() : x)))}
                      className="h-9 font-mono"
                      aria-label={`${tr("GST Number")} ${i + 1}`}
                    />
                    {all.length > 1 && (
                      <Button type="button" size="sm" variant="ghost" className="h-9 px-2 text-destructive" onClick={() => setGstins(p, all.filter((_, j) => j !== i))} aria-label={tr("Remove GST number")}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
                <Button type="button" size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setGstins(p, [...(p.gstins.length ? p.gstins : [""]), ""])}>
                  <Plus className="h-3 w-3" /> {tr("Add GST number")}
                </Button>
                <p className="text-[11px] text-muted-foreground">{tr("The first one is used unless the invoice picks another.")}</p>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">{tr("Address (one line per row)")}</Label>
                <Textarea rows={2} value={p.address} onChange={(e) => set(p.id, { address: e.target.value })} aria-label={tr("Address")} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">{tr("Default Terms & Condition (one per row)")}</Label>
                <Textarea rows={3} value={p.terms} onChange={(e) => set(p.id, { terms: e.target.value })} aria-label={tr("Terms")} />
              </div>
            </div>
            <div className="flex flex-col items-center gap-1 text-center">
              <Label className="text-xs">{tr("QR Code")}</Label>
              {p.qrImage || p.upiId.trim() ? (
                <div className="rounded-lg border bg-white p-2" data-testid="profile-qr" dangerouslySetInnerHTML={{ __html: profileQrHtml(p, 120) }} />
              ) : (
                <div className="flex h-[138px] w-[138px] items-center justify-center rounded-lg border border-dashed text-[11px] text-muted-foreground">
                  {tr("Enter a UPI ID or upload a QR")}
                </div>
              )}
              <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-xs hover:bg-muted">
                <Upload className="h-3 w-3" /> {p.qrImage ? tr("Change QR") : tr("Upload QR")}
                <input type="file" accept="image/*" className="hidden" aria-label={tr("Upload QR")}
                  onChange={(e) => { uploadQr(p.id, e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              {p.qrImage && (
                <Button type="button" size="sm" variant="ghost" className="h-7 gap-1 text-xs text-destructive" onClick={() => set(p.id, { qrImage: "" })}>
                  <X className="h-3 w-3" /> {tr("Remove uploaded QR")}
                </Button>
              )}
              <p className="max-w-[150px] text-[10px] text-muted-foreground">
                {p.qrImage ? tr("This uploaded QR is printed on the invoice.") : tr("Made from the UPI ID; on the invoice it also carries the amount.")}
              </p>
            </div>
          </div>
        </div>
      ))}

      <Button type="button" variant="outline" size="sm" className="gap-1" onClick={add}>
        <Plus className="h-4 w-4" /> {tr("Add profile")}
      </Button>
    </div>
  );
}
