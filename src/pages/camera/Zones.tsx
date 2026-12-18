// AI Camera Tracking Phase 4: zones (desk / area / entry) drawn on a camera
// picture, and "who was where today" from the office agent's people boxes.
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageOff, Loader2, MapPin, RefreshCw, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cameraService } from "@/api/services/camera.service";
import { staffService } from "@/api/services/staff.service";
import { useToast } from "@/hooks/use-toast";
import { formatDuration } from "@/lib/duration";
import { tr } from "@/lib/i18nText";

export type Zone = {
  _id: string; camera_id: string; name: string; kind: "desk" | "area" | "entry"; points: number[][];
  staff_id?: string | null; staff_name?: string; camera_name?: string; camera_online?: boolean;
  occupied_now: boolean; people_now: number; occupied_sec: number; first_seen_at?: string | null; last_seen_at?: string | null;
};

const KINDS = [
  { value: "desk", label: "Desk" },
  { value: "area", label: "Area" },
  { value: "entry", label: "Entry" },
];
const errMsg = (e: any) => e?.response?.data?.message || e?.message || "Something went wrong";
const time = (d?: string | null) => (d ? new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");
const clamp = (v: number) => Math.min(1, Math.max(0, v));

type Draft = { x1: number; y1: number; x2: number; y2: number };
const rectPoints = (d: Draft) => {
  const [l, r] = [Math.min(d.x1, d.x2), Math.max(d.x1, d.x2)];
  const [t, b] = [Math.min(d.y1, d.y2), Math.max(d.y1, d.y2)];
  return [[l, t], [r, t], [r, b], [l, b]].map((p) => p.map((v) => Math.round(v * 1000) / 1000));
};

// Colour per zone type (stroke, fill, label background).
const KIND_STYLE: Record<string, { stroke: string; fill: string; label: string; dot: string }> = {
  desk: { stroke: "#2563eb", fill: "rgba(37,99,235,0.16)", label: "bg-blue-600", dot: "bg-blue-600" },
  area: { stroke: "#7c3aed", fill: "rgba(124,58,237,0.16)", label: "bg-violet-600", dot: "bg-violet-600" },
  entry: { stroke: "#059669", fill: "rgba(5,150,105,0.16)", label: "bg-emerald-600", dot: "bg-emerald-600" },
};
const styleOf = (kind: string) => KIND_STYLE[kind] || KIND_STYLE.desk;

type EditorCam = { _id: string; name: string; status?: string; people_boxes?: number[][]; people_at?: string };
type Form = { name: string; kind: string; staff_id: string };
const EMPTY_FORM: Form = { name: "", kind: "desk", staff_id: "none" };

/** Zone fields: name, type, staff. Used for a new zone and for editing one. */
function ZoneFields({ form, setForm, staff }: { form: Form; setForm: (f: Form) => void; staff: any[] }) {
  return (
    <div className="space-y-3">
      <div>
        <Label>{tr("Zone name")} *</Label>
        <Input autoFocus value={form.name} maxLength={80} placeholder={tr("e.g. Desk - Ramesh")} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </div>
      <div>
        <Label>{tr("Type")}</Label>
        <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {KINDS.map((k) => (
              <SelectItem key={k.value} value={k.value}>
                <span className="inline-flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${styleOf(k.value).dot}`} />{tr(k.label)}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>{tr("Staff (optional)")}</Label>
        <Select value={form.staff_id} onValueChange={(v) => setForm({ ...form, staff_id: v })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{tr("— Nobody —")}</SelectItem>
            {staff.filter((s: any) => s.active !== false).map((s: any) => (
              <SelectItem key={s._id} value={s._id}>{[s.firstname, s.lastname].filter(Boolean).join(" ")}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="mt-1 text-xs text-muted-foreground">{tr("For a desk: whose desk it is. Time on this desk then shows under their name.")}</p>
      </div>
    </div>
  );
}

/** Draw zones on the latest camera picture, name them, edit or delete them. */
export function ZoneEditor({ cam, onClose }: { cam: EditorCam | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [img, setImg] = useState<{ url: string; takenAt: string | null } | null>(null);
  const [loadingImg, setLoadingImg] = useState(false);
  const [reload, setReload] = useState(0);
  const [ratio, setRatio] = useState(16 / 9);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const drawing = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  const { data: zonesRes } = useQuery({
    queryKey: ["camera-zones", cam?._id],
    queryFn: (): Promise<any> => cameraService.getZones({ camera_id: cam?._id }),
    enabled: !!cam,
    refetchInterval: 30000,
  });
  const zones: Zone[] = zonesRes?.data || [];
  const { data: staff = [] } = useQuery({
    queryKey: ["staff-assignable"],
    queryFn: async (): Promise<any[]> => {
      const r: any = await staffService.getAssignable();
      return Array.isArray(r) ? r : r?.data || [];
    },
    enabled: !!cam,
  });
  const current = zones.find((z) => z._id === selected) || null;

  // Fresh dialog for each camera.
  useEffect(() => {
    setDraft(null);
    setSelected(null);
    setForm(EMPTY_FORM);
  }, [cam?._id]);

  // Latest picture (again on "Refresh picture").
  useEffect(() => {
    if (!cam) return;
    let alive = true;
    let url: string | null = null;
    setLoadingImg(true);
    cameraService
      .getSnapshotUrl(cam._id)
      .then((r: any) => {
        if (!alive || !r) return;
        url = r.url;
        setImg(r);
      })
      .catch(() => {})
      .finally(() => alive && setLoadingImg(false));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [cam?._id, reload]);
  useEffect(() => { if (!cam) setImg(null); }, [cam]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["camera-zones"] });
  const body = () => ({ name: form.name.trim(), kind: form.kind, staff_id: form.staff_id === "none" ? null : form.staff_id });
  const create = useMutation({
    mutationFn: () => cameraService.createZone(cam!._id, { ...body(), points: rectPoints(draft!) }),
    onSuccess: () => {
      toast({ title: tr("Zone saved") });
      setDraft(null);
      setForm(EMPTY_FORM);
      refresh();
    },
    onError: (e) => toast({ title: tr("Could not save zone"), description: errMsg(e), variant: "destructive" }),
  });
  const update = useMutation({
    mutationFn: () => cameraService.updateZone(selected!, body()),
    onSuccess: () => {
      toast({ title: tr("Zone saved") });
      setSelected(null);
      setForm(EMPTY_FORM);
      refresh();
    },
    onError: (e) => toast({ title: tr("Could not save zone"), description: errMsg(e), variant: "destructive" }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => cameraService.deleteZone(id),
    onSuccess: () => {
      setSelected(null);
      setForm(EMPTY_FORM);
      refresh();
    },
    onError: (e) => toast({ title: tr("Could not delete zone"), description: errMsg(e), variant: "destructive" }),
  });

  const pick = (z: Zone) => {
    setDraft(null);
    setSelected(z._id);
    setForm({ name: z.name, kind: z.kind, staff_id: z.staff_id || "none" });
  };
  const cancel = () => {
    setDraft(null);
    setSelected(null);
    setForm(EMPTY_FORM);
  };

  const at = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / (r.width || 1)), y: clamp((e.clientY - r.top) / (r.height || 1)) };
  };
  const down = (e: React.PointerEvent) => {
    const p = at(e);
    drawing.current = true;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setSelected(null);
    setDraft({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const p = at(e);
    setDraft((d) => (d ? { ...d, x2: p.x, y2: p.y } : d));
  };
  const up = () => {
    drawing.current = false;
    setDraft((d) => {
      const ok = d && Math.abs(d.x2 - d.x1) > 0.02 && Math.abs(d.y2 - d.y1) > 0.02;
      if (ok) setForm((f) => ({ ...EMPTY_FORM, kind: f.kind }));
      return ok ? d : null;
    });
  };

  const poly = (pts: number[][]) => pts.map((p) => p.join(",")).join(" ");
  // AI people boxes of this very picture help to place a desk zone.
  const boxes =
    img?.takenAt && cam?.people_at && Math.abs(new Date(img.takenAt).getTime() - new Date(cam.people_at).getTime()) < 5000 ? cam.people_boxes || [] : [];

  return (
    <Dialog open={!!cam} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[94vh] w-[96vw] max-w-6xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><MapPin className="h-5 w-5 text-primary" />{tr("Zones")} — {cam?.name}</DialogTitle>
          <DialogDescription>{tr("Mark desks, areas and the entry on this camera. The AI then tells whether each one is occupied and for how long today.")}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Picture */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{tr("Drag on the picture to draw a new zone. Click a zone in the list to edit it.")}</span>
              <Button size="sm" variant="outline" onClick={() => setReload((n) => n + 1)} disabled={loadingImg}>
                <RefreshCw className={`mr-1 h-3.5 w-3.5 ${loadingImg ? "animate-spin" : ""}`} />{tr("Refresh picture")}
              </Button>
            </div>
            <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg bg-slate-900">
              {img ? (
                <div ref={box} data-testid="zone-canvas" className="relative h-full max-w-full touch-none select-none" style={{ aspectRatio: ratio, cursor: "crosshair" }}
                  onPointerDown={down} onPointerMove={move} onPointerUp={up}>
                  <img src={img.url} alt={cam?.name} draggable={false} className="pointer-events-none h-full w-full object-fill"
                    onLoad={(e) => { const { naturalWidth: w, naturalHeight: h } = e.currentTarget; if (w && h) setRatio(w / h); }} />
                  <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1 1" preserveAspectRatio="none">
                    {zones.map((z) => {
                      const st = styleOf(z.kind);
                      const on = z._id === selected;
                      return (
                        <polygon key={z._id} points={poly(z.points)} fill={on ? "rgba(245,158,11,0.28)" : st.fill}
                          stroke={on ? "#f59e0b" : st.stroke} strokeWidth={on ? 0.006 : 0.004} strokeDasharray={z.occupied_now ? undefined : "0.012 0.008"} />
                      );
                    })}
                    {boxes.map((b, i) => (
                      <rect key={i} x={b[0]} y={b[1]} width={b[2]} height={b[3]} fill="none" stroke="#facc15" strokeWidth={0.003} />
                    ))}
                    {draft && <polygon points={poly(rectPoints(draft))} fill="rgba(251,191,36,0.25)" stroke="#f59e0b" strokeWidth={0.005} />}
                  </svg>
                  {zones.map((z) => (
                    <span key={z._id} className={`pointer-events-none absolute max-w-[45%] truncate rounded-br px-1.5 py-0.5 text-[11px] font-medium text-white ${z._id === selected ? "bg-amber-500" : styleOf(z.kind).label}`}
                      style={{ left: `${Math.min(...z.points.map((p) => p[0])) * 100}%`, top: `${Math.min(...z.points.map((p) => p[1])) * 100}%` }}>
                      {z.name}{z.occupied_now ? " ●" : ""}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1 px-4 text-center text-xs text-slate-400">
                  {loadingImg ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImageOff className="h-6 w-6" />}
                  {loadingImg ? tr("Loading picture…") : tr("No picture yet. Start the office agent so the camera sends a picture.")}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              {KINDS.map((k) => (
                <span key={k.value} className="inline-flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded-sm ${styleOf(k.value).dot}`} />{tr(k.label)}</span>
              ))}
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm border-2 border-yellow-400" />{tr("Person (AI)")}</span>
              <span>{tr("Solid line = occupied now, dashed = empty")}</span>
            </div>
          </div>

          {/* Side panel */}
          <div className="space-y-3">
            {draft ? (
              <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50/60 p-3 dark:bg-amber-950/20">
                <p className="text-sm font-semibold">{tr("New zone")}</p>
                <ZoneFields form={form} setForm={setForm} staff={staff} />
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={cancel}>{tr("Cancel")}</Button>
                  <Button onClick={() => create.mutate()} disabled={!form.name.trim() || create.isPending}>
                    {create.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{tr("Save zone")}
                  </Button>
                </div>
              </div>
            ) : current ? (
              <div className="space-y-3 rounded-lg border border-amber-300 p-3">
                <p className="text-sm font-semibold">{tr("Edit zone")}</p>
                <ZoneFields form={form} setForm={setForm} staff={staff} />
                <div className="flex items-center justify-between gap-2">
                  <Button variant="ghost" className="text-red-600" onClick={() => window.confirm(tr("Delete this zone and its time records?")) && remove.mutate(current._id)}>
                    <Trash2 className="mr-1 h-4 w-4" />{tr("Delete")}
                  </Button>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={cancel}>{tr("Cancel")}</Button>
                    <Button onClick={() => update.mutate()} disabled={!form.name.trim() || update.isPending}>
                      {update.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{tr("Save")}
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <ol className="list-decimal space-y-1 rounded-lg bg-muted/50 p-3 pl-7 text-xs text-muted-foreground">
                <li>{tr("Drag a box over a desk: the chair and the person sitting there.")}</li>
                <li>{tr("Name it and, for a desk, choose whose desk it is.")}</li>
                <li>{tr("Keep boxes apart so one person is not counted on two desks.")}</li>
              </ol>
            )}

            <div>
              <p className="mb-2 text-sm font-semibold">{tr("Zones on this camera")} <span className="font-normal text-muted-foreground">({zones.length})</span></p>
              {zones.length === 0 && <p className="text-sm text-muted-foreground">{tr("No zones on this camera yet.")}</p>}
              <div className="max-h-[40vh] space-y-1.5 overflow-y-auto pr-1">
                {zones.map((z) => (
                  <button key={z._id} type="button" data-testid="zone-item" onClick={() => pick(z)}
                    className={`flex w-full items-center gap-2 rounded-md border px-2.5 py-2 text-left text-sm transition hover:bg-muted ${z._id === selected ? "border-amber-400 bg-amber-50 dark:bg-amber-950/20" : ""}`}>
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${styleOf(z.kind).dot}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{z.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {tr(KINDS.find((k) => k.value === z.kind)?.label || z.kind)}{z.staff_name ? ` · ${z.staff_name}` : ""}
                      </span>
                    </span>
                    {z.occupied_now ? (
                      <Badge className="shrink-0 bg-emerald-600 hover:bg-emerald-600">{tr("Occupied")}</Badge>
                    ) : (
                      <Badge variant="outline" className="shrink-0">{tr("Empty")}</Badge>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Overview card: each zone's state now and its time today. Hidden until a zone exists. */
export function ZonesToday() {
  const { data } = useQuery({ queryKey: ["camera-zones", "today"], queryFn: (): Promise<any> => cameraService.getZones({}), refetchInterval: 30000 });
  const zones: Zone[] = [...(data?.data || [])].sort(
    (a: Zone, b: Zone) => Number(b.occupied_now) - Number(a.occupied_now) || b.occupied_sec - a.occupied_sec,
  );
  if (!zones.length) return null;
  const longest = Math.max(1, ...zones.map((z) => z.occupied_sec));
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{tr("Zones today")}</CardTitle>
        <CardDescription>{tr("Time someone was in each zone today, from the AI pictures (about every 30 seconds). Nobody is identified by face.")}</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2">{tr("Zone")}</th>
              <th className="py-2">{tr("Camera")}</th>
              <th className="py-2">{tr("Staff")}</th>
              <th className="py-2">{tr("Now")}</th>
              <th className="py-2">{tr("Time today")}</th>
              <th className="py-2">{tr("First seen")}</th>
              <th className="py-2">{tr("Last seen")}</th>
            </tr>
          </thead>
          <tbody>
            {zones.map((z) => (
              <tr key={z._id} data-testid="zone-row" className="border-b last:border-0">
                <td className="py-2 font-medium">
                  <span className="inline-flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${styleOf(z.kind).dot}`} />{z.name}</span>
                </td>
                <td className="py-2">{z.camera_name || "—"}</td>
                <td className="py-2">{z.staff_name || "—"}</td>
                <td className="py-2">
                  {!z.camera_online ? (
                    <Badge variant="secondary">{tr("Unknown")}</Badge>
                  ) : z.occupied_now ? (
                    <Badge className="bg-emerald-600 hover:bg-emerald-600">{tr("Occupied")} ({z.people_now})</Badge>
                  ) : (
                    <Badge variant="outline">{tr("Empty")}</Badge>
                  )}
                </td>
                <td className="py-2">
                  <div className="font-mono text-xs">{formatDuration(z.occupied_sec)}</div>
                  <div className="mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.round((z.occupied_sec / longest) * 100)}%` }} />
                  </div>
                </td>
                <td className="py-2">{time(z.first_seen_at)}</td>
                <td className="py-2">{time(z.last_seen_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
