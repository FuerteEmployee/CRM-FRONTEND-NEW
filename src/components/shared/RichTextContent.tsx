import { useMemo, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { isRichTextEmpty, toDisplayHtml } from "@/lib/richText";

interface RichTextContentProps {
  value?: string | null;
  className?: string;
  /** Rendered instead of the content when the value is empty. */
  empty?: ReactNode;
}

/**
 * Read-only, sanitized view of <RichTextEditor /> output. Plain-text values keep
 * their line breaks; web addresses, e-mails and phone numbers are clickable.
 */
export const RichTextContent = ({ value, className, empty = null }: RichTextContentProps) => {
  const html = useMemo(() => toDisplayHtml(value), [value]);
  if (isRichTextEmpty(value)) return <>{empty}</>;
  return (
    <div
      className={cn("rte-content", className)}
      // A link click must not also trigger a clickable card / row around it.
      onClick={(e) => { if ((e.target as HTMLElement).closest("a")) e.stopPropagation(); }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
