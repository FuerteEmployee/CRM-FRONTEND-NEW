// Staff presence from faces: today's list (Overview) and the admin card for
// recognised faces + alert settings (Camera Settings). Server: utils/presence.js.
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera as CameraIcon, Loader2, Trash2, UserCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cameraService } from "@/api/services/camera.service";
import { useToast } from "@/hooks/use-toast";
import { tr } from "@/lib/i18nText";
import { FaceCaptureDialog } from "./FaceCapture";

type Person = {
  staff_id: string;
  staff_name: string;
  state: "in" | "elsewhere" | "away" | "out";
  checking?: boolean; // false: a camera that decides their state is live, offline or not analysing
  has_seat?: boolean;
  seat_confirmed?: boolean; // false: the person on the seat was not recognised by face
  first_in_at: string | null;
  in_camera_name?: string;
  in_score?: number | null;
  last_seen_at: string | null;
  last_camera_name: string;
  seat_camera_name: string;
  away_since: string | null;
  seen_elsewhere_at?: string | null;
  elsewhere_camera_name?: string;
};
type Face = { _id: string; staff_name: string; email: string; photos: number; updated_at: string; needs_reenrol?: boolean };
type Settings = { enabled: boolean; notify_in: boolean; away_min: number; out_min: number; seat_min: number; start_hour: number; end_hour: number; always_live?: boolean };

const time = (d: string | null) => (d ? new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");
const CLS = {
  green: "bg-emerald-100 text-emerald-800 hover:bg-emerald-100",
  blue: "bg-sky-100 text-sky-800 hover:bg-sky-100",
  amber: "bg-amber-100 text-amber-800 hover:bg-amber-100",
  grey: "bg-slate-100 text-slate-700 hover:bg-slate-100",
  muted: "bg-zinc-100 text-zinc-600 hover:bg-zinc-100 border border-dashed border-zinc-300",
};
/** The badge for a person's state. "Camera not checking" wins: then the state is not known. */
function presenceLabel(p: Person): { label: string; cls: string } {
  if (p.state !== "out" && p.checking === false) return { label: "Camera not checking", cls: CLS.muted };
  if (p.state === "in") return { label: "At seat", cls: CLS.green };
  if (p.state === "elsewhere") return { label: p.has_seat ? "In office (not at seat)" : "In office", cls: CLS.blue };
  if (p.state === "away") return { label: "Away", cls: CLS.amber };
  return { label: "Not seen", cls: CLS.grey };
}
const errMsg = (e: any) => e?.response?.data?.message || e?.message || "Something went wrong";

/** Overview: who is in, away from their place, or not in the office today. */
export function PresenceToday() {
  const { data } = useQuery({ queryKey: ["camera-presence"], queryFn: (): Promise<any> => cameraService.getPresence(), refetchInterval: 30000 });
  const people: Person[] = data?.people || [];
  if (!people.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><UserCheck className="h-4 w-4" /> {tr("Staff presence today")}</CardTitle>
        <CardDescription>{tr("A face names the person once, then the cameras follow their body. Seats are not fixed: a seat is where the person first sat still today.")}</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2">{tr("Staff")}</th>
              <th className="py-2">{tr("Now")}</th>
              <th className="py-2">{tr("Came in")}</th>
              <th className="py-2">{tr("Last seen")}</th>
              <th className="py-2">{tr("Seat")}</th>
            </tr>
          </thead>
          <tbody>
            {people.map((p) => {
              const badge = presenceLabel(p);
              const known = p.checking !== false;
              return (
              <tr key={p.staff_id} className="border-b last:border-0" data-testid="presence-row">
                <td className="py-2 font-medium">{p.staff_name}</td>
                <td className="py-2">
                  <Badge className={badge.cls}>{tr(badge.label)}</Badge>
                  {known && p.state === "in" && p.seat_confirmed === false && (
                    <span className="ml-2 text-xs text-muted-foreground" title={tr("Someone is on the seat, but their face was not seen")}>{tr("not confirmed")}</span>
                  )}
                  {known && p.state === "elsewhere" && p.elsewhere_camera_name && <span className="ml-2 text-xs text-muted-foreground">{p.elsewhere_camera_name}</span>}
                  {known && (p.state === "away" || p.state === "elsewhere") && p.away_since && (
                    <span className="ml-2 text-xs text-muted-foreground">{tr("seat empty since")} {time(p.away_since)}</span>
                  )}
                </td>
                <td className="py-2" title={p.in_camera_name ? `${p.in_camera_name}${p.in_score != null ? ` · ${tr("face match")} ${p.in_score.toFixed(2)}` : ""}` : undefined}>
                  {time(p.first_in_at)}
                  {p.first_in_at && p.in_camera_name && <span className="ml-1 text-xs text-muted-foreground">· {p.in_camera_name}</span>}
                </td>
                <td className="py-2">{p.last_seen_at ? `${time(p.last_seen_at)}${p.last_camera_name ? ` · ${p.last_camera_name}` : ""}` : "—"}</td>
                <td className="py-2 text-muted-foreground">{p.seat_camera_name || "—"}</td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

/** Camera Settings (admins): recognised faces and when admins are notified. */
export function FacesAndAlerts() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const faces = useQuery({ queryKey: ["camera-faces"], queryFn: (): Promise<any> => cameraService.getFaces() });
  const settings = useQuery({ queryKey: ["camera-alert-settings"], queryFn: (): Promise<any> => cameraService.getAlertSettings() });
  const [form, setForm] = useState<Settings | null>(null);
  const [capturing, setCapturing] = useState(false);
  useEffect(() => {
    if (settings.data) setForm(settings.data as Settings);
  }, [settings.data]);

  const save = useMutation({
    mutationFn: (data: Settings) => cameraService.saveAlertSettings(data),
    onSuccess: (d: any) => {
      qc.setQueryData(["camera-alert-settings"], d);
      toast({ title: tr("Saved") });
    },
    onError: (e) => toast({ title: errMsg(e), variant: "destructive" }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => cameraService.deleteFace(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["camera-faces"] });
      qc.invalidateQueries({ queryKey: ["camera-presence"] });
    },
    onError: (e) => toast({ title: errMsg(e), variant: "destructive" }),
  });

  const list: Face[] = faces.data?.faces || [];
  const num = (k: keyof Settings) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => (f ? { ...f, [k]: Number(e.target.value) } : f));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><UserCheck className="h-4 w-4" /> {tr("Staff faces & alerts")}</CardTitle>
        <CardDescription>
          {tr("Admins are notified when a recognised staff member comes in, leaves their seat, comes back, or may have left the office. A name is used only after the face is recognised twice. No alert while a camera is offline or not checking.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {form ? (
          <div className="space-y-3 rounded-md border p-3" data-testid="alert-settings">
            <div className="flex items-center gap-3">
              <Switch checked={form.enabled} onCheckedChange={(v) => setForm({ ...form, enabled: v })} aria-label={tr("Alerts on")} data-testid="alerts-enabled" />
              <span className="text-sm font-medium">{tr("Alerts on")}</span>
              <Switch checked={form.notify_in} onCheckedChange={(v) => setForm({ ...form, notify_in: v })} aria-label={tr("Tell when someone comes in")} className="ml-6" />
              <span className="text-sm">{tr("Tell when someone comes in")}</span>
            </div>
            <div className="flex items-start gap-3 rounded-md bg-muted/40 p-2">
              <Switch
                checked={!!form.always_live}
                onCheckedChange={(v) => setForm({ ...form, always_live: v })}
                aria-label={tr("Keep live video on")}
                data-testid="always-live"
                className="mt-0.5"
              />
              <div>
                <p className="text-sm font-medium">{tr("Keep live video on")}</p>
                <p className="text-xs text-muted-foreground">
                  {tr("Every camera streams live all day while the office agent runs, and the Overview shows live video with name boxes. Uses about 0.5 Mbps of the office internet upload per camera. The AI keeps checking during live video.")}
                </p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-5">
              <div className="space-y-1">
                <Label>{tr("Place empty (min)")}</Label>
                <Input type="number" min={1} max={240} value={form.away_min} onChange={num("away_min")} data-testid="away-min" />
              </div>
              <div className="space-y-1">
                <Label>{tr("Not seen = left (min)")}</Label>
                <Input type="number" min={5} max={600} value={form.out_min} onChange={num("out_min")} />
              </div>
              <div className="space-y-1">
                <Label>{tr("Sits still = seat (min)")}</Label>
                <Input type="number" min={1} max={60} value={form.seat_min} onChange={num("seat_min")} />
              </div>
              <div className="space-y-1">
                <Label>{tr("Office from (hour)")}</Label>
                <Input type="number" min={0} max={23} value={form.start_hour} onChange={num("start_hour")} />
              </div>
              <div className="space-y-1">
                <Label>{tr("Office to (hour)")}</Label>
                <Input type="number" min={1} max={24} value={form.end_hour} onChange={num("end_hour")} />
              </div>
            </div>
            <Button size="sm" onClick={() => save.mutate(form)} disabled={save.isPending} data-testid="save-alerts">
              {save.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} {tr("Save")}
            </Button>
          </div>
        ) : (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        )}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">{tr("Recognised faces")} ({list.length})</p>
            <Button size="sm" variant="outline" onClick={() => setCapturing(true)} data-testid="add-face-camera">
              <CameraIcon className="mr-1 h-4 w-4" /> {tr("Add face from camera")}
            </Button>
          </div>
          <FaceCaptureDialog open={capturing} onClose={() => setCapturing(false)} />
          {list.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tr("No faces yet.")}</p>
          ) : (
            <ul className="divide-y rounded-md border">
              {list.map((f) => (
                <li key={f._id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm" data-testid="face-item">
                  <span>
                    <b>{f.staff_name || "—"}</b> <span className="text-xs text-muted-foreground">{f.email} · {f.photos} {tr("photo(s)")}</span>
                    {f.needs_reenrol && (
                      <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800" data-testid="face-reenrol">
                        {tr("Saved another way: remove and enrol again from the office camera")}
                      </span>
                    )}
                  </span>
                  <Button size="icon" variant="ghost" title={tr("Remove face")} aria-label={tr("Remove face")} onClick={() => remove.mutate(f._id)}>
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
