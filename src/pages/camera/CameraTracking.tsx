import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Cctv, CheckCircle2, Copy, Download, KeyRound, Loader2, Pencil, Plus, RefreshCw, Trash2, WifiOff, Wifi, HelpCircle, ImageOff, Video, Users, Sparkles, Eye } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cameraService } from "@/api/services/camera.service";
import { usePermissions } from "@/hooks/usePermissions";
import { useToast } from "@/hooks/use-toast";
import { tr } from "@/lib/i18nText";
import { RuleFilter, useRuleFilter, type FilterField } from "@/components/ui/rule-filter";
import { applyRuleFilter } from "@/lib/ruleFilterLocal";
import { LivePlayer } from "./LivePlayer";
import { LiveTile } from "./LiveTile";
import { PeopleBoxes } from "./PeopleBoxes";
import { usePeople, type CameraPeople } from "./usePeople";
import { FacesAndAlerts, PresenceToday } from "./Presence";

const MODULE = "AI Camera Tracking";
const errMsg = (e: any) => e?.response?.data?.message || e?.message || "Something went wrong";
const when = (d?: string | null) => (d ? new Date(d).toLocaleString() : "—");

type Camera = {
  _id: string; name: string; brand: string; camera_type: string; ip: string; port: number; channel: number;
  stream: string; rtsp_path: string; username: string; has_password: boolean; location: string; zone: string;
  enabled: boolean; status: "unknown" | "online" | "offline"; last_error: string; last_checked_at?: string;
  last_online_at?: string; has_snapshot: boolean; rtsp_preview: string; test_requested_at?: string;
  // "autoreg": the DVR dials the CRM's DVR gateway (Dahua Auto Register), no office PC needed.
  connection?: "rtsp" | "autoreg"; device_id?: string;
  // AI person detection (Phase 3): boxes are [x, y, w, h, score], 0..1 of the picture
  people_now?: number | null; people_boxes?: number[][]; people_at?: string;
};

// A people count older than this is not shown (the agent analyses a picture every ~30 s).
const PEOPLE_FRESH_MS = 3 * 60 * 1000;
const freshPeople = (cam: Camera) =>
  cam.status === "online" && typeof cam.people_now === "number" && !!cam.people_at && Date.now() - new Date(cam.people_at).getTime() < PEOPLE_FRESH_MS;

function PeopleBadge({ cam }: { cam: Camera }) {
  if (!freshPeople(cam)) return null;
  return (
    <span data-testid="people-badge" className="inline-flex items-center gap-1 rounded bg-amber-400/95 px-1.5 py-0.5 text-[11px] font-semibold text-slate-900">
      <Users className="h-3 w-3" /> {cam.people_now} {tr("people")}
    </span>
  );
}

const BRANDS = [
  { value: "hikvision", label: "Hikvision" },
  { value: "cpplus", label: "CP Plus" },
  { value: "dahua", label: "Dahua" },
  { value: "generic", label: "Other (ONVIF / generic)" },
  { value: "custom", label: "Custom RTSP path" },
];

// The office agent matters unless every enabled camera uses Auto Register.
const needsAgent = (cams: Camera[]) => {
  const on = cams.filter((c) => c.enabled);
  return !on.length || on.some((c) => c.connection !== "autoreg");
};

function StatusBadge({ cam }: { cam: Pick<Camera, "status" | "enabled"> }) {
  if (!cam.enabled) return <Badge variant="outline" className="text-slate-500">{tr("Disabled")}</Badge>;
  if (cam.status === "online") return <Badge className="bg-emerald-600 hover:bg-emerald-600 gap-1"><Wifi className="h-3 w-3" />{tr("Online")}</Badge>;
  if (cam.status === "offline") return <Badge variant="destructive" className="gap-1"><WifiOff className="h-3 w-3" />{tr("Offline")}</Badge>;
  return <Badge variant="secondary" className="gap-1"><HelpCircle className="h-3 w-3" />{tr("Not checked")}</Badge>;
}

/** Latest picture from the office agent; refreshes every 15 s. */
function Snapshot({ cam, people, showScore = false }: { cam: Camera; people?: CameraPeople; showScore?: boolean }) {
  const [img, setImg] = useState<{ url: string; takenAt: string | null } | null>(null);
  const [ratio, setRatio] = useState(16 / 9);
  useEffect(() => {
    let alive = true;
    let current: string | null = null;
    const load = async () => {
      if (!cam.has_snapshot) return;
      const r = await cameraService.getSnapshotUrl(cam._id).catch(() => null);
      if (!alive || !r) return;
      if (current) URL.revokeObjectURL(current);
      current = r.url;
      setImg(r);
    };
    load();
    const t = window.setInterval(load, 15000);
    return () => {
      alive = false;
      window.clearInterval(t);
      if (current) URL.revokeObjectURL(current);
    };
  }, [cam._id, cam.has_snapshot]);

  // Draw the AI boxes only on the picture they were found in.
  const samePicture = (at?: string | null) => !!at && !!img?.takenAt && Math.abs(new Date(img.takenAt).getTime() - new Date(at).getTime()) < 5000;
  const showBoxes = freshPeople(cam) && samePicture(cam.people_at);
  // With names when the AI tracks of that same picture are known.
  const named = people?.fresh && samePicture(people.at) && people.people.length ? people.people : null;

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-md bg-slate-900">
      {img ? (
        // Box positions are fractions of the picture, so the frame takes the picture's own shape.
        <div className="relative mx-auto h-full max-w-full" style={{ aspectRatio: ratio }}>
          <img
            src={img.url}
            alt={cam.name}
            className="h-full w-full object-fill"
            onLoad={(e) => {
              const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
              if (w && h) setRatio(w / h);
            }}
          />
          {named && <PeopleBoxes people={named} showScore={showScore} />}
          {showBoxes &&
            !named &&
            (cam.people_boxes || []).map((b, i) => (
              <div
                key={i}
                data-testid="person-box"
                className="pointer-events-none absolute rounded-sm border-2 border-amber-400"
                style={{ left: `${b[0] * 100}%`, top: `${b[1] * 100}%`, width: `${b[2] * 100}%`, height: `${b[3] * 100}%` }}
              />
            ))}
        </div>
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-1 text-xs text-slate-400">
          <ImageOff className="h-6 w-6" />
          {tr("No picture yet")}
        </div>
      )}
      <span className="absolute left-1 top-1"><PeopleBadge cam={cam} /></span>
      {img?.takenAt && (
        <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
          {new Date(img.takenAt).toLocaleTimeString()}
        </span>
      )}
    </div>
  );
}

function AgentBanner({ online, lastSeen, agents }: { online: boolean; lastSeen?: string | null; agents: number }) {
  if (online) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
        <CheckCircle2 className="h-4 w-4" /> {tr("Office agent is running")} · {tr("last seen")} {when(lastSeen)}
      </div>
    );
  }
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
      <b>{tr("Office agent is not running.")}</b>{" "}
      {agents
        ? tr("Start the agent on the office PC; camera status and pictures update only while it runs.")
        : tr("Create an agent key in Camera Settings and run the agent on a PC in the office network.")}
      {lastSeen ? ` (${tr("last seen")} ${when(lastSeen)})` : ""}
    </div>
  );
}

function Overview() {
  const { data, isLoading, refetch, isFetching } = useQuery({ queryKey: ["cameras-overview"], queryFn: (): Promise<any> => cameraService.getOverview(), refetchInterval: 15000 });
  const { data: list } = useQuery({ queryKey: ["cameras"], queryFn: (): Promise<any> => cameraService.getCameras(), refetchInterval: 15000 });
  const cams: Camera[] = (list?.data || []).filter((c: Camera) => c.enabled);
  const [live, setLive] = useState<Camera | null>(null);
  // Admins see how sure each face match was (e.g. "Ramesh 0.62").
  const { isAdmin } = usePermissions();
  // "Keep live video on" (Camera Settings): every tile plays live video with name boxes.
  const alwaysLive = !!(list?.live_enabled && list?.always_live);
  const people = usePeople(alwaysLive || !!live, cams.length > 0);

  const stats = [
    { label: "Total Cameras", value: data?.total, cls: "text-slate-900" },
    { label: "Online", value: data?.online, cls: "text-emerald-600" },
    { label: "Offline", value: data?.offline, cls: "text-red-600" },
    { label: "Not checked", value: data?.not_checked, cls: "text-slate-500" },
    // Phase 3 AI: only when the agent analyses pictures
    ...(data?.people_now !== null && data?.people_now !== undefined ? [{ label: "People now", value: data.people_now, cls: "text-amber-600" }] : []),
  ];

  return (
    <div className="space-y-4">
      {data && needsAgent(cams) && <AgentBanner online={data.agent_online} lastSeen={data.agent_last_seen_at} agents={data.agents} />}
      <div className={`grid grid-cols-2 gap-3 ${stats.length > 4 ? "md:grid-cols-5" : "md:grid-cols-4"}`}>
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{tr(s.label)}</p>
              {isLoading ? <Skeleton className="mt-2 h-7 w-12" /> : <p className={`mt-1 text-2xl font-bold ${s.cls}`}>{s.value ?? 0}</p>}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">{tr("Cameras")}</CardTitle>
            <CardDescription>
              {alwaysLive
                ? tr("Live video from each camera. Boxes show the people the AI sees, with names when the face is recognised (updates every few seconds).")
                : tr("Latest picture from each camera (updates every 15 seconds while the office agent runs).")}
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> {tr("Refresh")}
          </Button>
        </CardHeader>
        <CardContent>
          {cams.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{tr("No cameras yet. Add one in Camera Settings.")}</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {cams.map((c) => (
                <div key={c._id} className="space-y-2 rounded-lg border p-2">
                  {alwaysLive && c.status !== "offline" ? (
                    <LiveTile
                      cam={c}
                      people={people.get(c._id)?.people || []}
                      peopleAt={people.get(c._id)?.at || null}
                      fallback={<Snapshot cam={c} people={people.get(c._id)} showScore={isAdmin} />}
                      showScore={isAdmin}
                      onOpen={() => setLive(c)}
                    />
                  ) : (
                    <Snapshot cam={c} people={people.get(c._id)} showScore={isAdmin} />
                  )}
                  <div className="flex items-start justify-between gap-2 px-1">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{c.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{[c.location, c.zone].filter(Boolean).join(" · ") || "—"}</p>
                    </div>
                    <StatusBadge cam={c} />
                  </div>
                  {c.status === "offline" && c.last_error && <p className="px-1 text-xs text-red-600">{c.last_error}</p>}
                  {list?.live_enabled && (
                    <Button size="sm" variant="outline" className="w-full" onClick={() => setLive(c)} disabled={c.status === "offline"}>
                      <Video className="mr-1 h-4 w-4" /> {alwaysLive ? tr("Open large") : tr("Watch live")}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <LivePlayer cam={live} onClose={() => setLive(null)} people={live ? people.get(live._id) : undefined} showScore={isAdmin} />

      <PresenceToday />

      <Card>
        <CardHeader><CardTitle className="text-base">{tr("Camera health")}</CardTitle></CardHeader>
        <CardContent>
          {!data?.recent_health?.length ? (
            <p className="text-sm text-muted-foreground">{tr("No status changes yet.")}</p>
          ) : (
            <ul className="divide-y text-sm">
              {data.recent_health.map((h: any) => (
                <li key={h._id} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0 truncate">
                    <b>{h.camera_name}</b> {h.status === "online" ? tr("came online") : tr("went offline")}
                    {h.error ? <span className="text-muted-foreground"> — {h.error}</span> : null}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{when(h.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const EMPTY = { connection: "rtsp", device_id: "", name: "", brand: "hikvision", camera_type: "ip_camera", ip: "", port: 554, channel: 1, stream: "sub", rtsp_path: "", username: "", password: "", location: "", zone: "", enabled: true };

function CameraDialog({ cam, onClose }: { cam: Camera | "new" | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState<any>(EMPTY);
  useEffect(() => {
    if (cam && cam !== "new") setForm({ ...EMPTY, ...cam, password: "" });
    else setForm(EMPTY);
  }, [cam]);
  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));
  const save = useMutation({
    mutationFn: () => {
      const body = { ...form };
      delete body._id;
      return cam && cam !== "new" ? cameraService.updateCamera(cam._id, body) : cameraService.createCamera(body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cameras"] });
      qc.invalidateQueries({ queryKey: ["cameras-overview"] });
      toast({
        title: tr("Camera saved"),
        description: form.connection === "autoreg" ? tr("The DVR connects within a minute after its Register setting is on.") : tr("The office agent will check it within a few seconds."),
      });
      onClose();
    },
    onError: (e) => toast({ title: tr("Could not save"), description: errMsg(e), variant: "destructive" }),
  });
  const custom = form.brand === "custom" || form.brand === "generic";
  const autoreg = form.connection === "autoreg";
  // Same query as the page: tells where the DVR must dial.
  const { data: list } = useQuery({ queryKey: ["cameras"], queryFn: (): Promise<any> => cameraService.getCameras(), enabled: !!cam });
  const gateway: { enabled: boolean; host: string; port: number } | undefined = list?.gateway;
  const newDeviceId = () => {
    const bytes = new Uint8Array(5);
    crypto.getRandomValues(bytes);
    set("device_id", "dvr-" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(""));
  };

  return (
    <Dialog open={!!cam} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{cam === "new" ? tr("Add Camera") : tr("Edit Camera")}</DialogTitle>
          <DialogDescription>{tr("The password is stored encrypted and is never shown again.")}</DialogDescription>
        </DialogHeader>
        <form
          className="grid grid-cols-2 gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="col-span-2 space-y-1">
            <Label>{tr("Connection")}</Label>
            <Select value={form.connection} onValueChange={(v) => set("connection", v)}>
              <SelectTrigger aria-label={tr("Connection")}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="rtsp">{tr("Office agent (camera IP on the office network)")}</SelectItem>
                <SelectItem value="autoreg">{tr("Auto Register (the DVR connects to the CRM, no office PC)")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {autoreg && (
            <>
              <div className="col-span-2 space-y-1">
                <Label>{tr("Device ID")} *</Label>
                <div className="flex gap-2">
                  <Input
                    value={form.device_id}
                    onChange={(e) => set("device_id", e.target.value.trim())}
                    placeholder="dvr-office-1"
                    pattern="[A-Za-z0-9._\-]{8,63}"
                    title={tr("8-63 letters, numbers, - _ or .")}
                    aria-label={tr("Device ID")}
                    required
                  />
                  <Button type="button" variant="outline" onClick={newDeviceId}>{tr("Generate")}</Button>
                </div>
                <p className="text-xs text-muted-foreground">{tr("Use the same Device ID for every channel of one DVR. Hard to guess is safer.")}</p>
              </div>
              <div className="col-span-2 rounded-md border bg-muted/40 p-3 text-xs" data-testid="autoreg-help">
                {gateway?.enabled ? (
                  <>
                    <div className="mb-1 font-medium">{tr("In the DVR: Main Menu → Network → Register")}</div>
                    <div>
                      {tr("Enable")}: ✓ · {tr("Server Address")}: <span className="font-mono">{gateway.host}</span> · {tr("Port")}:{" "}
                      <span className="font-mono">{gateway.port}</span> · {tr("Device ID")}: <span className="font-mono">{form.device_id || "—"}</span>
                    </div>
                    <div className="mt-1 text-muted-foreground">{tr("Works with Dahua and CP Plus DVRs. Enter the DVR's own username and password below.")}</div>
                  </>
                ) : (
                  <div className="text-amber-700">{tr("Auto Register is not set up on this server yet (CAMERA_GATEWAY_HOST). Ask your administrator.")}</div>
                )}
              </div>
            </>
          )}
          <div className="col-span-2 space-y-1">
            <Label>{tr("Camera Name")} *</Label>
            <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder={tr("e.g. Entry Gate")} required />
          </div>
          <div className="space-y-1">
            <Label>{tr("Brand")}</Label>
            <Select value={form.brand} onValueChange={(v) => set("brand", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{BRANDS.map((b) => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>{tr("Camera Type")}</Label>
            <Select value={form.camera_type} onValueChange={(v) => set("camera_type", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ip_camera">{tr("IP Camera")}</SelectItem>
                <SelectItem value="nvr_channel">{tr("NVR Channel")}</SelectItem>
                <SelectItem value="dvr_channel">{tr("DVR Channel")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>{tr("Camera / NVR IP")}{autoreg ? " (" + tr("optional") + ")" : " *"}</Label>
            <Input value={form.ip} onChange={(e) => set("ip", e.target.value)} placeholder="192.168.1.64" required={!autoreg} />
          </div>
          <div className="space-y-1">
            <Label>{tr("RTSP Port")}</Label>
            <Input type="number" value={form.port} onChange={(e) => set("port", e.target.value)} />
          </div>
          {custom ? (
            <div className="col-span-2 space-y-1">
              <Label>{tr("Stream path")}</Label>
              <Input value={form.rtsp_path} onChange={(e) => set("rtsp_path", e.target.value)} placeholder="/stream1" />
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <Label>{tr("Channel")}</Label>
                <Input type="number" min={1} value={form.channel} onChange={(e) => set("channel", e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>{tr("Stream")}</Label>
                <Select value={form.stream} onValueChange={(v) => set("stream", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sub">{tr("Sub stream (light, recommended)")}</SelectItem>
                    <SelectItem value="main">{tr("Main stream (full quality)")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
          <div className="space-y-1">
            <Label>{autoreg ? tr("DVR username") : tr("Username")}</Label>
            <Input value={form.username} onChange={(e) => set("username", e.target.value)} autoComplete="off" />
          </div>
          <div className="space-y-1">
            <Label>{autoreg ? tr("DVR password") : tr("Password")}</Label>
            <Input
              type="password"
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
              autoComplete="new-password"
              placeholder={cam !== "new" && (cam as Camera)?.has_password ? tr("Saved — leave empty to keep") : ""}
            />
          </div>
          <div className="space-y-1">
            <Label>{tr("Location")}</Label>
            <Input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder={tr("e.g. Ground floor")} />
          </div>
          <div className="space-y-1">
            <Label>{tr("Zone")}</Label>
            <Input value={form.zone} onChange={(e) => set("zone", e.target.value)} placeholder={tr("e.g. Entry Gate")} />
          </div>
          <div className="col-span-2 flex items-center gap-2">
            <Switch checked={form.enabled} onCheckedChange={(v) => set("enabled", v)} id="cam-enabled" />
            <Label htmlFor="cam-enabled">{tr("Enabled")}</Label>
          </div>
          <DialogFooter className="col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>{tr("Cancel")}</Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} {tr("Save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** One-time setup on an office PC: download, run one line, paste the key once. */
// Finds the newest downloaded setup zip (any user's Downloads / OneDrive / Desktop), unzips it, runs the setup.
export const SETUP_CMD = [
  '$z = Get-ChildItem "C:\\Users\\*\\Downloads\\crm-camera-agent*.zip", "C:\\Users\\*\\OneDrive\\Downloads\\crm-camera-agent*.zip", "C:\\Users\\*\\Desktop\\crm-camera-agent*.zip" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1',
  'if (-not $z) { Write-Host "Setup zip not found - click Download setup again" -ForegroundColor Red } else { Expand-Archive $z.FullName "C:\\crm-agent-setup" -Force; powershell -ExecutionPolicy Bypass -File "C:\\crm-agent-setup\\crm-camera-agent\\install-agent.ps1" }',
].join("\n");

function AgentSetupCard() {
  const { toast } = useToast();
  const download = useMutation({
    mutationFn: () => cameraService.downloadAgentSetup(),
    onSuccess: (name: string) => toast({ title: tr("Downloaded"), description: name }),
    onError: (e) => toast({ title: tr("Could not download"), description: errMsg(e), variant: "destructive" }),
  });
  const copy = () => navigator.clipboard?.writeText(SETUP_CMD).then(() => toast({ title: tr("Copied") }));
  const steps = [
    tr("Click \"Download setup\" on the office PC (it must stay in the office, on the DVR network, and stay switched on)."),
        tr("Click \"New agent key\" below and copy the key."),
    tr("Open PowerShell, paste the lines below and press Enter (no need to unzip). Click Yes, then paste the key once (it stays hidden)."),
  ];
  return (
    <Card data-testid="agent-setup">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-base">{tr("Office agent setup (one time)")}</CardTitle>
          <CardDescription>{tr("After this the agent starts by itself when the PC starts, runs hidden and restarts itself. Nobody has to run a command again.")}</CardDescription>
        </div>
        <Button size="sm" onClick={() => download.mutate()} disabled={download.isPending} data-testid="agent-setup-download">
          {download.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Download className="mr-1 h-4 w-4" />} {tr("Download setup")}
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {steps.map((s) => <li key={s}>{s}</li>)}
        </ol>
        <div className="flex items-start gap-2 rounded-md border-2 border-amber-400 bg-slate-900 p-3">
          <pre data-testid="agent-setup-cmd" className="min-w-0 flex-1 whitespace-pre-wrap break-all font-mono text-sm text-amber-300">{SETUP_CMD}</pre>
          <Button size="sm" variant="secondary" onClick={copy}><Copy className="mr-1 h-4 w-4" />{tr("Copy")}</Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {tr("On / off later: Desktop > \"CRM Camera Agent\" folder > start-agent, stop-agent, agent-status. Remove: run the same line with -Uninstall at the end.")}
        </p>
      </CardContent>
    </Card>
  );
}

function AgentPanel() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: agents = [] } = useQuery({ queryKey: ["camera-agents"], queryFn: (): Promise<any> => cameraService.getAgents(), refetchInterval: 15000 });
  const [newKey, setNewKey] = useState<string | null>(null);
  // true = the dialog shows a key that already existed ("Show key"), not a new one.
  const [shownAgain, setShownAgain] = useState(false);
  const apiUrl = (import.meta.env.VITE_API_URL || `${window.location.origin}/api`).replace(/\/+$/, "");

  const create = useMutation({
    mutationFn: () => cameraService.createAgent("Office agent"),
    onSuccess: (r: any) => {
      setShownAgain(false);
      setNewKey(r.key);
      qc.invalidateQueries({ queryKey: ["camera-agents"] });
    },
    onError: (e) => toast({ title: tr("Could not create key"), description: errMsg(e), variant: "destructive" }),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => cameraService.revokeAgent(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["camera-agents"] });
      toast({ title: tr("Key revoked and deleted") });
    },
    onError: (e) => toast({ title: tr("Could not revoke key"), description: errMsg(e), variant: "destructive" }),
  });
  const showKey = useMutation({
    mutationFn: (id: string) => cameraService.showAgentKey(id),
    onSuccess: (r: any) => {
      if (!r?.key) return toast({ title: tr("Key not available"), variant: "destructive" });
      setShownAgain(true);
      setNewKey(r.key);
    },
    onError: (e) => toast({ title: tr("Key not available"), description: errMsg(e), variant: "destructive" }),
  });
  const copy = (t: string) => navigator.clipboard?.writeText(t).then(() => toast({ title: tr("Copied") }));
  const cmd = newKey ? `set CRM_API_URL=${apiUrl}\nset CAMERA_AGENT_KEY=${newKey}\nnode camera-agent.js` : "";

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-base">{tr("Office Agent")}</CardTitle>
          <CardDescription>{tr("A small program on an office PC that can reach the cameras. It checks them and sends status and pictures to the CRM.")}</CardDescription>
        </div>
        <Button size="sm" variant="outline" onClick={() => create.mutate()} disabled={create.isPending}>
          <KeyRound className="mr-1 h-4 w-4" /> {tr("New agent key")}
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {agents.length === 0 && <p className="text-sm text-muted-foreground">{tr("No agent key yet.")}</p>}
        {agents.map((a: any) => (
          <div key={a._id} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
            <span className="min-w-0 truncate">
              <b>{a.name}</b> <span className="font-mono text-xs text-muted-foreground">{a.key_hint}…</span>{" "}
              {a.revoked ? (
                <Badge variant="outline">{tr("Revoked")}</Badge>
              ) : a.online ? (
                <>
                  <Badge className="bg-emerald-600 hover:bg-emerald-600">{tr("Running")}</Badge>
                  {a.ai_model && (
                    <Badge data-testid="agent-ai" variant="outline" className="ml-1 gap-1 border-amber-400 text-amber-700">
                      <Sparkles className="h-3 w-3" /> {tr("AI on")}
                    </Badge>
                  )}
                </>
              ) : (
                <Badge variant="secondary">{tr("Not running")}</Badge>
              )}
              <span className="ml-2 text-xs text-muted-foreground">{tr("last seen")} {when(a.last_seen_at)}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {a.can_show_key && (
                <Button size="sm" variant="ghost" onClick={() => showKey.mutate(a._id)} disabled={showKey.isPending}>
                  <Eye className="mr-1 h-4 w-4" /> {tr("Show key")}
                </Button>
              )}
              <Button size="sm" variant="ghost" className="text-red-600" onClick={() => window.confirm(tr("Revoke this key? The agent using it stops working and the key is deleted.")) && revoke.mutate(a._id)}>
                {tr("Revoke")}
              </Button>
            </span>
          </div>
        ))}
      </CardContent>

      <Dialog open={!!newKey} onOpenChange={(o) => { if (!o) { setNewKey(null); setShownAgain(false); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{shownAgain ? tr("Agent key") : tr("Agent key created")}</DialogTitle>
            <DialogDescription>{tr("Keep it private. You can open it again later with Show key. Run these lines on the office PC (in the camera-agent folder):")}</DialogDescription>
          </DialogHeader>
          <pre className="whitespace-pre-wrap break-all rounded-md bg-slate-900 p-3 text-xs text-emerald-300">{cmd}</pre>
          <DialogFooter>
            <Button variant="outline" onClick={() => copy(newKey || "")}><Copy className="mr-1 h-4 w-4" />{tr("Copy key")}</Button>
            <Button onClick={() => copy(cmd)}><Copy className="mr-1 h-4 w-4" />{tr("Copy commands")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function CameraSettings() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { isAdmin, can } = usePermissions();
  const canCreate = isAdmin || can(MODULE, "Create");
  const canEdit = isAdmin || can(MODULE, "Edit");
  const canDelete = isAdmin || can(MODULE, "Delete");
  const [editing, setEditing] = useState<Camera | "new" | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const [live, setLive] = useState<Camera | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ["cameras"], queryFn: (): Promise<any> => cameraService.getCameras(), refetchInterval: testing ? 3000 : 15000 });
  const cams: Camera[] = data?.data || [];

  // "Filter" button: rules run in the browser on the loaded cameras.
  const [ruleFilter, setRuleFilter] = useRuleFilter("cameras");
  const cameraFilterFields: FilterField[] = useMemo(() => [
    { key: "name", label: tr("Camera"), type: "text" },
    { key: "location", label: tr("Location"), type: "text" },
    { key: "zone", label: tr("Zone"), type: "text" },
    { key: "status", label: tr("Status"), type: "select", options: [{ value: "online", label: tr("Online") }, { value: "offline", label: tr("Offline") }, { value: "unknown", label: tr("Not checked yet") }] },
    { key: "brand", label: tr("Brand"), type: "select", options: BRANDS.map((b) => ({ value: b.value, label: b.label })) },
    { key: "camera_type", label: tr("Camera type"), type: "select", options: [{ value: "ip_camera", label: tr("IP Camera") }, { value: "nvr_channel", label: tr("NVR Channel") }, { value: "dvr_channel", label: tr("DVR Channel") }] },
    { key: "connection", label: tr("Connection"), type: "select", get: (c: Camera) => c.connection || "rtsp", options: [{ value: "rtsp", label: tr("Office agent") }, { value: "autoreg", label: tr("Auto Register") }] },
    { key: "stream", label: tr("Stream"), type: "select", options: [{ value: "sub", label: tr("Sub stream") }, { value: "main", label: tr("Main stream") }] },
    { key: "address", label: tr("Address"), type: "text", get: (c: Camera) => (c.connection === "autoreg" ? c.device_id : `${c.ip} ${c.rtsp_preview}`) },
    { key: "people_now", label: tr("People now"), type: "number", get: (c: Camera) => (freshPeople(c) ? c.people_now : null) },
    { key: "last_checked_at", label: tr("Last checked"), type: "date" },
    { key: "last_online_at", label: tr("Last online"), type: "date" },
    { key: "p_online", label: tr("Online now"), type: "preset", test: (c: Camera) => c.enabled && c.status === "online" },
    { key: "p_offline", label: tr("Offline / with an error"), type: "preset", test: (c: Camera) => c.enabled && (c.status === "offline" || !!c.last_error) },
    { key: "p_disabled", label: tr("Turned off"), type: "preset", test: (c: Camera) => !c.enabled },
    { key: "p_people", label: tr("People seen now"), type: "preset", test: (c: Camera) => freshPeople(c) && (c.people_now || 0) > 0 },
  ], []);
  const shownCams = applyRuleFilter(cams, ruleFilter, cameraFilterFields);

  // Stop the quick refresh once the agent answered the test (or after 40 s).
  useEffect(() => {
    if (!testing) return;
    const cam = cams.find((c) => c._id === testing);
    if (cam && cam.last_checked_at && cam.test_requested_at && cam.last_checked_at >= cam.test_requested_at) {
      toast({
        title: cam.status === "online" ? tr("Camera connected") : tr("Camera not reachable"),
        description: cam.status === "online" ? cam.name : cam.last_error || cam.name,
        variant: cam.status === "online" ? undefined : "destructive",
      });
      setTesting(null);
    }
  }, [cams, testing, toast]);
  useEffect(() => {
    if (!testing) return;
    const t = window.setTimeout(() => {
      setTesting(null);
      toast({ title: tr("No answer from the office agent"), description: tr("Make sure the agent is running on the office PC."), variant: "destructive" });
    }, 40000);
    return () => window.clearTimeout(t);
  }, [testing, toast]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["cameras"] });
    qc.invalidateQueries({ queryKey: ["cameras-overview"] });
  };
  const test = useMutation({
    mutationFn: (id: string) => cameraService.testCamera(id),
    onSuccess: (r: any, id) => {
      if (!r.agent_online && !r.via_gateway) {
        toast({ title: tr("Office agent is not running"), description: tr("The test runs as soon as the agent starts."), variant: "destructive" });
        return;
      }
      setTesting(id);
      refresh();
    },
    onError: (e) => toast({ title: tr("Test failed"), description: errMsg(e), variant: "destructive" }),
  });
  const toggle = useMutation({
    mutationFn: (c: Camera) => cameraService.updateCamera(c._id, { enabled: !c.enabled }),
    onSuccess: refresh,
    onError: (e) => toast({ title: tr("Could not update"), description: errMsg(e), variant: "destructive" }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => cameraService.deleteCamera(id),
    onSuccess: refresh,
    onError: (e) => toast({ title: tr("Could not delete"), description: errMsg(e), variant: "destructive" }),
  });

  return (
    <div className="space-y-4">
      {data && needsAgent(cams) && <AgentBanner online={data.agent_online} lastSeen={data.agent_last_seen_at} agents={data.agents} />}
      {isAdmin && <AgentSetupCard />}
      {isAdmin && <AgentPanel />}
      {isAdmin && <FacesAndAlerts />}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">{tr("Cameras")}</CardTitle>
          <div className="flex items-center gap-2">
            <RuleFilter moduleKey="cameras" fields={cameraFilterFields} value={ruleFilter} onChange={setRuleFilter} />
            {canCreate && (
              <Button size="sm" onClick={() => setEditing("new")}><Plus className="mr-1 h-4 w-4" />{tr("Add Camera")}</Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : cams.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{tr("No cameras yet.")}</p>
          ) : shownCams.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{tr("No cameras match the filter.")}</p>
          ) : (
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2">{tr("Camera")}</th>
                  <th>{tr("Location / Zone")}</th>
                  <th>{tr("Address")}</th>
                  <th>{tr("Status")}</th>
                  <th>{tr("Last checked")}</th>
                  <th className="text-right">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {shownCams.map((c) => (
                  <tr key={c._id} className="border-b last:border-0 align-top">
                    <td className="py-2 font-medium">{c.name}<div className="text-xs font-normal text-muted-foreground">{BRANDS.find((b) => b.value === c.brand)?.label}</div></td>
                    <td className="py-2">{c.location || "—"}<div className="text-xs text-muted-foreground">{c.zone}</div></td>
                    <td className="py-2 font-mono text-xs break-all">
                      {c.connection === "autoreg" ? (
                        <span data-testid="autoreg-row">{tr("Auto Register")} · {c.device_id} · {tr("Channel")} {c.channel}</span>
                      ) : (
                        c.rtsp_preview
                      )}
                    </td>
                    <td className="py-2">
                      <StatusBadge cam={c} />
                      {c.enabled && c.status === "offline" && c.last_error && <div className="mt-1 max-w-[220px] text-xs text-red-600">{c.last_error}</div>}
                    </td>
                    <td className="py-2 text-xs">{when(c.last_checked_at)}</td>
                    <td className="py-2">
                      <div className="flex justify-end gap-1">
                        {data?.live_enabled && (
                          <Button size="sm" variant="outline" onClick={() => setLive(c)} disabled={!c.enabled} title={tr("Watch live")}>
                            <Video className="h-4 w-4" />
                            <span className="ml-1 hidden lg:inline">{tr("Live")}</span>
                          </Button>
                        )}
                        {canEdit && (
                          <Button size="sm" variant="outline" onClick={() => test.mutate(c._id)} disabled={!c.enabled || testing === c._id} title={tr("Test Connection")}>
                            {testing === c._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cctv className="h-4 w-4" />}
                            <span className="ml-1 hidden lg:inline">{tr("Test")}</span>
                          </Button>
                        )}
                        {canEdit && <Switch checked={c.enabled} onCheckedChange={() => toggle.mutate(c)} title={tr("Enabled")} className="mt-1.5" />}
                        {canEdit && <Button size="icon" variant="ghost" onClick={() => setEditing(c)} title={tr("Edit")}><Pencil className="h-4 w-4" /></Button>}
                        {canDelete && (
                          <Button size="icon" variant="ghost" className="text-red-600" title={tr("Delete")} onClick={() => window.confirm(tr("Delete this camera?")) && remove.mutate(c._id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
      <CameraDialog cam={editing} onClose={() => setEditing(null)} />
      <LivePlayer cam={live} onClose={() => setLive(null)} />
    </div>
  );
}

export default function CameraTracking({ view }: { view: "overview" | "cameras" }) {
  return (
    <DashboardLayout>
      <div className="space-y-4 p-4 md:p-6">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold">
            <Cctv className="h-5 w-5 text-primary" /> {view === "overview" ? tr("Tracking Overview") : tr("Camera Settings")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {tr("AI Camera Tracking — cameras, connection status, live video, people count and staff presence.")}
          </p>
        </div>
        {view === "overview" ? <Overview /> : <CameraSettings />}
      </div>
    </DashboardLayout>
  );
}
