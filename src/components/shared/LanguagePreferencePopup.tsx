import { useEffect, useState } from "react";
import { Check, Languages } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { usePermissionContext } from "@/context/PermissionContext";
import { useSettings } from "@/context/SettingsContext";
import { MAIN_LANGUAGES, applyAppLanguage, currentAppLanguage } from "@/lib/appLanguage";
import { cn } from "@/lib/utils";

// The portal has no real login yet, so a customer's choice is kept in the browser.
const CLIENT_PICKED_KEY = "crm_client_language_set";

const readFlag = (key: string) => {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return true; // storage blocked: don't nag on every page
  }
};

// Every page mounts its own layout (and this popup): remember a pick made in
// this tab until the user record from the server carries it.
let pickedByUserId: string | null = null;

const startChoice = () => {
  const cur = currentAppLanguage();
  return MAIN_LANGUAGES.find((l) => l.code === cur || l.code === cur.split("-")[0])?.code || "en";
};

/**
 * First-time language popup (English / ગુજરાતી / हिंदी).
 * - staff: asked once; the choice is saved on their record and applied on every
 *   later login and device, so the popup never shows again.
 * - client (customer portal): asked once per browser.
 * Not shown when Setup > Localization > Disable Languages is on.
 */
export function LanguagePreferencePopup({ mode = "staff" }: { mode?: "staff" | "client" }) {
  // Both hooks call useContext first and only then throw when their provider
  // is missing (some screens/tests render the layout alone): then stay hidden.
  let user: any = null;
  let languagesDisabled = true;
  try {
    user = usePermissionContext().user;
    const { getSetting } = useSettings();
    languagesDisabled = [true, 1, "1", "true"].includes(getSetting("locDisableLanguages", false));
  } catch {
    /* no provider */
  }
  const saved = mode === "staff" ? String((user as any)?.preferred_language || "") : "";
  const [done, setDone] = useState(false);
  const [choice, setChoice] = useState(startChoice);

  // A language saved earlier (maybe on another device) wins over this browser's.
  useEffect(() => {
    if (mode !== "staff" || !saved || languagesDisabled) return;
    if (currentAppLanguage() !== saved) applyAppLanguage(saved, { userPicked: true, persist: false });
  }, [mode, saved, languagesDisabled]);

  const needsChoice =
    !done && !languagesDisabled &&
    (mode === "staff"
      ? !!user && !saved && pickedByUserId !== String((user as any)._id)
      : !readFlag(CLIENT_PICKED_KEY));
  if (!needsChoice) return null;

  const confirm = () => {
    // Staff: also saved on their record (applyAppLanguage persists a user pick).
    applyAppLanguage(choice, { userPicked: true, persist: mode === "staff" });
    if (mode === "client") {
      try {
        localStorage.setItem(CLIENT_PICKED_KEY, "1");
      } catch {
        /* storage blocked */
      }
    }
    if (mode === "staff") pickedByUserId = String((user as any)?._id);
    setDone(true);
  };

  return (
    <Dialog open onOpenChange={() => { /* a language must be picked */ }}>
      <DialogContent
        className="sm:max-w-md [&>button.absolute]:hidden"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="items-center text-center sm:text-center">
          <div className="mb-1 inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Languages className="h-5 w-5" />
          </div>
          <DialogTitle className="text-lg">Choose your language</DialogTitle>
          <DialogDescription className="space-y-0.5">
            <span className="block">તમારી ભાષા પસંદ કરો · अपनी भाषा चुनें</span>
            <span className="block text-xs">You can change it later from your Profile.</span>
          </DialogDescription>
        </DialogHeader>

        <div role="radiogroup" aria-label="Language" className="grid gap-2 py-2">
          {MAIN_LANGUAGES.map((l) => {
            const active = l.code === choice;
            return (
              <button
                key={l.code}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setChoice(l.code)}
                className={cn(
                  "flex items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors",
                  active ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:bg-muted/50",
                )}
              >
                <span>
                  <span className="block text-base font-semibold">{l.native}</span>
                  {l.native !== l.name && <span className="block text-xs text-muted-foreground">{l.name}</span>}
                </span>
                {active && <Check className="h-5 w-5 text-primary" />}
              </button>
            );
          })}
        </div>

        <Button className="w-full" onClick={confirm}>
          Continue
        </Button>
      </DialogContent>
    </Dialog>
  );
}
