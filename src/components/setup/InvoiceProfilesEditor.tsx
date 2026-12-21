// Setup > Settings > Invoices > Invoice Profiles: one block per company
// letterhead used by the "GST Tax Invoice" PDF — name, address, GSTIN, bank,
// UPI (QR is made from the UPI ID) and default terms. Saved with the page's
// Save button as the "invoiceProfiles" setting.
import { Plus, Trash2, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { emptyInvoiceProfile, parseInvoiceProfiles, upiLink, upiQrSvg, type InvoiceProfile } from "@/lib/invoiceProfiles";
import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";

type Field = { key: keyof InvoiceProfile; label: string; placeholder?: string };
const FIELDS: Field[] = [
  { key: "label", label: "Profile name", placeholder: "Fuerte Developers" },
  { key: "companyName", label: "Company name (invoice header)", placeholder: "FUERTE DEVELOPERS" },
  { key: "gstin", label: "GSTIN", placeholder: "24AAFCF8326A1Z1" },
  { key: "state", label: "State", placeholder: "Gujarat" },
  { key: "bankName", label: "Bank name" },
  { key: "accountNumber", label: "Bank A/c. No." },
  { key: "ifsc", label: "RTGS/IFSC Code" },
  { key: "upiId", label: "UPI ID (for the QR)", placeholder: "name@bank" },
  { key: "upiName", label: "UPI payee name" },
];

export function InvoiceProfilesEditor({ value, onChange }: { value: unknown; onChange: (v: InvoiceProfile[]) => void }) {
  const list = parseInvoiceProfiles(value);
  const set = (id: string, patch: Partial<InvoiceProfile>) => onChange(list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const makeDefault = (id: string) => onChange(list.map((p) => ({ ...p, isDefault: p.id === id })));
  const remove = (id: string) => {
    const left = list.filter((p) => p.id !== id);
    if (left.length && !left.some((p) => p.isDefault)) left[0] = { ...left[0], isDefault: true };
    onChange(left);
  };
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
              <Label className="text-xs">{tr("UPI QR")}</Label>
              {p.upiId.trim() ? (
                <div className="rounded-lg border bg-white p-2" dangerouslySetInnerHTML={{ __html: upiQrSvg(upiLink(p), 120) }} />
              ) : (
                <div className="flex h-[138px] w-[138px] items-center justify-center rounded-lg border border-dashed text-[11px] text-muted-foreground">
                  {tr("Enter a UPI ID")}
                </div>
              )}
              <p className="max-w-[140px] text-[10px] text-muted-foreground">{tr("On the invoice the QR also carries the amount.")}</p>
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
