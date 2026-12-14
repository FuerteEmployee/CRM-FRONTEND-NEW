import DOMPurify from "dompurify";
import { linkifyParts, linkTitle } from "./linkify";

// Helpers for the HTML produced by <RichTextEditor />. Older records were saved
// from plain <textarea>s, so every reader must accept both plain text and HTML.

const HTML_TAG_RE = /<\/?[a-z][a-z0-9]*\b[^>]*>/i;

export const looksLikeHtml = (value?: string | null): boolean => !!value && HTML_TAG_RE.test(value);

export const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const plainTextToHtml = (text: string): string => escapeHtml(text).replace(/\r?\n/g, "<br>");

let hooksInstalled = false;
const installHooks = () => {
  if (hooksInstalled) return;
  hooksInstalled = true;
  // Links opened in a new tab must not get a handle on the CRM window.
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A" && node.getAttribute("target") === "_blank") {
      node.setAttribute("rel", "noopener noreferrer");
    }
  });
};

const BASE_CONFIG = {
  ADD_ATTR: ["target"],
  FORBID_TAGS: ["style", "script", "iframe", "object", "embed", "form", "input", "button", "textarea", "select", "meta", "link"],
  FORBID_ATTR: ["id"],
};

/** Strips scripts/handlers from user HTML while keeping formatting (styles, tables, data-* checklist state, data: images). */
export const sanitizeRichHtml = (html: string, { forPaste = false }: { forPaste?: boolean } = {}): string => {
  installHooks();
  return DOMPurify.sanitize(html, {
    ...BASE_CONFIG,
    FORBID_ATTR: forPaste ? [...BASE_CONFIG.FORBID_ATTR, "class"] : BASE_CONFIG.FORBID_ATTR,
  }) as string;
};

/** Value from the API (plain text or HTML) -> safe HTML for display/editing. */
export const toRichHtml = (value?: string | null): string => {
  if (!value) return "";
  return looksLikeHtml(value) ? sanitizeRichHtml(value) : plainTextToHtml(value);
};

// Text inside these is never turned into a link (already a link / code sample).
const NO_LINKIFY = new Set(["A", "CODE", "PRE", "SCRIPT", "STYLE", "TEXTAREA"]);

/**
 * Safe display HTML with clickable links: web addresses, e-mails and phone
 * numbers typed as plain text become <a> tags, and every web link (typed or
 * made with the editor's link button) opens in a new tab. For read-only views
 * only — the saved value is never changed.
 */
export const toDisplayHtml = (value?: string | null): string => {
  const html = toRichHtml(value);
  if (!html || typeof DOMParser === "undefined") return html;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");

  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    let el = n.parentElement;
    let skip = false;
    while (el && el !== doc.body) {
      if (NO_LINKIFY.has(el.tagName)) { skip = true; break; }
      el = el.parentElement;
    }
    if (!skip && /[@.]|\d{5}/.test(n.nodeValue || "")) textNodes.push(n as Text);
  }
  for (const node of textNodes) {
    const parts = linkifyParts(node.nodeValue || "");
    if (!parts.some((p) => p.type !== "text")) continue;
    const frag = doc.createDocumentFragment();
    for (const p of parts) {
      if (p.type === "text") { frag.appendChild(doc.createTextNode(p.text)); continue; }
      const a = doc.createElement("a");
      a.setAttribute("href", p.href);
      a.setAttribute("title", linkTitle(p));
      a.textContent = p.text;
      frag.appendChild(a);
    }
    node.replaceWith(frag);
  }
  doc.body.querySelectorAll("a[href]").forEach((a) => {
    if (/^https?:\/\//i.test(a.getAttribute("href") || "")) {
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
    }
  });
  return doc.body.innerHTML;
};

const BLOCK_SELECTOR ="p,div,li,h1,h2,h3,h4,h5,h6,blockquote,pre,tr,table,ul,ol,hr";

/** Value (plain text or HTML) -> readable plain text, for table cells, exports, PDFs and previews. */
export const htmlToPlainText = (value?: string | null): string => {
  if (!value) return "";
  if (!looksLikeHtml(value)) return value;
  if (typeof DOMParser === "undefined") return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

  const doc = new DOMParser().parseFromString(sanitizeRichHtml(value), "text/html");
  doc.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
  doc.querySelectorAll('ul[data-type="checklist"] > li').forEach((li) => {
    li.prepend(li.getAttribute("data-checked") === "true" ? "[x] " : "[ ] ");
  });
  doc.querySelectorAll("ul:not([data-type]) > li").forEach((li) => li.prepend("• "));
  doc.querySelectorAll("ol").forEach((ol) => {
    Array.from(ol.children).forEach((li, i) => li.prepend(`${i + 1}. `));
  });
  doc.querySelectorAll("td,th").forEach((cell) => cell.append("\t"));
  doc.querySelectorAll(BLOCK_SELECTOR).forEach((el) => el.append("\n"));

  return (doc.body.textContent || "")
    .replace(/ /g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

/** True when the value has no visible content (empty editor output like "<div><br></div>"). */
export const isRichTextEmpty = (value?: string | null): boolean => {
  if (!value) return true;
  if (/<(img|table|hr)\b/i.test(value)) return false;
  return htmlToPlainText(value).replace(/​/g, "").trim() === "";
};
