/**
 * GST Tax Invoice print: size the blank item space so the bill fills whole
 * pages — one page whenever it fits — for the page size and margins actually
 * used. Run inside the print document just before printing.
 *
 * Self-contained on purpose: Invoices.tsx inlines it into the print HTML with
 * Function.prototype.toString, so it must not use anything from outside.
 */
export function fitGstInvoiceToPage(doc: Document, pageHeightMm: number, pageWidthMm: number): void {
  const root = doc.querySelector("[data-gst-invoice]") as HTMLElement | null;
  const filler = doc.querySelector("[data-gst-filler]") as HTMLElement | null;
  if (!root || !filler) return;
  const mm = 96 / 25.4;
  const page = pageHeightMm * mm;
  const safety = 10;
  // Measure at the printed width, so text wraps as it will on paper.
  root.style.width = pageWidthMm + "mm";
  filler.style.height = "40px";
  const height = root.getBoundingClientRect().height;
  // Each further page repeats the header and the item column headings, and
  // loses up to one item row at its foot (rows are not split across pages).
  const repeated = Array.from(root.querySelectorAll("thead"))
    .reduce((h, el) => h + (el as HTMLElement).getBoundingClientRect().height, 0) + 48;
  let pages = 1;
  while (height + (pages - 1) * repeated + safety > pages * page && pages < 50) pages++;
  const spare = pages * page - (height + (pages - 1) * repeated) - safety;
  filler.style.height = Math.max(40, Math.floor(40 + spare)) + "px";
}

/** Printable area of the Preview dialog's print (page size minus 12 mm / 14 mm margins). */
export function previewPrintArea(pageSize: string): { height: number; width: number } {
  const sizes: Record<string, [number, number]> = { a4: [210, 297], letter: [215.9, 279.4], legal: [215.9, 355.6], a5: [148, 210], a3: [297, 420] };
  const [w, h] = sizes[String(pageSize || "A4").trim().split(/\s+/)[0].toLowerCase()] || sizes.a4;
  const landscape = /landscape/i.test(String(pageSize));
  return landscape ? { height: w - 24, width: h - 28 } : { height: h - 24, width: w - 28 };
}
