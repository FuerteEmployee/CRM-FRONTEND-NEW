// Text with clickable links: web addresses open in a new tab, e-mail addresses
// open the mail app, phone numbers start a call (mobile). Only plain React
// text / <a> elements are made — nothing in the text is ever run as HTML or code.
import { Fragment } from "react";
import { linkifyParts, linkTitle } from "@/lib/linkify";

export { linkifyParts } from "@/lib/linkify";
export type { TextPart } from "@/lib/linkify";

const LINK_CLASS = "underline underline-offset-2 font-medium";

/** Just the text + links, no wrapper — drop it inside any <p>/<div>/<span>. */
export function Linkify({ text, linkClassName = `${LINK_CLASS} text-primary` }: { text?: string | null; linkClassName?: string }) {
  if (text === null || text === undefined || text === "") return null;
  const parts = linkifyParts(String(text));
  return (
    <>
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
            title={linkTitle(p)}
          >
            {p.text}
          </a>
        ),
      )}
    </>
  );
}

type Props = { text: string; className?: string; linkClassName?: string };

/** Chat bubble text: a <p> with the links (the bubble sets the link colour). */
export function LinkifiedText({ text, className, linkClassName = LINK_CLASS }: Props) {
  return (
    <p className={className}>
      <Linkify text={text} linkClassName={linkClassName} />
    </p>
  );
}
