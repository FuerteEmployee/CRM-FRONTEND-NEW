import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { integrationService } from "@/api/services/integration.service";
import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";
import type { Integration, Provider } from "./integrationTypes";

// The connect / reconnect form, built from the provider's own field list.
export function IntegrationConnectDialog({ provider, existing, onClose, onConnected }: {
  provider: Provider; existing?: Integration; onClose: () => void; onConnected: (i: Integration) => void;
}) {
  const [modeKey, setModeKey] = useState(existing?.auth_mode || provider.auth_modes[0].key);
  const [values, setValues] = useState<Record<string, string>>(() => ({
    ...(existing && { [provider.account_field]: existing.external_account_id, ...(existing.config?.client_id && { client_id: existing.config.client_id }) }),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const mode = provider.auth_modes.find((m) => m.key === modeKey) || provider.auth_modes[0];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const missing = mode.fields.find((f) => f.required && !values[f.key]?.trim());
    if (missing) return setError(tr("{{field}} is required", { field: tr(missing.label) }));
    setSaving(true);
    setError("");
    try {
      const fields = Object.fromEntries(mode.fields.map((f) => [f.key, values[f.key] || ""]));
      const result: Integration = await integrationService.connect(provider.key, mode.key, fields);
      if (result.status === "active") toast.success(tr("{{name}} is connected", { name: result.display_name }));
      else toast.error(result.last_error || tr("Connected, but something needs attention"));
      onConnected(result);
    } catch (err: any) {
      setError(err.message || tr("Couldn't connect"));
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{existing ? tr("Reconnect {{name}}", { name: provider.name }) : tr("Connect {{name}}", { name: provider.name })}</DialogTitle>
          <DialogDescription>{tr("The details are checked with {{name}} first and stored encrypted.", { name: provider.name })}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {provider.auth_modes.length > 1 && (
            <div className="grid sm:grid-cols-2 gap-2" role="radiogroup" aria-label={tr("How to connect")}>
              {provider.auth_modes.map((m) => (
                <button
                  key={m.key} type="button" role="radio" aria-checked={m.key === mode.key}
                  onClick={() => { setModeKey(m.key); setError(""); }}
                  className={cn("rounded-md border p-3 text-left text-sm font-medium", m.key === mode.key ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted")}
                >
                  {tr(m.label)}
                </button>
              ))}
            </div>
          )}
          {mode.help && <p className="text-sm text-muted-foreground">{tr(mode.help)}</p>}
          {mode.fields.map((f) => (
            <div key={f.key} className="space-y-1.5">
              <Label htmlFor={`int-${f.key}`}>{tr(f.label)}{f.required && <span className="text-destructive"> *</span>}</Label>
              <Input
                id={`int-${f.key}`} type={f.secret ? "password" : "text"} autoComplete={f.secret ? "new-password" : "off"} placeholder={f.placeholder}
                value={values[f.key] || ""} disabled={saving} readOnly={!!existing && f.key === provider.account_field}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              />
              {f.help && <p className="text-xs text-muted-foreground">{tr(f.help)}</p>}
            </div>
          ))}
          {error && <p role="alert" className="text-sm text-destructive break-words">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>{tr("Cancel")}</Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {saving ? tr("Checking…") : tr("Connect")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
