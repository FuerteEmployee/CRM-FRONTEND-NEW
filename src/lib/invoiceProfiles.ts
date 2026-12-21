// Invoice Profiles (Setup > Settings > Invoices): one company letterhead per
// profile — name, address, GSTIN, bank, UPI and terms — for the "GST Tax
// Invoice" PDF format. An invoice picks a profile (invoice.invoice_profile);
// without one the profile marked default is used. Stored as a JSON string in
// the "invoiceProfiles" setting.
import qrcode from "qrcode-generator";

export interface InvoiceProfile {
  id: string;
  label: string;
  companyName: string;
  address: string;
  /** First of gstins — kept for older readers. */
  gstin: string;
  /** Every GST number of this company; an invoice picks one (invoice.invoice_gstin). */
  gstins: string[];
  state: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  upiId: string;
  upiName: string;
  /** Uploaded QR image (data URL). Empty → the QR is made from the UPI ID. */
  qrImage: string;
  terms: string;
  isDefault: boolean;
}

export const emptyInvoiceProfile = (): InvoiceProfile => ({
  id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
  label: "",
  companyName: "",
  address: "",
  gstin: "",
  gstins: [],
  state: "",
  bankName: "",
  accountNumber: "",
  ifsc: "",
  upiId: "",
  upiName: "",
  qrImage: "",
  terms: "",
  isDefault: false,
});

/** The saved setting (JSON string or array) as a clean list. */
export const parseInvoiceProfiles = (raw: unknown): InvoiceProfile[] => {
  let list: unknown = raw;
  if (typeof raw === "string") {
    try { list = raw.trim() ? JSON.parse(raw) : []; } catch { list = []; }
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((p) => p && typeof p === "object")
    .map((p: any) => {
      // Kept as typed (the editor needs empty rows); read through profileGstins().
      const gstins: string[] = Array.isArray(p.gstins) && p.gstins.length ? p.gstins.map((g: unknown) => String(g ?? "")) : (p.gstin ? [String(p.gstin)] : []);
      return {
        ...emptyInvoiceProfile(), ...p,
        id: String(p.id || emptyInvoiceProfile().id),
        gstins, gstin: cleanGstins(gstins)[0] || "",
        qrImage: typeof p.qrImage === "string" && p.qrImage.startsWith("data:image/") ? p.qrImage : "",
        isDefault: !!p.isDefault,
      };
    });
};

const cleanGstins = (list: unknown[]): string[] =>
  [...new Set(list.map((g) => String(g ?? "").trim().toUpperCase()).filter(Boolean))];

/** The invoice's chosen GST number when it is one of the profile's, else the profile's first. */
/** A profile's GST numbers, trimmed, upper-case, no blanks or repeats. */
export const profileGstins = (p: Pick<InvoiceProfile, "gstins" | "gstin"> | null): string[] =>
  p ? cleanGstins(p.gstins?.length ? p.gstins : [p.gstin]) : [];

export const pickGstin = (p: Pick<InvoiceProfile, "gstins" | "gstin"> | null, chosen?: string | null): string => {
  const list = profileGstins(p);
  const want = String(chosen || "").trim().toUpperCase();
  return (want && list.find((g) => g === want)) || list[0] || "";
};

/** The invoice's own profile, else the default one, else the first. */
export const pickInvoiceProfile = (profiles: InvoiceProfile[], id?: string | null): InvoiceProfile | null =>
  (id && profiles.find((p) => p.id === id)) || profiles.find((p) => p.isDefault) || profiles[0] || null;

/** With no profile saved, the letterhead comes from Setup > Settings > Company Information. */
export const companyProfileFallback = (get: (key: string) => unknown): InvoiceProfile => {
  const s = (k: string) => String(get(k) ?? "").trim();
  const cityLine = [s("compCity"), s("compZip")].filter(Boolean).join(" - ");
  return {
    ...emptyInvoiceProfile(),
    id: "company",
    label: s("companyName"),
    companyName: s("companyName").toUpperCase(),
    address: [s("compAddress"), cityLine].filter(Boolean).join("\n").toUpperCase(),
    gstin: s("compVat"),
    state: s("compState"),
    isDefault: true,
  };
};

/** The QR shown for a profile: its uploaded image, else one made from the UPI ID (with the amount). */
export const profileQrHtml = (p: InvoiceProfile | null, size: number, amount?: number, note?: string): string => {
  if (!p) return "";
  if (p.qrImage) return `<img src="${p.qrImage.replace(/"/g, "&quot;")}" alt="QR" width="${size}" height="${size}" style="display:block;width:${size}px;height:${size}px;object-fit:contain" />`;
  return p.upiId?.trim() ? upiQrSvg(upiLink(p, amount, note), size) : "";
};

/** UPI payment link; the amount and invoice number are filled in when known. */
export const upiLink = (p: Pick<InvoiceProfile, "upiId" | "upiName">, amount?: number, note?: string): string => {
  const q = new URLSearchParams({ pa: p.upiId.trim(), pn: (p.upiName || "").trim(), cu: "INR" });
  if (amount && amount > 0) q.set("am", amount.toFixed(2));
  if (note) q.set("tn", note.slice(0, 50));
  return `upi://pay?${q.toString()}`;
};

/** QR code for a UPI link as an inline SVG string (synchronous, works in PDF HTML). */
export const upiQrSvg = (link: string, size = 96): string => {
  const qr = qrcode(0, "M");
  qr.addData(link);
  qr.make();
  const n = qr.getModuleCount();
  let path = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) path += `M${c},${r}h1v1h-1z`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 ${n + 2} ${n + 2}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect x="-1" y="-1" width="${n + 2}" height="${n + 2}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
};
