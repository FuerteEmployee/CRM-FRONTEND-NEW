import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";

/** Red message under a form field. Give it the id that the input's
 *  aria-describedby points to. Renders nothing when there is no error. */
export function FieldError({ id, message, className }: { id: string; message?: string; className?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className={cn("text-xs font-medium text-destructive", className)}>
      {tr(message)}
    </p>
  );
}
