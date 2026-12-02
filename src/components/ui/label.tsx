import * as React from "react";
import * as LabelPrimitive from "@radix-ui/react-label";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const labelVariants = cva("text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70");

/** "*" on its own — as text, or as a small <span>/<sup> holding only "*". */
const isStarNode = (n: React.ReactNode) => {
  if (typeof n === "string") return n.trim() === "*";
  if (!React.isValidElement(n)) return false;
  const kids = (n.props as any)?.children;
  return (n.type === "span" || n.type === "sup" || n.type === "abbr") && typeof kids === "string" && kids.trim() === "*";
};

/**
 * Required fields: the red "*" always comes BEFORE the label text, in red,
 * the same in every form. Forms wrote it many ways ("Name *",
 * "Name <span>*</span>", "<span>*</span> Name") — all of them are read here
 * and drawn one way. Returns the label without its "*" and whether it had one.
 */
export function splitRequiredMark(children: React.ReactNode): { parts: React.ReactNode[]; marked: boolean } {
  const parts = React.Children.toArray(children);
  let marked = false;
  const trimEmpty = () => {
    while (parts.length && typeof parts[parts.length - 1] === "string" && !(parts[parts.length - 1] as string).trim()) parts.pop();
    while (parts.length && typeof parts[0] === "string" && !(parts[0] as string).trim()) parts.shift();
  };
  trimEmpty();
  // leading "*"
  if (parts.length && isStarNode(parts[0])) { parts.shift(); marked = true; }
  else if (typeof parts[0] === "string" && /^\s*\*\s*/.test(parts[0])) { parts[0] = (parts[0] as string).replace(/^\s*\*\s*/, ""); marked = true; }
  trimEmpty();
  // trailing "*"
  const last = parts[parts.length - 1];
  if (parts.length && isStarNode(last)) { parts.pop(); marked = true; }
  else if (typeof last === "string" && /\s*\*\s*$/.test(last)) { parts[parts.length - 1] = last.replace(/\s*\*\s*$/, ""); marked = true; }
  trimEmpty();
  // The space that stood next to the "*" goes with it.
  if (marked && typeof parts[0] === "string") parts[0] = (parts[0] as string).trimStart();
  if (marked && typeof parts[parts.length - 1] === "string") parts[parts.length - 1] = (parts[parts.length - 1] as string).trimEnd();
  return { parts, marked };
}

const CONTROL = "input:not([type=hidden]):not([type=checkbox]):not([type=radio]),textarea,select";

/** The one field this label belongs to: htmlFor, a field inside it, or the only field next to it. */
const controlOf = (label: HTMLLabelElement): Element | null => {
  if (label.htmlFor) return document.getElementById(label.htmlFor);
  const inside = label.querySelector(CONTROL);
  if (inside) return inside;
  const box = label.parentElement;
  if (!box) return null;
  const all = box.querySelectorAll(CONTROL);
  return all.length === 1 ? all[0] : null;
};
const isRequired = (el: Element | null) =>
  !!el && ((el as HTMLInputElement).required || el.getAttribute("aria-required") === "true");

type LabelProps = React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> &
  VariantProps<typeof labelVariants> & {
    /** Show the red "*" (also shown by itself when the field is `required`). */
    required?: boolean;
  };

const Label = React.forwardRef<React.ElementRef<typeof LabelPrimitive.Root>, LabelProps>(
  ({ className, children, required, ...props }, ref) => {
    const own = React.useRef<HTMLLabelElement | null>(null);
    const setRef = (el: HTMLLabelElement | null) => {
      own.current = el;
      if (typeof ref === "function") ref(el);
      else if (ref) (ref as React.MutableRefObject<HTMLLabelElement | null>).current = el;
    };
    const { parts, marked } = splitRequiredMark(children);
    // A field marked `required` in the form gets the "*" even when the label forgot it.
    const [fieldRequired, setFieldRequired] = React.useState(false);
    React.useLayoutEffect(() => {
      if (!own.current) return;
      const r = isRequired(controlOf(own.current));
      if (r !== fieldRequired) setFieldRequired(r);
    });
    const star = required || marked || fieldRequired;
    const isFlex = /(^|\s)(inline-)?flex(\s|$)/.test(String(className || ""));
    return (
      <LabelPrimitive.Root ref={setRef} className={cn(labelVariants(), className)} {...props}>
        {star && (
          <span className={cn("text-red-500", !isFlex && "mr-1")} aria-hidden="true" data-required-mark="">*</span>
        )}
        {parts}
      </LabelPrimitive.Root>
    );
  },
);
Label.displayName = LabelPrimitive.Root.displayName;

export { Label };
