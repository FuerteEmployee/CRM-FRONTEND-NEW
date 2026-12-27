import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera as CameraIcon, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cameraService } from "@/api/services/camera.service";
import { staffService } from "@/api/services/staff.service";
import { tr } from "@/lib/i18nText";

type Capture = { _id: string; staff_name: string; camera_name: string; status: "waiting" | "capturing" | "done" | "failed"; message: string; photos: number };
type StaffRow = { _id: string; firstname?: string; lastname?: string };
type CamRow = { _id: string; name: string; enabled: boolean; status: string };

const errMsg = (e: unknown) => {
  const x = e as { response?: { data?: { message?: string } }; message?: string };
  return x?.response?.data?.message || x?.message || "Something went wrong";
};

/**
 * "Add face from camera": the office agent looks at one camera for ~20 s and
 * saves the staff member's face (numbers only, no picture). One time per person.
 */
export function FaceCaptureDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [staffId, setStaffId] = useState("");
  const [cameraId, setCameraId] = useState("");
  const [capture, setCapture] = useState<Capture | null>(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);

  const { data: staff = [] } = useQuery({
    queryKey: ["staff-assignable"],
    queryFn: async (): Promise<StaffRow[]> => {
      const r = (await staffService.getAssignable()) as StaffRow[] | { data?: StaffRow[] };
      return Array.isArray(r) ? r : r?.data || [];
    },
    enabled: open,
  });
  const { data: camList } = useQuery({
    queryKey: ["cameras"],
    queryFn: (): Promise<{ data?: CamRow[] }> => cameraService.getCameras(),
    enabled: open,
  });
  const cams = (camList?.data || []).filter((c) => c.enabled);

  // Fresh form each time it opens.
  useEffect(() => {
    if (open) {
      setCapture(null);
      setError("");
    }
  }, [open]);

  // Follow the capture until it is done or failed.
  const running = !!capture && (capture.status === "waiting" || capture.status === "capturing");
  useEffect(() => {
    if (!running || !capture) return;
    const t = window.setInterval(async () => {
      try {
        const r = (await cameraService.getFaceCapture(capture._id)) as Capture;
        setCapture(r);
        if (r.status === "done") {
          qc.invalidateQueries({ queryKey: ["camera-faces"] });
          qc.invalidateQueries({ queryKey: ["camera-presence"] });
        }
      } catch (e) {
        setError(errMsg(e));
      }
    }, 2000);
    return () => window.clearInterval(t);
  }, [running, capture, qc]);

  const start = async () => {
    setError("");
    setStarting(true);
    try {
      setCapture((await cameraService.startFaceCapture({ staff_id: staffId, camera_id: cameraId })) as Capture);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setStarting(false);
    }
  };

  const name = (s: StaffRow) => [s.firstname, s.lastname].filter(Boolean).join(" ") || "—";

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CameraIcon className="h-4 w-4" /> {tr("Add face from camera")}</DialogTitle>
          <DialogDescription>
            {tr("Done once per person. The office agent looks at the camera for about 20 seconds and saves only face numbers, never a picture.")}
          </DialogDescription>
        </DialogHeader>

        {!capture ? (
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>{tr("Staff member")}</Label>
              <Select value={staffId} onValueChange={setStaffId}>
                <SelectTrigger data-testid="capture-staff" aria-label={tr("Staff member")}><SelectValue placeholder={tr("Choose staff")} /></SelectTrigger>
                <SelectContent>
                  {staff.map((s) => (
                    <SelectItem key={s._id} value={s._id}>{name(s)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>{tr("Camera")}</Label>
              <Select value={cameraId} onValueChange={setCameraId}>
                <SelectTrigger data-testid="capture-camera" aria-label={tr("Camera")}><SelectValue placeholder={tr("Choose camera")} /></SelectTrigger>
                <SelectContent>
                  {cams.map((c) => (
                    <SelectItem key={c._id} value={c._id} disabled={c.status === "offline"}>
                      {c.name}{c.status === "offline" ? ` (${tr("Offline")})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <ul className="list-disc space-y-0.5 rounded-md bg-muted/40 p-2 pl-6 text-xs text-muted-foreground">
              <li>{tr("Only this person stands 1-2 m in front of the camera.")}</li>
              <li>{tr("Look straight at the camera, no cap or mask, good light.")}</li>
              <li>{tr("Stay there until it says Saved (about 20 seconds).")}</li>
            </ul>
          </div>
        ) : (
          <div className="space-y-2 py-2 text-sm" data-testid="capture-status">
            <p className="font-medium">{capture.staff_name} · {capture.camera_name}</p>
            {capture.status === "waiting" && (
              <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> {tr("Waiting for the office agent…")}</p>
            )}
            {capture.status === "capturing" && (
              <p className="flex items-center gap-2 text-amber-700"><Loader2 className="h-4 w-4 animate-spin" /> {tr("Look straight at the camera now…")}</p>
            )}
            {capture.status === "done" && (
              <p className="flex items-center gap-2 text-emerald-700"><CheckCircle2 className="h-4 w-4" /> {tr("Saved.")} {capture.message}</p>
            )}
            {capture.status === "failed" && (
              <p className="flex items-start gap-2 text-red-600"><XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {capture.message}</p>
            )}
          </div>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}

        <DialogFooter>
          {capture && !running ? (
            <>
              <Button variant="outline" onClick={() => setCapture(null)}>{tr("Add another")}</Button>
              <Button onClick={onClose}>{tr("Close")}</Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={onClose}>{tr("Close")}</Button>
              <Button onClick={start} disabled={!staffId || !cameraId || starting || running} data-testid="capture-start">
                {(starting || running) && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} {tr("Start")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
