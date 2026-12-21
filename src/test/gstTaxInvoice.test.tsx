// "GST Tax Invoice" PDF layout + Invoice Profiles helpers.
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { writeFileSync } from "node:fs";
import { GstTaxInvoiceLayout } from "@/components/invoiceFormatLayouts";
import { fitGstInvoiceToPage, previewPrintArea } from "@/lib/gstInvoiceFit";
import { parseInvoiceProfiles, pickInvoiceProfile, upiLink, upiQrSvg, companyProfileFallback, pickGstin, profileGstins, profileQrHtml } from "@/lib/invoiceProfiles";

const profiles = parseInvoiceProfiles(JSON.stringify([
  { id: "a", label: "Fuerte Developers", companyName: "FUERTE DEVELOPERS", upiId: "7903955297@okbizaxis", upiName: "Fuerte Developers", isDefault: true },
  {
    id: "b", label: "Fuerte Developers Private Limited", companyName: "FUERTE DEVELOPERS PRIVATE LIMITED",
    address: "THE SPIRE 405, 4TH FLOOR, 150 FT RING RD.\nRAJKOT - 360007", gstin: "24AAFCF8326A1Z1",
    bankName: "KOTAK MAHINDRA BANK", accountNumber: "1234567890", ifsc: "KKBK0000001",
    upiId: "fuertedevelopers@kotak", upiName: "FUERTE DEVELOPERS PRIVATE LIMITED",
    terms: "Interest @18% p.a. will be charged if payment is not made within due date.\nSubject to 'RAJKOT' Jurisdiction only. E.&.O.E",
  },
]));

const invoice = {
  number: "GT/203",
  invoice_profile: "b",
  client: { company: "CLASSIC ART", address: "404/405, ONE DWARKA, TAGOR MARG", city: "RAJKOT", zip: "360002", state: "Gujarat", gst_number: "24ADNPD2828F1ZT" },
  items: [
    { description: "PAMPHLET", long_description: "130 GSM FRONT BACK MULTICOLOUR PRINTING (A4 SIZE )", itemHSN: "490110", qty: 5000, rate: 2.2, tax: 18 },
    { description: "VISITING CARD", long_description: "300 GSM MULTICOLOUR PRINTING FRONT BACK", itemHSN: "4909", qty: 2000, rate: 1.5, tax: 18 },
  ],
  subtotal: 14000, total_cgst: 1260, total_sgst: 1260, total: 16520,
};

describe("invoice profiles", () => {
  it("picks the invoice's profile, else the default", () => {
    expect(pickInvoiceProfile(profiles, "b")?.label).toBe("Fuerte Developers Private Limited");
    expect(pickInvoiceProfile(profiles, "")?.label).toBe("Fuerte Developers");
    expect(pickInvoiceProfile(profiles, "gone")?.label).toBe("Fuerte Developers");
    expect(parseInvoiceProfiles("not json")).toEqual([]);
  });

  it("UPI link carries payee, amount and note; QR is an SVG", () => {
    const link = upiLink(profiles[1], 16520, "Invoice GT/203");
    expect(link).toContain("pa=fuertedevelopers%40kotak");
    expect(link).toContain("am=16520.00");
    expect(upiQrSvg(link)).toMatch(/^<svg[\s\S]*<path d="M/);
  });

  it("each of the 2 names gets its own QR", () => {
    const [qrA, qrB] = profiles.map((p) => upiQrSvg(upiLink(p, 16520, "Invoice GT/203")));
    expect(qrA).not.toBe(qrB);
    // Layout prints the chosen profile's QR, not the other one.
    const html = (id: string) => renderToStaticMarkup(
      <GstTaxInvoiceLayout data={{ ...invoice, invoice_profile: id }} date="21-12-2026" profile={pickInvoiceProfile(profiles, id)} />
    );
    expect(html("a")).toContain("7903955297@okbizaxis");
    expect(html("a")).not.toContain("fuertedevelopers@kotak");
    expect(html("b")).toContain("fuertedevelopers@kotak");
    expect(html("b")).not.toContain("7903955297@okbizaxis");
  });
});

describe("GstTaxInvoiceLayout", () => {
  it("renders the printed-bill layout with dynamic data", () => {
    const html = renderToStaticMarkup(
      <GstTaxInvoiceLayout data={invoice} date="19/11/2026" profile={pickInvoiceProfile(profiles, invoice.invoice_profile)} />
    );
    for (const text of [
      "FUERTE DEVELOPERS PRIVATE LIMITED", "TAX INVOICE", "Debit Memo", "Original", "CLASSIC ART", "GT/203", "19/11/2026",
      "24-Gujarat", "24ADNPD2828F1ZT", "GSTIN No.: 24AAFCF8326A1Z1", "5000.000", "11000.00", "3000.00", "14000.00",
      "1260.00", "9.00%", "16,520.00", "Sixteen Thousand Five Hundred Twenty Only", "Two Thousand Five Hundred Twenty Only",
      "KOTAK MAHINDRA BANK", "fuertedevelopers@kotak", "1. Interest @18%", "For, FUERTE DEVELOPERS PRIVATE LIMITED", "(Authorised Signatory)",
    ]) expect(html).toContain(text.replace(/&/g, "&amp;").replace(/'/g, "&#x27;"));
    expect(html).toContain("<svg");
    // Visual check file (not an assertion): open in a browser to compare with the reference PDF.
    if (process.env.GST_INVOICE_HTML) {
      writeFileSync(process.env.GST_INVOICE_HTML, `<html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;padding:38px;width:794px}</style></head><body>${html}</body></html>`);
    }
  });

  it("a long note shrinks the blank item space (bill stays one page)", () => {
    const fillerOf = (html: string) => Number(/<tr style="height:(\d+)px"/.exec(html)?.[1]);
    const short = renderToStaticMarkup(<GstTaxInvoiceLayout data={invoice} date="x" profile={profiles[1]} />);
    const notes = "BANK : KOTAK BANK\n\nACCOUNT NAME : FUERTE DEVELOPERS PRIVATE LIMITED\n\nA/C NO. : 1626888881\n\nIFSC : KKBK0002812";
    const long = renderToStaticMarkup(<GstTaxInvoiceLayout data={{ ...invoice, notes }} date="x" profile={profiles[1]} />);
    expect(fillerOf(short) - fillerOf(long)).toBe(16 * 6);
    // Visual check files (not assertions): printed with the Preview dialog's margins and the print-time fit.
    if (process.env.GST_INVOICE_HTML_LONG) {
      const many = renderToStaticMarkup(<GstTaxInvoiceLayout data={{ ...invoice, notes, items: Array.from({ length: 40 }, (_, i) => ({ ...invoice.items[i % 2] })) }} date="x" profile={profiles[1]} />);
      const page = (body: string) => `<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:A4 portrait;margin:12mm 14mm;@bottom-right{content:"Page " counter(page) " of " counter(pages);font-size:9px}}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0}</style></head><body>${body}<script>(${fitGstInvoiceToPage.toString()})(document, 273, 182);</script></body></html>`;
      writeFileSync(process.env.GST_INVOICE_HTML_LONG, page(long));
      writeFileSync(process.env.GST_INVOICE_HTML_LONG.replace(".html", "_many.html"), page(many));
    }
  });

  it("with no profile saved, the letterhead comes from Company Information", () => {
    const S: Record<string, string> = { companyName: "Fuerte Developers Private Limited", compAddress: "The Spire 405", compCity: "Rajkot", compZip: "360007", compVat: "24AAFCF8326A1Z1" };
    const p = pickInvoiceProfile(parseInvoiceProfiles("[]"), "") || companyProfileFallback((k) => S[k]);
    const html = renderToStaticMarkup(<GstTaxInvoiceLayout data={invoice} date="x" profile={p} />);
    expect(html).toContain("FUERTE DEVELOPERS PRIVATE LIMITED");
    expect(html).toContain("RAJKOT - 360007");
    expect(html).not.toContain("<svg"); // no UPI id → no QR
  });
});

describe("print page area", () => {
  it("Preview print area is the page minus 12 mm / 14 mm margins", () => {
    expect(previewPrintArea("A4 portrait")).toEqual({ height: 273, width: 182 });
    expect(previewPrintArea("letter portrait")).toEqual({ height: 279.4 - 24, width: 215.9 - 28 });
  });
});

describe("GST Tax Invoice print", () => {
  it("every table is a printable-table (the app's print CSS hides the first/last cell of other tables — that printed a blank page)", () => {
    const html = renderToStaticMarkup(
      <GstTaxInvoiceLayout data={invoice} date="19/11/2026" profile={pickInvoiceProfile(profiles, invoice.invoice_profile)} />
    );
    const tables = html.match(/<table[^>]*>/g) || [];
    expect(tables.length).toBeGreaterThan(0);
    for (const t of tables) expect(t).toContain('class="printable-table"');
  });
});

describe("several GST numbers + uploaded QR", () => {
  const multi = parseInvoiceProfiles(JSON.stringify([
    { id: "m", label: "Pvt Ltd", companyName: "FUERTE DEVELOPERS PRIVATE LIMITED", gstins: ["24aafcf8326a1z1", " 27AAFCF8326A1Z5", "", "24AAFCF8326A1Z1"],
      upiId: "fuertedevelopers@kotak", qrImage: "data:image/png;base64,iVBORw0KGgo=" },
  ]))[0];

  it("old profiles with one gstin still work; lists are cleaned", () => {
    expect(profileGstins(profiles[1])).toEqual(["24AAFCF8326A1Z1"]);
    expect(profileGstins(multi)).toEqual(["24AAFCF8326A1Z1", "27AAFCF8326A1Z5"]);
    expect(multi.gstin).toBe("24AAFCF8326A1Z1");
  });

  it("the invoice's chosen GST number is used when it belongs to the profile", () => {
    expect(pickGstin(multi, "27aafcf8326a1z5")).toBe("27AAFCF8326A1Z5");
    expect(pickGstin(multi, "")).toBe("24AAFCF8326A1Z1");
    expect(pickGstin(multi, "09XXXXX0000X1Z1")).toBe("24AAFCF8326A1Z1"); // not this company's → first
    const html = renderToStaticMarkup(<GstTaxInvoiceLayout data={{ ...invoice, invoice_gstin: "27AAFCF8326A1Z5" }} date="x" profile={multi} />);
    expect(html).toContain("GSTIN No.: 27AAFCF8326A1Z5");
  });

  it("an uploaded QR replaces the UPI-made one; non-image data is ignored", () => {
    expect(profileQrHtml(multi, 74)).toMatch(/^<img src="data:image\/png;base64,iVBORw0KGgo="/);
    const html = renderToStaticMarkup(<GstTaxInvoiceLayout data={invoice} date="x" profile={multi} />);
    expect(html).toContain('src="data:image/png;base64,iVBORw0KGgo="');
    expect(html).not.toContain("<svg");
    const bad = parseInvoiceProfiles([{ id: "x", upiId: "a@b", qrImage: "javascript:alert(1)" }])[0];
    expect(bad.qrImage).toBe("");
    expect(profileQrHtml(bad, 74)).toMatch(/^<svg/);
  });
});
