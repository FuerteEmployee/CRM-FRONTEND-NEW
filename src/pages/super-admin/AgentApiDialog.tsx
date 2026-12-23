import React, { useEffect, useState } from "react";
import { Copy, Check, Loader2, KeyRound, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiClient as api } from "@/api/client";
import { toast } from "sonner";
import { useSaTenantPage } from "@/lib/superAdminQueries";

interface CompanyKey {
  tenant_id: string;
  company_name: string;
  key_prefix: string | null;
  created_at: string | null;
  last_used_at: string | null;
}

interface Status {
  api_url: string;
  has_key: boolean;
  key_prefix: string | null;
  created_at: string | null;
  last_used_at: string | null;
  company_keys?: CompanyKey[];
}

const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString() : "—");

const CopyRow = ({ label, value }: { label: string; value: string }) => {
  const [done, setDone] = useState(false);
  return (
    <div>
      <div className="text-xs font-medium text-gray-500 mb-1">{label}</div>
      <div className="flex gap-2">
        <input readOnly value={value} onFocus={(e) => e.target.select()} className="flex-1 border rounded-md px-3 py-2 text-sm font-mono bg-gray-50" />
        <Button type="button" variant="outline" onClick={async () => { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); }}>
          {done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
};

export default function AgentApiDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [newKey, setNewKey] = useState("");
  const [busy, setBusy] = useState(false);
  // "" = the global key (all companies); otherwise one company's id.
  const [scope, setScope] = useState("");
  const tenantsQuery = useSaTenantPage({ page: 1, limit: 500 });
  const tr: any = tenantsQuery.data;
  const companies: { _id: string; company_name: string }[] = Array.isArray(tr) ? tr : tr?.data || [];
  const ck = status?.company_keys?.find((k) => String(k.tenant_id) === scope);
  const cur = scope
    ? { has_key: !!ck, key_prefix: ck?.key_prefix || null, created_at: ck?.created_at || null, last_used_at: ck?.last_used_at || null }
    : { has_key: !!status?.has_key, key_prefix: status?.key_prefix || null, created_at: status?.created_at || null, last_used_at: status?.last_used_at || null };
  const scopeName = companies.find((c) => c._id === scope)?.company_name || ck?.company_name || "";

  const load = async () => {
    try { setStatus((await api.get("/super-admin/api-access")) as any); }
    catch (e: any) { toast.error(e?.message || "Could not load API access"); }
  };
  useEffect(() => { if (open) { setNewKey(""); setStatus(null); setScope(""); load(); } }, [open]);

  const generate = async () => {
    if (cur.has_key && !window.confirm("Generate a NEW key? The old key stops working immediately.")) return;
    setBusy(true);
    try {
      const res: any = await api.post("/super-admin/api-access/generate", scope ? { tenant_id: scope } : {});
      setNewKey(res.api_key);
      await load();
    } catch (e: any) { toast.error(e?.message || "Could not generate key"); }
    finally { setBusy(false); }
  };

  const revoke = async () => {
    if (!window.confirm(scope ? `Revoke the API key for ${scopeName}?` : "Revoke the API key? The Audit Agent will lose access.")) return;
    setBusy(true);
    try { await api.delete("/super-admin/api-access", scope ? { params: { tenant_id: scope } } : undefined); setNewKey(""); toast.success("API key revoked"); await load(); }
    catch (e: any) { toast.error(e?.message || "Could not revoke key"); }
    finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5" />Audit Agent API</DialogTitle></DialogHeader>
        {!status ? (
          <div className="py-8 text-center text-gray-500"><Loader2 className="inline h-4 w-4 animate-spin mr-2" />Loading…</div>
        ) : (
          <div className="space-y-4">
            <div>
              <div className="text-xs font-medium text-gray-500 mb-1">Key for</div>
              <select
                data-testid="api-key-scope"
                value={scope}
                onChange={(e) => { setScope(e.target.value); setNewKey(""); }}
                className="w-full border rounded-md px-3 py-2 text-sm bg-white"
              >
                <option value="">All companies (Audit Agent)</option>
                {companies.map((c) => (
                  <option key={c._id} value={c._id}>
                    Only: {c.company_name}{status?.company_keys?.some((k) => String(k.tenant_id) === c._id) ? " (has key)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-sm text-gray-500">
              {scope
                ? `This key shows only ${scopeName} and its clients. Other companies are hidden.`
                : "Paste this API URL and key into the Audit Agent's \"Connect CRM\" page. It will then show all customers (companies) of this CRM."}
            </p>
            <CopyRow label="CRM API URL" value={status.api_url} />
            {newKey ? (
              <>
                <CopyRow label="API key" value={newKey} />
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-3">Copy the key now. It is shown only once; if lost, generate a new one.</p>
              </>
            ) : cur.has_key ? (
              <div className="text-sm text-gray-600 border rounded-md p-3 bg-gray-50">
                Key <span className="font-mono">{cur.key_prefix}…</span> created {fmt(cur.created_at)}. Last used: {fmt(cur.last_used_at)}.
              </div>
            ) : (
              <div className="text-sm text-gray-500 border rounded-md p-3 bg-gray-50">No API key yet.</div>
            )}
            <div className="flex justify-end gap-2">
              {cur.has_key && (
                <Button variant="outline" disabled={busy} onClick={revoke} className="text-red-600 hover:text-red-700"><Trash2 className="h-4 w-4 mr-1.5" />Revoke</Button>
              )}
              <Button disabled={busy} onClick={generate} className="bg-blue-600 hover:bg-blue-700 text-white">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : cur.has_key ? <><RefreshCw className="h-4 w-4 mr-1.5" />Regenerate key</> : <><KeyRound className="h-4 w-4 mr-1.5" />Generate API key</>}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
