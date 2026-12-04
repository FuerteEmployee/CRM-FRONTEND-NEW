// Chat message text with clickable links: web addresses open in a new tab,
// e-mail addresses open the mail app, phone numbers start a call (mobile).
// Only plain React text / <a> elements are made — nothing in a message is
// ever run as HTML or code.
import { Fragment } from "react";

export type TextPart =
  | { type: "text"; text: string }
  | { type: "url" | "email" | "phone"; text: string; href: string };

// 1 = web address, 2 = e-mail, 3 = phone (10–13 digits, may have +, spaces, dashes).
const TOKEN = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)|((?<![\w\-/.])\+?\d[\d -]{8,15}\d(?![\w\-/]))/gi;

/** Trailing ".", ",", ")" etc. belong to the sentence, not the link. */
const trimUrl = (url: string) => {
  let u = url.replace(/[.,!?;:'"]+$/, "");
  while (u.endsWith(")") && (u.match(/\(/g) || []).length < (u.match(/\)/g) || []).length) u = u.slice(0, -1);
  return u;
};

export function linkifyParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  const push = (t: string) => {
    if (!t) return;
    const prev = parts[parts.length - 1];
    if (prev?.type === "text") prev.text += t;
    else parts.push({ type: "text", text: t });
  };
  for (const m of String(text || "").matchAll(TOKEN)) {
    const start = m.index ?? 0;
    let raw = m[0];
    let part: TextPart | null = null;
    if (m[1]) {
      raw = trimUrl(raw);
      part = { type: "url", text: raw, href: /^https?:\/\//i.test(raw) ? raw : `https://${raw}` };
    } else if (m[2]) {
      raw = raw.replace(/\.+$/, "");
      part = { type: "email", text: raw, href: `mailto:${raw}` };
    } else if (m[3]) {
      const digits = raw.replace(/\D/g, "");
      if (digits.length >= 10 && digits.length <= 13) {
        part = { type: "phone", text: raw, href: `tel:${raw.trim().startsWith("+") ? "+" : ""}${digits}` };
      }
    }
    if (!part) continue; // e.g. a number that is not a phone number: stays text
    push(text.slice(last, start));
    parts.push(part);
    last = start + raw.length;
  }
  push(String(text || "").slice(last));
  return parts;
}

type Props = { text: string; className?: string; linkClassName?: string };

export function LinkifiedText({ text, className, linkClassName = "underline underline-offset-2 font-medium" }: Props) {
  const parts = linkifyParts(text);
  return (
    <p className={className}>
      {parts.map((p, i) =>
        p.type === "text" ? (
          <Fragment key={i}>{p.text}</Fragment>
        ) : (
          <a
            key={i}
            href={p.href}
            className={`${linkClassName} break-all`}
            {...(p.type === "url" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            onClick={(e) => e.stopPropagation()}
            title={p.type === "url" ? `Open ${p.href}` : p.type === "email" ? `Email ${p.text}` : `Call ${p.text}`}
          >
            {p.text}
          </a>
        ),
      )}
    </p>
  );
}
