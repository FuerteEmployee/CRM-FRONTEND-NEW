// Staff presence from faces: today's list (Overview) and the admin card for
// recognised faces + alert settings (Camera Settings). Server: utils/presence.js.
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2, UserCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cameraService } from "@/api/services/camera.service";
import { useToast } from "@/hooks/use-toast";
import { tr } from "@/lib/i18nText";

type Person = {
  staff_id: string;
  staff_name: string;
  state: "in" | "away" | "out";
  first_in_at: string | null;
  last_seen_at: string | null;
  last_camera_name: string;
  seat_camera_name: string;
  away_since: string | null;
};
type Face = { _id: string; staff_name: string; email: string; photos: number; updated_at: string };
type Settings = { enabled: boolean; notify_in: boolean; away_min: number; out_min: number; seat_min: number; start_hour: number; end_hour: number };

const time = (d: string | null) => (d ? new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");
const STATE: Record<Person["state"], { label: string; cls: string }> = {
  in: { label: "In", cls: "bg-emerald-100 text-emerald-800 hover:bg-emerald-100" },
  away: { label: "Away from place", cls: "bg-amber-100 text-amber-800 hover:bg-amber-100" },
  out: { label: "Not in office", cls: "bg-slate-100 text-slate-700 hover:bg-slate-100" },
};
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
        <CardDescription>{tr("From faces recognised by the cameras. Seats are not fixed: a place is where the person last sat for a while.")}</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2">{tr("Staff")}</th>
              <th className="py-2">{tr("Now")}</th>
              <th className="py-2">{tr("Came in")}</th>
              <th className="py-2">{tr("Last seen")}</th>
              <th className="py-2">{tr("Place")}</th>
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.staff_id} className="border-b last:border-0" data-testid="presence-row">
                <td className="py-2 font-medium">{p.staff_name}</td>
                <td className="py-2">
                  <Badge className={STATE[p.state].cls}>{tr(STATE[p.state].label)}</Badge>
                  {p.state === "away" && p.away_since && <span className="ml-2 text-xs text-muted-foreground">{tr("since")} {time(p.away_since)}</span>}
                </td>
                <td className="py-2">{time(p.first_in_at)}</td>
                <td className="py-2">{p.last_seen_at ? `${time(p.last_seen_at)}${p.last_camera_name ? ` · ${p.last_camera_name}` : ""}` : "—"}</td>
                <td className="py-2 text-muted-foreground">{p.seat_camera_name || "—"}</td>
              </tr>
            ))}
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
          {tr("Admins are notified when a recognised staff member comes in, leaves their place, comes back, or may have left the office.")}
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
                <Label>{tr("Sits still = place (min)")}</Label>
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
          <p className="text-sm font-medium">{tr("Recognised faces")} ({list.length})</p>
          {list.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tr("No faces yet.")}</p>
          ) : (
            <ul className="divide-y rounded-md border">
              {list.map((f) => (
                <li key={f._id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm" data-testid="face-item">
                  <span>
                    <b>{f.staff_name || "—"}</b> <span className="text-xs text-muted-foreground">{f.email} · {f.photos} {tr("photo(s)")}</span>
                  </span>
                  <Button size="icon" variant="ghost" title={tr("Remove face")} aria-label={tr("Remove face")} onClick={() => remove.mutate(f._id)}>
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">
            {tr("Add a face on the office PC, from 3-10 photos of the person (the photos stay on that PC, only numbers are sent):")}
          </p>
          <code className="block rounded bg-muted px-2 py-1 text-xs">node camera-agent.js enroll staff@company.com C:\photos\name</code>
          <p className="text-xs text-muted-foreground">{tr("Staff must agree in writing before their face is used. Faces are only recognised when a camera sees them from the front.")}</p>
        </div>
      </CardContent>
    </Card>
  );
}
