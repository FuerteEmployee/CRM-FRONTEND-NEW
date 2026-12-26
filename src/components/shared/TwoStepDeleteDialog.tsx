import { useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { tr } from "@/lib/i18nText";

interface TwoStepDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** First step title, e.g. "Delete this project?" */
  title: string;
  /** What is being deleted, e.g. the project name or "3 projects". */
  itemLabel?: string;
  /** Runs only after the second confirmation. The dialog stays open (and
   *  disabled) until it settles, and closes only when it succeeds. */
  onConfirm: () => Promise<unknown> | unknown;
}

/**
 * Delete confirmation that asks twice: "Delete X?" → Continue →
 * "Are you absolutely sure?" → Delete. Nothing is deleted on Cancel at
 * either step, and the Delete button is disabled while the call runs so a
 * double click can't send it twice.
 */
export function TwoStepDeleteDialog({ open, onOpenChange, title, itemLabel, onConfirm }: TwoStepDeleteDialogProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);

  // Always start again from step 1 when reopened.
  useEffect(() => {
    if (open) setStep(1);
  }, [open]);

  const close = (next: boolean) => {
    if (busy) return;
    onOpenChange(next);
  };

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch {
      // The caller shows the error; keep the dialog so the user can retry or cancel.
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={close}>
      <AlertDialogContent data-testid="two-step-delete">
        {step === 1 ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>{tr(title)}</AlertDialogTitle>
              {itemLabel && (
                <AlertDialogDescription className="font-semibold text-foreground break-words">{itemLabel}</AlertDialogDescription>
              )}
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{tr("Cancel")}</AlertDialogCancel>
              <Button onClick={() => setStep(2)}>{tr("Continue")}</Button>
            </AlertDialogFooter>
          </>
        ) : (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>{tr("Are you absolutely sure?")}</AlertDialogTitle>
              <AlertDialogDescription>
                {tr("This cannot be undone.")}
                {itemLabel && <span className="block mt-1 font-semibold text-foreground break-words">{itemLabel}</span>}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>{tr("Cancel")}</AlertDialogCancel>
              <Button variant="destructive" onClick={confirm} disabled={busy}>
                {busy && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
                {tr("Delete")}
              </Button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
