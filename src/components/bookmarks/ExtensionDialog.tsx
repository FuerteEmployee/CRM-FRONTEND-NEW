import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Copy, Download, KeyRound, Laptop, Unplug } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { tr } from "@/lib/i18nText";
import { bookmarkService } from "@/api/services/bookmark.service";
import { apiBaseAbsolute } from "@/lib/browserConnectKey";

export const SAVE_TO_CRM_ZIP = "/downloads/fuerte-crm-save-to-crm.zip";

const b64url = (s: string) =>
  btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** "FCBM1." + base64url({ a: API address, c: one-time code, w: CRM web address }) — parsed by bookmark-extension/lib.js. */
export function makeBookmarkConnectKey(apiBase: string, code: string, webBase: string) {
  return `FCBM1.${b64url(JSON.stringify({ a: apiBase, c: code, w: webBase }))}`;
}

interface Device {
  _id: string;
  name: string;
  browser?: string;
  last_seen_at?: string;
  createdAt?: string;
  staff?: { _id: string; name: string } | null;
}

export function ExtensionDialog({ open, onOpenChange, isAdmin }: { open: boolean; onOpenChange: (o: boolean) => void; isAdmin: boolean }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [all, setAll] = useState(false);
  const [key, setKey] = useState<{ value: string; until: number } | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!key) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [key]);
  useEffect(() => { if (!open) setKey(null); }, [open]);

  const { data: devices = [], isLoading } = useQuery<Device[]>({
    queryKey: ["bookmark-ext-devices", all],
    queryFn: () => bookmarkService.extDevices(all),
    enabled: open,
  });

  const makeKey = useMutation({
    mutationFn: () => bookmarkService.extPairCode(),
    onSuccess: (r: { code: string; expires_at: string }) =>
      setKey({ value: makeBookmarkConnectKey(apiBaseAbsolute(), r.code, window.location.origin), until: new Date(r.expires_at).getTime() }),
    onError: (e: any) => toast({ title: tr("Could not make a key"), description: e?.message, variant: "destructive" }),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => bookmarkService.extRevoke(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["bookmark-ext-devices"] }); toast({ title: tr("Browser disconnected") }); },
    onError: (e: any) => toast({ title: tr("Could not disconnect"), description: e?.message, variant: "destructive" }),
  });

  const left = key ? Math.max(0, Math.round((key.until - now) / 1000)) : 0;
  const copy = async () => {
    if (!key) return;
    try {
      await navigator.clipboard.writeText(key.value);
      toast({ title: tr("Connect key copied") });
    } catch {
      toast({ title: tr("Could not copy"), variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tr("Save to CRM – Chrome extension")}</DialogTitle>
          <DialogDescription>{tr("Save any website to these bookmarks straight from Chrome.")}</DialogDescription>
        </DialogHeader>

        <ol className="space-y-3 text-sm">
          <li className="border rounded-lg p-3">
            <div className="font-semibold">1. {tr("Install")}</div>
            <p className="text-xs text-slate-500 mt-1">{tr("Download, unzip, open chrome://extensions, turn on Developer mode, click Load unpacked and choose the folder.")}</p>
            <Button asChild size="sm" variant="outline" className="mt-2 gap-1">
              <a href={SAVE_TO_CRM_ZIP} download><Download className="h-4 w-4" />{tr("Download extension")}</a>
            </Button>
          </li>
          <li className="border rounded-lg p-3">
            <div className="font-semibold">2. {tr("Connect")}</div>
            <p className="text-xs text-slate-500 mt-1">{tr("Make a connect key, copy it and paste it in the extension. It works once, for 10 minutes.")}</p>
            {key && left > 0 ? (
              <div className="mt-2 space-y-2">
                <code data-testid="connect-key" className="block text-[11px] break-all bg-slate-50 border rounded p-2 select-all">{key.value}</code>
                <div className="flex items-center gap-2">
                  <Button size="sm" className="gap-1" onClick={copy}><Copy className="h-4 w-4" />{tr("Copy")}</Button>
                  <span className="text-xs text-slate-500">{tr("Expires in")} {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>
                </div>
              </div>
            ) : (
              <Button size="sm" className="mt-2 gap-1" disabled={makeKey.isPending} onClick={() => makeKey.mutate()}>
                <KeyRound className="h-4 w-4" />{key ? tr("Key expired – make a new one") : tr("Make connect key")}
              </Button>
            )}
          </li>
        </ol>

        <div className="mt-2">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">{all ? tr("Connected browsers in the company") : tr("Your connected browsers")}</div>
            {isAdmin && (
              <button type="button" className="text-xs text-blue-600" onClick={() => setAll(!all)}>
                {all ? tr("Show only mine") : tr("Show whole company")}
              </button>
            )}
          </div>
          {isLoading ? (
            <p className="text-xs text-slate-500 mt-2">{tr("Loading...")}</p>
          ) : devices.length === 0 ? (
            <p className="text-xs text-slate-500 mt-2">{tr("No browser connected yet.")}</p>
          ) : (
            <ul className="mt-2 divide-y border rounded-lg">
              {devices.map((d) => (
                <li key={d._id} className="flex items-center gap-2 p-2 text-sm">
                  <Laptop className="h-4 w-4 text-slate-400 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="truncate">{d.name}{all && d.staff ? ` · ${d.staff.name}` : ""}</div>
                    <div className="text-[11px] text-slate-500">
                      {tr("Last used")}: {d.last_seen_at ? new Date(d.last_seen_at).toLocaleString() : "—"}
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" className="text-red-600 gap-1" disabled={revoke.isPending} onClick={() => revoke.mutate(d._id)}>
                    <Unplug className="h-3.5 w-3.5" />{tr("Disconnect")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
