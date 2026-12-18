// AI Camera Tracking Phase 4: zones (desk / area / entry) drawn on a camera
// picture, and "who was where today" from the office agent's people boxes.
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageOff, Loader2, MapPin, Trash2 } from "lucide-react";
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

/** Draw rectangles on the latest camera picture and name them. */
export function ZoneEditor({ cam, onClose }: { cam: { _id: string; name: string } | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [img, setImg] = useState<string | null>(null);
  const [loadingImg, setLoadingImg] = useState(false);
  const [ratio, setRatio] = useState(16 / 9);
  const [draft, setDraft] = useState<Draft | null>(null);
  const drawing = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState({ name: "", kind: "desk", staff_id: "none" });

  const { data: zonesRes } = useQuery({
    queryKey: ["camera-zones", cam?._id],
    queryFn: (): Promise<any> => cameraService.getZones({ camera_id: cam?._id }),
    enabled: !!cam,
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

  useEffect(() => {
    if (!cam) return;
    let alive = true;
    let url: string | null = null;
    setDraft(null);
    setForm({ name: "", kind: "desk", staff_id: "none" });
    setLoadingImg(true);
    cameraService
      .getSnapshotUrl(cam._id)
      .then((r: any) => {
        if (!alive || !r) return;
        url = r.url;
        setImg(r.url);
      })
      .catch(() => {})
      .finally(() => alive && setLoadingImg(false));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
      setImg(null);
    };
  }, [cam?._id]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["camera-zones"] });
  };
  const create = useMutation({
    mutationFn: () =>
      cameraService.createZone(cam!._id, {
        name: form.name.trim(),
        kind: form.kind,
        points: rectPoints(draft!),
        staff_id: form.staff_id === "none" ? null : form.staff_id,
      }),
    onSuccess: () => {
      toast({ title: tr("Zone saved") });
      setDraft(null);
      setForm((f) => ({ ...f, name: "", staff_id: "none" }));
      refresh();
    },
    onError: (e) => toast({ title: tr("Could not save zone"), description: errMsg(e), variant: "destructive" }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => cameraService.deleteZone(id),
    onSuccess: refresh,
    onError: (e) => toast({ title: tr("Could not delete zone"), description: errMsg(e), variant: "destructive" }),
  });

  const at = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / (r.width || 1)), y: clamp((e.clientY - r.top) / (r.height || 1)) };
  };
  const down = (e: React.PointerEvent) => {
    const p = at(e);
    drawing.current = true;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDraft({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const p = at(e);
    setDraft((d) => (d ? { ...d, x2: p.x, y2: p.y } : d));
  };
  const up = () => {
    drawing.current = false;
    setDraft((d) => (d && Math.abs(d.x2 - d.x1) > 0.02 && Math.abs(d.y2 - d.y1) > 0.02 ? d : null));
  };

  const poly = (pts: number[][]) => pts.map((p) => p.join(",")).join(" ");

  return (
    <Dialog open={!!cam} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><MapPin className="h-5 w-5 text-primary" />{tr("Zones")} — {cam?.name}</DialogTitle>
          <DialogDescription>{tr("Drag on the picture to draw a zone (a desk, an area or the entry), then give it a name and save.")}</DialogDescription>
        </DialogHeader>

        <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-md bg-slate-900">
          {img ? (
            <div ref={box} data-testid="zone-canvas" className="relative h-full max-w-full touch-none select-none" style={{ aspectRatio: ratio, cursor: "crosshair" }}
              onPointerDown={down} onPointerMove={move} onPointerUp={up}>
              <img src={img} alt={cam?.name} draggable={false} className="pointer-events-none h-full w-full object-fill"
                onLoad={(e) => { const { naturalWidth: w, naturalHeight: h } = e.currentTarget; if (w && h) setRatio(w / h); }} />
              <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1 1" preserveAspectRatio="none">
                {zones.map((z) => (
                  <polygon key={z._id} points={poly(z.points)} fill="rgba(59,130,246,0.18)" stroke="#3b82f6" strokeWidth={0.004} />
                ))}
                {draft && <polygon points={poly(rectPoints(draft))} fill="rgba(251,191,36,0.25)" stroke="#f59e0b" strokeWidth={0.005} />}
              </svg>
              {zones.map((z) => (
                <span key={z._id} className="pointer-events-none absolute rounded bg-blue-600/90 px-1 text-[10px] text-white"
                  style={{ left: `${Math.min(...z.points.map((p) => p[0])) * 100}%`, top: `${Math.min(...z.points.map((p) => p[1])) * 100}%` }}>
                  {z.name}
                </span>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1 text-xs text-slate-400">
              {loadingImg ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImageOff className="h-6 w-6" />}
              {loadingImg ? tr("Loading picture…") : tr("No picture yet. Start the office agent so the camera sends a picture.")}
            </div>
          )}
        </div>

        {draft && (
          <div className="grid gap-3 rounded-md border border-amber-300 bg-amber-50/50 p-3 md:grid-cols-4">
            <div className="md:col-span-2">
              <Label>{tr("Zone name")} *</Label>
              <Input autoFocus value={form.name} maxLength={80} placeholder={tr("e.g. Desk - Ramesh")} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <Label>{tr("Type")}</Label>
              <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{tr(k.label)}</SelectItem>)}</SelectContent>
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
            </div>
            <div className="flex justify-end gap-2 md:col-span-4">
              <Button variant="outline" onClick={() => setDraft(null)}>{tr("Cancel")}</Button>
              <Button onClick={() => create.mutate()} disabled={!form.name.trim() || create.isPending}>
                {create.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{tr("Save zone")}
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {zones.length === 0 && <p className="text-sm text-muted-foreground">{tr("No zones on this camera yet.")}</p>}
          {zones.map((z) => (
            <div key={z._id} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
              <span className="min-w-0 truncate">
                <b>{z.name}</b> <Badge variant="outline" className="ml-1">{tr(KINDS.find((k) => k.value === z.kind)?.label || z.kind)}</Badge>
                {z.staff_name && <span className="ml-2 text-muted-foreground">{z.staff_name}</span>}
              </span>
              <Button size="icon" variant="ghost" className="text-red-600" title={tr("Delete")}
                onClick={() => window.confirm(tr("Delete this zone and its time records?")) && remove.mutate(z._id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Overview card: each zone's state now and its time today. Hidden until a zone exists. */
export function ZonesToday() {
  const { data } = useQuery({ queryKey: ["camera-zones", "today"], queryFn: (): Promise<any> => cameraService.getZones({}), refetchInterval: 30000 });
  const zones: Zone[] = data?.data || [];
  if (!zones.length) return null;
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
                <td className="py-2 font-medium">{z.name}</td>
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
                <td className="py-2 font-mono text-xs">{formatDuration(z.occupied_sec)}</td>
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
