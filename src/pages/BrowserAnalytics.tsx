// Utilities > Browser Analytics: the CRM Chrome extension.
// Everyone: connect their own browser (connect key), see their own websites.
// Admins: turn it on/off for the company, see every staff member and browser.
// Only website DOMAINS are stored, and only during the work-day timer.
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, subDays } from "date-fns";
import { Check, Copy, Download, Globe, Laptop, PlugZap, ShieldCheck, Unplug } from "lucide-react";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { browserAnalyticsService } from "@/api/services/browserAnalytics.service";
import { usePermissions } from "@/hooks/usePermissions";
import { apiBaseAbsolute, formatDuration, makeConnectKey } from "@/lib/browserConnectKey";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18nText";

export const EXTENSION_ZIP = "/downloads/fuerte-crm-browser-extension.zip";

type Settings = { enabled: boolean; retention_days: number; can_manage: boolean };
type Device = { _id: string; staff: string; staff_name?: string; name: string; browser?: string; last_seen_at?: string; createdAt?: string };
type Summary = {
  total_active_seconds: number;
  total_visits: number;
  domains: { domain: string; active_seconds: number; visits: number }[];
  days: { date: string; active_seconds: number; visits: number }[];
  by_staff: { staff: string; name: string; active_seconds: number; visits: number }[];
};

const ymd = (d: Date) => format(d, "yyyy-MM-dd");
const PRESETS: Record<string, () => [string, string]> = {
  today: () => [ymd(new Date()), ymd(new Date())],
  yesterday: () => [ymd(subDays(new Date(), 1)), ymd(subDays(new Date(), 1))],
  "7d": () => [ymd(subDays(new Date(), 6)), ymd(new Date())],
  "30d": () => [ymd(subDays(new Date(), 29)), ymd(new Date())],
};
const PRESET_LABEL: Record<string, string> = { today: "Today", yesterday: "Yesterday", "7d": "Last 7 days", "30d": "Last 30 days", custom: "Custom" };
const when = (v?: string) => (v ? format(new Date(v), "dd MMM yyyy, hh:mm a") : "—");
const errMsg = (e: any) => e?.response?.data?.message || e?.message || "Something went wrong";

// ── Connect Browser dialog ─────────────────────────────────────────────────────
function ConnectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [data, setData] = useState<{ code: string; expires_at: string } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!open) return;
    setData(null);
    setError("");
    setCopied(false);
    setNow(Date.now());
    browserAnalyticsService.pairCode().then(setData, (e: any) => setError(errMsg(e)));
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [open]);

  const apiBase = apiBaseAbsolute();
  const key = data ? makeConnectKey(apiBase, data.code) : "";
  const left = data ? Math.max(0, Math.floor((Date.parse(data.expires_at) - now) / 1000)) : 0;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
      toast.success(tr("Connect key copied"));
    } catch {
      toast.error(tr("Could not copy — select the key and copy it by hand"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><PlugZap className="h-5 w-5 text-primary" /> {tr("Connect this browser")}</DialogTitle>
          <DialogDescription>{tr("Paste this key into the Fuerte CRM extension. It works once, for 10 minutes.")}</DialogDescription>
        </DialogHeader>
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : !data ? (
          <p className="text-sm text-muted-foreground">{tr("Making a key…")}</p>
        ) : (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input readOnly value={key} data-testid="connect-key" className="font-mono text-xs" onFocus={(e) => e.target.select()} />
              <Button onClick={copy} disabled={left === 0} className="shrink-0">
                {copied ? <Check className="h-4 w-4 mr-1" /> : <Copy className="h-4 w-4 mr-1" />} {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <p className={cn("text-xs", left === 0 ? "text-destructive font-semibold" : "text-muted-foreground")}>
              {left === 0 ? "This key has expired. Close and press Connect Browser again." : `Valid for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} more.`}
            </p>
            <ol className="text-sm list-decimal pl-5 space-y-1">
              <li>{tr("Click the")} <b>{tr("Fuerte CRM")}</b> {tr("extension icon in Chrome (puzzle icon → Fuerte CRM).")}</li>
              <li>{tr("Paste the key, tick")} <b>{tr("\"I have read this and agree\"")}</b>{tr(", press")} <b>{tr("Connect")}</b>.</li>
              <li>{tr("Start your work day in the CRM — the icon shows a green")} <b>{tr("ON")}</b> {tr("while it counts.")}</li>
            </ol>
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">{tr("Only have the 8-letter code box?")}</summary>
              <div className="mt-1 space-y-0.5">
                <div>{tr("Code:")} <span className="font-mono font-semibold text-foreground" data-testid="pair-code">{data.code}</span></div>
                <div>{tr("CRM server address:")} <span className="font-mono text-foreground">{apiBase}</span></div>
              </div>
            </details>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Install steps + own browsers ───────────────────────────────────────────────
function MyBrowsers({ retention }: { retention: number }) {
  const qc = useQueryClient();
  const [connectOpen, setConnectOpen] = useState(false);
  const { user } = usePermissions();
  const { data } = useQuery<{ devices: Device[] }>({
    queryKey: ["browser-devices", "mine", user?._id],
    queryFn: () => browserAnalyticsService.devices({ staff: user?._id }),
    refetchInterval: connectOpen ? 3000 : false,
  });
  const devices = data?.devices || [];
  const revoke = useMutation({
    mutationFn: (id: string) => browserAnalyticsService.revokeDevice(id),
    onSuccess: () => {
      toast.success(tr("Browser disconnected"));
      qc.invalidateQueries({ queryKey: ["browser-devices"] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2"><Laptop className="h-4 w-4 text-primary" /> {tr("My browsers")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-3 text-sm">
          <div className="rounded-lg border p-3 space-y-2">
            <div className="font-semibold">{tr("1. Download the extension")}</div>
            <Button asChild variant="outline" size="sm">
              <a href={EXTENSION_ZIP} download><Download className="h-4 w-4 mr-1" /> {tr("Download (zip)")}</a>
            </Button>
          </div>
          <div className="rounded-lg border p-3">
            <div className="font-semibold mb-1">{tr("2. Install it in Chrome")}</div>
            <ol className="list-decimal pl-4 text-xs text-muted-foreground space-y-0.5">
              <li>{tr("Unzip to a folder you will keep.")}</li>
              <li>{tr("Open")} <span className="font-mono">{tr("chrome://extensions")}</span>{tr(", turn on")} <b>{tr("Developer mode")}</b>.</li>
              <li><b>{tr("Load unpacked")}</b> {tr("→ choose that folder.")}</li>
            </ol>
          </div>
          <div className="rounded-lg border p-3 space-y-2">
            <div className="font-semibold">{tr("3. Connect it to your account")}</div>
            <Button size="sm" onClick={() => setConnectOpen(true)}><PlugZap className="h-4 w-4 mr-1" /> {tr("Connect Browser")}</Button>
          </div>
        </div>

        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tr("Browser")}</TableHead>
                <TableHead>{tr("Connected")}</TableHead>
                <TableHead>{tr("Last seen")}</TableHead>
                <TableHead className="text-right">{tr("Action")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {devices.length === 0 ? (
                <TableEmpty colSpan={4}>{tr("No browser connected yet.")}</TableEmpty>
              ) : (
                devices.map((d) => (
                  <TableRow key={d._id}>
                    <TableCell className="font-medium">{d.name}<div className="text-xs text-muted-foreground">{d.browser}</div></TableCell>
                    <TableCell className="text-xs">{when(d.createdAt)}</TableCell>
                    <TableCell className="text-xs">{when(d.last_seen_at)}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" className="text-destructive" disabled={revoke.isPending}
                        onClick={() => window.confirm(`Disconnect "${d.name}"? It stops at once.`) && revoke.mutate(d._id)}>
                        <Unplug className="h-4 w-4 mr-1" /> {tr("Disconnect")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <p className="text-xs text-muted-foreground flex items-center gap-1">
          <ShieldCheck className="h-3.5 w-3.5" /> {tr("Only website names (like youtube.com) and time, only while your work-day timer runs. Kept")} {retention} {tr("days.")}
        </p>
      </CardContent>
      <ConnectDialog open={connectOpen} onOpenChange={(v) => { setConnectOpen(v); if (!v) qc.invalidateQueries({ queryKey: ["browser-devices"] }); }} />
    </Card>
  );
}

// ── Report ─────────────────────────────────────────────────────────────────────
function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-bold" data-testid={`stat-${label}`}>{value}</div>
    </div>
  );
}

function Report({ admin }: { admin: boolean }) {
  const [preset, setPreset] = useState("7d");
  const [range, setRange] = useState<[string, string]>(PRESETS["7d"]());
  const [staff, setStaff] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const pick = (p: string) => {
    setPreset(p);
    if (PRESETS[p]) setRange(PRESETS[p]());
  };
  const params = { from: range[0], to: range[1], staff: admin && staff !== "all" ? staff : undefined };
  const { data, isLoading, error } = useQuery<Summary>({
    queryKey: ["browser-summary", params],
    queryFn: () => browserAnalyticsService.summary(params),
    enabled: !!range[0] && !!range[1] && range[0] <= range[1],
  });
  // Staff list for the filter = everyone who has data in the period with "All staff".
  const { data: allData } = useQuery<Summary>({
    queryKey: ["browser-summary", { from: range[0], to: range[1] }],
    queryFn: () => browserAnalyticsService.summary({ from: range[0], to: range[1] }),
    enabled: admin && range[0] <= range[1],
  });
  const staffOptions = allData?.by_staff || [];
  const domains = data?.domains || [];
  const top = domains[0]?.active_seconds || 1;
  const shown = showAll ? domains : domains.slice(0, 15);
  const maxDay = useMemo(() => Math.max(1, ...(data?.days || []).map((d) => d.active_seconds)), [data]);

  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-base">{admin ? "Company browsing (work time)" : "My browsing (work time)"}</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={preset} onValueChange={pick}>
            <SelectTrigger className="w-[140px] h-8" aria-label={tr("Period")}><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(PRESET_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
          {preset === "custom" && (
            <>
              <Input type="date" className="h-8 w-[140px]" value={range[0]} max={range[1]} onChange={(e) => setRange([e.target.value, range[1]])} aria-label={tr("From")} />
              <Input type="date" className="h-8 w-[140px]" value={range[1]} min={range[0]} onChange={(e) => setRange([range[0], e.target.value])} aria-label={tr("To")} />
            </>
          )}
          {admin && (
            <Select value={staff} onValueChange={setStaff}>
              <SelectTrigger className="w-[180px] h-8" aria-label={tr("Staff")}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{tr("All staff")}</SelectItem>
                {staffOptions.map((s) => <SelectItem key={s.staff} value={s.staff}>{s.name || "Staff"}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <p className="text-sm text-destructive">{errMsg(error)}</p>
        ) : (
          <>
            <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
              <Stat label="Active time" value={formatDuration(data?.total_active_seconds || 0)} />
              <Stat label="Websites" value={domains.length} />
              <Stat label="Visits" value={data?.total_visits || 0} />
              {admin && staff === "all" ? <Stat label="Staff" value={data?.by_staff.length || 0} /> : <Stat label="Days" value={data?.days.length || 0} />}
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2 rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{tr("Website")}</TableHead>
                      <TableHead className="w-[45%]">{tr("Time in front")}</TableHead>
                      <TableHead className="text-right">{tr("Visits")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      <TableEmpty colSpan={3}>{tr("Loading…")}</TableEmpty>
                    ) : shown.length === 0 ? (
                      <TableEmpty colSpan={3}>{tr("No browsing recorded in this period.")}</TableEmpty>
                    ) : (
                      shown.map((d) => (
                        <TableRow key={d.domain} data-testid="domain-row">
                          <TableCell className="font-medium">{d.domain}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="h-2 rounded bg-primary/80" style={{ width: `${Math.max(2, (d.active_seconds / top) * 100)}%` }} />
                              <span className="text-xs whitespace-nowrap">{formatDuration(d.active_seconds)}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right text-sm">{d.visits}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
                {domains.length > 15 && (
                  <div className="p-2 text-center">
                    <Button variant="ghost" size="sm" onClick={() => setShowAll((v) => !v)}>{showAll ? "Show top 15" : `Show all ${domains.length}`}</Button>
                  </div>
                )}
              </div>

              <div className="rounded-lg border p-3">
                <div className="text-sm font-semibold mb-2">{tr("By day")}</div>
                {(data?.days || []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">{tr("Nothing yet.")}</p>
                ) : (
                  <div className="space-y-1.5">
                    {data!.days.map((d) => (
                      <div key={d.date} className="flex items-center gap-2 text-xs">
                        <span className="w-16 shrink-0 text-muted-foreground">{format(new Date(`${d.date}T00:00:00`), "dd MMM")}</span>
                        <div className="flex-1"><div className="h-2 rounded bg-primary/60" style={{ width: `${Math.max(2, (d.active_seconds / maxDay) * 100)}%` }} /></div>
                        <span className="w-20 text-right">{formatDuration(d.active_seconds)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {admin && staff === "all" && (data?.by_staff || []).length > 0 && (
              <div className="rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{tr("Staff")}</TableHead>
                      <TableHead>{tr("Active time")}</TableHead>
                      <TableHead className="text-right">{tr("Visits")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data!.by_staff.map((s) => (
                      <TableRow key={s.staff} className="cursor-pointer hover:bg-muted/50" onClick={() => setStaff(s.staff)} data-testid="staff-row">
                        <TableCell className="font-medium text-primary">{s.name || "Staff"}</TableCell>
                        <TableCell>{formatDuration(s.active_seconds)}</TableCell>
                        <TableCell className="text-right">{s.visits}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ── Admin: every connected browser ─────────────────────────────────────────────
function CompanyBrowsers() {
  const qc = useQueryClient();
  const { data } = useQuery<{ devices: Device[] }>({
    queryKey: ["browser-devices", "company"],
    queryFn: () => browserAnalyticsService.devices(),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => browserAnalyticsService.revokeDevice(id),
    onSuccess: () => {
      toast.success(tr("Browser disconnected"));
      qc.invalidateQueries({ queryKey: ["browser-devices"] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const devices = data?.devices || [];
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">{tr("Connected browsers (all staff)")}</CardTitle></CardHeader>
      <CardContent>
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tr("Staff")}</TableHead>
                <TableHead>{tr("Browser")}</TableHead>
                <TableHead>{tr("Connected")}</TableHead>
                <TableHead>{tr("Last seen")}</TableHead>
                <TableHead className="text-right">{tr("Action")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {devices.length === 0 ? (
                <TableEmpty colSpan={5}>{tr("No browser connected yet.")}</TableEmpty>
              ) : (
                devices.map((d) => (
                  <TableRow key={d._id} data-testid="company-device">
                    <TableCell className="font-medium">{d.staff_name || "—"}</TableCell>
                    <TableCell>{d.name}<div className="text-xs text-muted-foreground">{d.browser}</div></TableCell>
                    <TableCell className="text-xs">{when(d.createdAt)}</TableCell>
                    <TableCell className="text-xs">{when(d.last_seen_at)}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" className="text-destructive" disabled={revoke.isPending}
                        onClick={() => window.confirm(`Disconnect "${d.name}" of ${d.staff_name || "this staff member"}?`) && revoke.mutate(d._id)}>
                        <Unplug className="h-4 w-4 mr-1" /> {tr("Disconnect")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────
export default function BrowserAnalytics() {
  const qc = useQueryClient();
  const { isAdmin, user } = usePermissions();
  const { data: settings, isLoading } = useQuery<Settings>({
    queryKey: ["browser-analytics-settings"],
    queryFn: browserAnalyticsService.settings,
  });
  const admin = !!(settings?.can_manage ?? (isAdmin || user?.is_superadmin));
  const toggle = useMutation({
    mutationFn: (enabled: boolean) => browserAnalyticsService.setEnabled(enabled),
    onSuccess: (r: any) => {
      toast.success(r.enabled ? "Browser Analytics turned on" : "Browser Analytics turned off");
      qc.invalidateQueries({ queryKey: ["browser-analytics-settings"] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const onToggle = (v: boolean) => {
    if (!v && !window.confirm("Turn off Browser Analytics for the whole company? Extensions stop counting at once.")) return;
    toggle.mutate(v);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in pb-10">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Globe className="h-6 w-6 text-primary" /> {tr("Browser Analytics")}
            </h1>
            <p className="text-muted-foreground text-sm font-medium">
              {tr("Which websites were used during work time — website names only, counted only while the work-day timer runs.")}
            </p>
          </div>
          {admin && settings && (
            <label className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold">
              <Switch checked={settings.enabled} onCheckedChange={onToggle} disabled={toggle.isPending} aria-label={tr("Browser Analytics for the company")} />
              {settings.enabled ? "On for the company" : "Off for the company"}
            </label>
          )}
        </div>

        {isLoading || !settings ? (
          <p className="text-sm text-muted-foreground">{tr("Loading…")}</p>
        ) : !settings.enabled ? (
          <Card>
            <CardContent className="p-6 space-y-3 text-sm">
              {admin ? (
                <>
                  <p className="font-semibold">{tr("Browser Analytics is off for your company.")}</p>
                  <ul className="list-disc pl-5 text-muted-foreground space-y-1">
                    <li>Staff install the Fuerte CRM Chrome extension and connect it with a one-time key; each one must agree to the notice first.</li>
                    <li>{tr("Only website names (youtube.com) and time are kept — never full addresses, page titles, typing or incognito.")}</li>
                    <li>Only while the staff member's work-day timer runs; breaks and time after Stop Work are not counted.</li>
                    <li>You see everyone; staff see only themselves. Data is deleted after {settings.retention_days} {tr("days.")}</li>
                    <li>{tr("Tell your staff in writing before turning it on.")}</li>
                  </ul>
                  <Button onClick={() => onToggle(true)} disabled={toggle.isPending}>{tr("Turn on for the company")}</Button>
                </>
              ) : (
                <p className="text-muted-foreground">{tr("Browser Analytics is not turned on for your company. Ask your admin.")}</p>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <MyBrowsers retention={settings.retention_days} />
            <Report admin={admin} />
            {admin && <CompanyBrowsers />}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
