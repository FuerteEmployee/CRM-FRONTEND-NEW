import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TablePagination, TableRow } from "@/components/ui/table";
import { SkeletonTableRows } from "@/components/ui/skeleton-table-rows";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { ArrowLeft, Loader2, RefreshCw, Unplug } from "lucide-react";
import { toast } from "sonner";
import { integrationService } from "@/api/services/integration.service";
import { CUSTOMERS_URL, ORDERS_URL } from "@/lib/salesOrders";
import { tr } from "@/lib/i18nText";
import { STATUS_CLASS, STATUS_LABEL, type Integration, type Provider } from "./integrationTypes";

const when = (v?: string | null) => (v ? new Date(v).toLocaleString("en-IN") : "-");
const EVENT_LABEL: Record<string, string> = { received: "Waiting", processed: "Done", failed: "Failed" };
const EVENT_CLASS: Record<string, string> = { received: STATUS_CLASS.pending, processed: STATUS_CLASS.active, failed: STATUS_CLASS.error };

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 border-b last:border-b-0 text-sm">
    <span className="text-muted-foreground">{label}</span>
    <span className="font-medium break-all text-right">{children}</span>
  </div>
);

export function IntegrationDetail({ integration: i, provider, onBack, onReconnect }: {
  integration: Integration; provider?: Provider; onBack: () => void; onReconnect: () => void;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState("");
  const [confirmOff, setConfirmOff] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const connected = i.status !== "disconnected";

  const health = useQuery<any>({ queryKey: ["integration-health", i._id, i.status], queryFn: () => integrationService.health(i._id) });
  const events = useQuery<any>({
    queryKey: ["integration-events", i._id, page],
    queryFn: () => integrationService.events(i._id, { page }),
    placeholderData: keepPreviousData,
    refetchInterval: 15000,
  });

  const refresh = () =>
    Promise.all(["integrations", "integration-health", "integration-events"].map((k) => queryClient.invalidateQueries({ queryKey: [k] })));

  // A sync that was running has just finished: show its result.
  const wasSyncing = useRef(i.syncing);
  useEffect(() => {
    if (wasSyncing.current && !i.syncing) refresh();
    wasSyncing.current = i.syncing;
  }, [i.syncing]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (name: string, fn: () => Promise<any>, done?: string) => {
    if (busy) return;
    setBusy(name);
    try {
      const r = await fn();
      if (r?.ok === false) toast.error(r.message);
      else if (r?.warning) toast.warning(r.warning);
      else if (done) toast.success(done);
    } catch (err: any) {
      toast.error(err.message || tr("Something went wrong"));
    } finally {
      await refresh();
      setBusy("");
    }
  };

  const importOrders = () => {
    if (!from || !to) return toast.error(tr("Choose both dates"));
    if (from > to) return toast.error(tr("The from date is after the to date"));
    run("backfill", () => integrationService.backfill(i._id, new Date(`${from}T00:00:00`).toISOString(), new Date(`${to}T23:59:59.999`).toISOString()), tr("Import started"));
  };
  const spin = (name: string) => busy === name && <Loader2 className="h-4 w-4 mr-2 animate-spin" />;
  const mode = provider?.auth_modes.find((m) => m.key === i.auth_mode);
  const s = i.last_sync;

  return (
    <div className="space-y-6">
      <Card className="border shadow-sm">
        <CardHeader className="border-b bg-muted/30">
          <Button variant="ghost" size="sm" className="w-fit -ml-2" onClick={onBack}><ArrowLeft className="h-4 w-4 mr-1" /> {tr("All apps")}</Button>
          <div className="flex flex-wrap items-center gap-3">
            <CardTitle className="text-lg">{i.display_name}</CardTitle>
            <Badge variant="outline" className={STATUS_CLASS[i.status]}>{tr(STATUS_LABEL[i.status])}</Badge>
          </div>
        </CardHeader>
        <CardContent className="p-6 space-y-6">
          {i.last_error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 text-red-700 p-3 text-sm break-words">{i.last_error}</p>}
          {i.credentials_unreadable && <p className="text-sm text-destructive">{tr("The saved details can't be read any more. Please reconnect.")}</p>}
          <div>
            <Row label={tr("Store")}>{i.external_account_id}</Row>
            <Row label={tr("Connected with")}>{tr(mode?.label || i.auth_mode)}</Row>
            {mode?.fields.filter((f) => i.credentials_masked[f.key]).map((f) => <Row key={f.key} label={tr(f.label)}>{i.credentials_masked[f.key]}</Row>)}
            <Row label={tr("Connected on")}>{when(i.connected_at)}</Row>
            <Row label={tr("Orders checked up to")}>{when(i.last_sync_at)}</Row>
            {connected && (
              <Row label={tr("Customers checked up to")}>
                {i.config?.scopes?.includes("read_customers") ? when(i.customers_synced_at) : tr("Add the read_customers permission to the app, then Reconnect")}
                {i.customers_error && <span className="block text-destructive">{i.customers_error}</span>}
              </Row>
            )}
            {connected && (
              <Row label={tr("Live order updates")}>
                {health.isLoading ? tr("Checking…") : health.data?.webhooks_ok ? <span className="text-emerald-700">{tr("Working")}</span> : (
                  <span className="text-destructive">{health.data?.error || (health.error as Error | null)?.message || `${tr("Missing")}: ${(health.data?.missing_webhooks || []).join(", ")}`}</span>
                )}
              </Row>
            )}
            {s?.started_at && (
              <Row label={i.syncing ? tr("Sync running…") : tr("Last sync")}>
                {tr("{{checked}} checked, {{saved}} saved, {{failed}} failed", { checked: s.checked, saved: s.saved, failed: s.failed })}
                {!i.syncing && s.error && <span className="block text-destructive">{s.error}</span>}
              </Row>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {connected && (
              <>
                <Button size="sm" disabled={!!busy || i.syncing} onClick={() => run("sync", () => integrationService.sync(i._id), tr("Sync started"))}>
                  <RefreshCw className={`h-4 w-4 mr-2 ${i.syncing ? "animate-spin" : ""}`} />{tr("Sync now")}
                </Button>
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => run("test", () => integrationService.test(i._id), tr("Connection is working"))}>{spin("test")}{tr("Test connection")}</Button>
              </>
            )}
            <Button size="sm" variant="outline" disabled={!!busy || !provider} onClick={onReconnect}>{tr("Reconnect")}</Button>
            {connected && <Button size="sm" variant="outline" className="text-destructive" disabled={!!busy} onClick={() => setConfirmOff(true)}>{spin("off") || <Unplug className="h-4 w-4 mr-2" />}{tr("Disconnect")}</Button>}
            <Button size="sm" variant="link" asChild><Link to={ORDERS_URL}>{tr("View orders")}</Link></Button>
            <Button size="sm" variant="link" asChild><Link to={CUSTOMERS_URL}>{tr("View customers")}</Link></Button>
          </div>

          {connected && (
            <div className="border rounded-lg p-4 space-y-3">
              <div>
                <p className="font-semibold text-sm">{tr("Import older orders")}</p>
                <p className="text-xs text-muted-foreground">
                  {tr("New orders come in by themselves. Use this once, for orders from before the store was connected.")}{" "}
                  {i.config?.can_read_old_orders === false && tr("Shopify only gives this app the last 60 days.")}
                </p>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div><Label htmlFor="bf-from" className="text-xs">{tr("From")}</Label><Input id="bf-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9" /></div>
                <div><Label htmlFor="bf-to" className="text-xs">{tr("To")}</Label><Input id="bf-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9" /></div>
                <Button size="sm" variant="outline" disabled={!!busy || i.syncing} onClick={importOrders}>{spin("backfill")}{tr("Import")}</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border shadow-sm">
        <CardHeader className="border-b bg-muted/30">
          <CardTitle className="text-lg">{tr("Recent activity")}</CardTitle>
          {!!health.data?.failed_events && <p className="text-sm text-destructive">{tr("{{n}} failed. They are kept and retried; you can also press Retry.", { n: health.data.failed_events })}</p>}
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow><TableHead>{tr("Time")}</TableHead><TableHead>{tr("What")}</TableHead><TableHead>{tr("Status")}</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {events.isLoading ? <SkeletonTableRows rows={3} colSpan={4} /> : events.error ? (
                  <TableEmpty colSpan={4}>{(events.error as Error).message}</TableEmpty>
                ) : !events.data?.events?.length ? (
                  <TableEmpty colSpan={4}>{tr("Nothing received yet. A new order in the store appears here within seconds.")}</TableEmpty>
                ) : events.data.events.map((e: any) => (
                  <TableRow key={e._id}>
                    <TableCell className="whitespace-nowrap">{when(e.received_at)}</TableCell>
                    <TableCell>{e.topic}{e.error && <span className="block text-xs text-destructive break-words">{e.error}</span>}</TableCell>
                    <TableCell><Badge variant="outline" className={EVENT_CLASS[e.status]}>{tr(EVENT_LABEL[e.status] || e.status)}</Badge></TableCell>
                    <TableCell className="text-right">
                      {e.status === "failed" && <Button size="sm" variant="outline" disabled={!!busy} onClick={() => run("retry", () => integrationService.retryEvent(i._id, e._id), tr("It will be tried again in a few seconds"))}>{tr("Retry")}</Button>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <TablePagination page={page} pageSize={20} total={events.data?.total || 0} onPageChange={setPage} />
        </CardContent>
      </Card>

      <AlertDialog open={confirmOff} onOpenChange={setConfirmOff}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("Disconnect this store?")}</AlertDialogTitle>
            <AlertDialogDescription>{tr("New orders will stop coming in and the saved login details are removed. All orders already in the CRM stay.")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => run("off", () => integrationService.disconnect(i._id), tr("Disconnected"))}>{tr("Disconnect")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
