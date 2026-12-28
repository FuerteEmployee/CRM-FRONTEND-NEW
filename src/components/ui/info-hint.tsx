import { Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";

/** Small (i) icon that shows a one-line explanation on hover or focus. */
export function InfoHint({ text, className }: { text: string; className?: string }) {
  // Own provider, so this works anywhere (the app root has one too).
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={tr(text)}
            className={cn("inline-flex align-middle text-muted-foreground/70 hover:text-foreground", className)}
          >
            <Info className="h-3.5 w-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-[260px] text-xs">{tr(text)}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
