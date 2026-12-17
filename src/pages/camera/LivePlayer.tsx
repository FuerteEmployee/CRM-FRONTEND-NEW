import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { Loader2, VideoOff } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cameraService } from "@/api/services/camera.service";
import { tr } from "@/lib/i18nText";

const errMsg = (e: any) => e?.response?.data?.message || e?.message || "Something went wrong";
// The agent polls every 3 s and ffmpeg needs a few seconds to connect.
const WAIT_FOR_VIDEO_MS = 45000;

/** Adds ?token= to every HLS request (playlist, parts, segments). */
export const withToken = (url: string, token: string) => {
  const u = new URL(url, window.location.href);
  u.searchParams.set("token", token);
  return u.toString();
};

type Phase = "starting" | "waiting" | "playing" | "error";

/**
 * Live video of one camera. While open it pings /live every keepalive_sec so
 * the office agent keeps streaming; closing it tells the server to stop.
 */
export function LivePlayer({ cam, onClose }: { cam: { _id: string; name: string } | null; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const tokenRef = useRef("");
  const [phase, setPhase] = useState<Phase>("starting");
  const [error, setError] = useState("");
  const camId = cam?._id;

  useEffect(() => {
    if (!camId) return;
    let alive = true;
    let hls: Hls | null = null;
    let ping: number | undefined;
    let retry: number | undefined;
    const startedAt = Date.now();
    setPhase("starting");
    setError("");

    const fail = (msg: string) => {
      if (!alive) return;
      setPhase("error");
      setError(msg);
    };

    const attach = (src: string) => {
      const video = videoRef.current;
      if (!alive || !video) return;
      if (!Hls.isSupported()) {
        // Safari plays HLS natively; it cannot add the token to each request,
        // so the playlist URL carries it.
        video.src = withToken(src, tokenRef.current);
        video.play().catch(() => {});
        return;
      }
      hls?.destroy();
      hls = new Hls({
        lowLatencyMode: true,
        liveSyncDurationCount: 2,
        xhrSetup: (xhr, url) => xhr.open("GET", withToken(url, tokenRef.current), true),
      });
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (!alive) return;
        setPhase("playing");
        video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (!alive || !data.fatal) return;
        hls?.destroy();
        hls = null;
        // 404 until the agent has started pushing: try again for a while.
        if (Date.now() - startedAt < WAIT_FOR_VIDEO_MS) {
          setPhase("waiting");
          retry = window.setTimeout(() => attach(src), 2000);
        } else {
          fail(tr("No video from the camera. Check that the office agent is running and the camera is online."));
        }
      });
      hls.loadSource(src);
      hls.attachMedia(video);
    };

    const keepAlive = async (first: boolean) => {
      try {
        const r: any = await cameraService.startLive(camId);
        if (!alive) return;
        tokenRef.current = r.token;
        if (first) {
          if (!r.agent_online) {
            fail(tr("Office agent is not running. Start it on the office PC to watch live video."));
            return;
          }
          setPhase("waiting");
          attach(r.hls_url);
          ping = window.setInterval(() => keepAlive(false), (r.keepalive_sec || 30) * 1000);
        }
      } catch (e: any) {
        if (first) {
          fail(e?.response?.data?.code === "LIVE_NOT_CONFIGURED" ? tr("Live video is not set up on the server yet.") : errMsg(e));
        }
      }
    };
    keepAlive(true);

    return () => {
      alive = false;
      window.clearInterval(ping);
      window.clearTimeout(retry);
      hls?.destroy();
      if (videoRef.current) videoRef.current.removeAttribute("src");
      cameraService.stopLive(camId).catch(() => {});
    };
  }, [camId]);

  return (
    <Dialog open={!!cam} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {phase === "playing" && <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" aria-hidden />}
            {cam?.name} — {tr("Live")}
          </DialogTitle>
          <DialogDescription>{tr("Live video stops when you close this window.")}</DialogDescription>
        </DialogHeader>
        <div className="relative aspect-video w-full overflow-hidden rounded-md bg-black">
          <video ref={videoRef} className="h-full w-full" muted playsInline controls={phase === "playing"} data-testid="live-video" />
          {phase !== "playing" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm text-slate-300">
              {phase === "error" ? (
                <>
                  <VideoOff className="h-8 w-8" />
                  <span data-testid="live-error">{error}</span>
                </>
              ) : (
                <>
                  <Loader2 className="h-8 w-8 animate-spin" />
                  {phase === "starting" ? tr("Starting live video…") : tr("Connecting to the camera…")}
                </>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
