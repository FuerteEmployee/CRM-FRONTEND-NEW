import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { Loader2, Maximize, Minimize, RotateCcw, Volume2, VolumeX, VideoOff, ZoomIn, ZoomOut } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cameraService } from "@/api/services/camera.service";
import { tr } from "@/lib/i18nText";
import { PeopleBoxes } from "./PeopleBoxes";
import { fitRect, liveBoxesFresh, type CameraPeople } from "./usePeople";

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

/** Zoom state of the picture: scale 1..MAX_ZOOM, x/y = shift in px (always <= 0). */
export type View = { s: number; x: number; y: number };
export const MAX_ZOOM = 6;
export const NO_ZOOM: View = { s: 1, x: 0, y: 0 };

/** Keeps the zoomed picture covering the whole box (no black edges). */
export function clampView(v: View, w: number, h: number): View {
  const s = Math.min(MAX_ZOOM, Math.max(1, v.s));
  if (s === 1) return NO_ZOOM;
  return { s, x: Math.min(0, Math.max(w - w * s, v.x)), y: Math.min(0, Math.max(h - h * s, v.y)) };
}

/** Zooms by factor, keeping the point (cx, cy) of the box where it is. */
export function zoomAt(v: View, factor: number, cx: number, cy: number, w: number, h: number): View {
  const s = Math.min(MAX_ZOOM, Math.max(1, v.s * factor));
  const k = s / v.s;
  return clampView({ s, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }, w, h);
}

/**
 * Live video of one camera. While open it pings /live every keepalive_sec so
 * the office agent keeps streaming; closing it tells the server to stop.
 */
export function LivePlayer({
  cam,
  onClose,
  people,
  showScore = false,
}: {
  cam: { _id: string; name: string } | null;
  onClose: () => void;
  people?: CameraPeople;
  showScore?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const tokenRef = useRef("");
  const [phase, setPhase] = useState<Phase>("starting");
  const [error, setError] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>(NO_ZOOM);
  const viewRef = useRef<View>(NO_ZOOM);
  viewRef.current = view;
  const [muted, setMuted] = useState(true);
  const [volume, setVolume] = useState(1);
  const [hasAudio, setHasAudio] = useState<boolean | null>(null);
  const [full, setFull] = useState(false);
  const [ratio, setRatio] = useState(16 / 9);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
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
    setView(NO_ZOOM);
    setMuted(true);
    setHasAudio(null);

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
      hls.on(Hls.Events.MANIFEST_PARSED, (_e: unknown, data: any) => {
        if (!alive) return;
        // Cameras without a microphone send no sound track.
        if (typeof data?.audio === "boolean") setHasAudio(data.audio);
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
          if (!r.agent_online && !r.via_gateway) {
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

  // Mouse wheel zoom (non-passive, so the dialog does not scroll).
  useEffect(() => {
    const box = boxRef.current;
    if (!box || phase !== "playing") return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = box.getBoundingClientRect();
      setView((v) => zoomAt(v, e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top, r.width, r.height));
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, [phase]);

  useEffect(() => {
    const onFs = () => {
      setFull(document.fullscreenElement === boxRef.current && !!boxRef.current);
      setView(NO_ZOOM); // the box size changed
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const size = () => {
    const r = boxRef.current?.getBoundingClientRect();
    return { w: r?.width || 1, h: r?.height || 1, left: r?.left || 0, top: r?.top || 0 };
  };
  const zoomCenter = (factor: number) => {
    const { w, h } = size();
    setView((v) => zoomAt(v, factor, w / 2, h / 2, w, h));
  };

  // Drag to move a zoomed picture; two fingers to pinch-zoom.
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-live-controls]")) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const map = pointers.current;
    const prev = map.get(e.pointerId);
    if (!prev) return;
    const { w, h, left, top } = size();
    if (map.size >= 2) {
      const other = [...map.entries()].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (before > 0) {
        const cx = (e.clientX + other.x) / 2 - left;
        const cy = (e.clientY + other.y) / 2 - top;
        setView((v) => zoomAt(v, after / before, cx, cy, w, h));
      }
    } else if (viewRef.current.s > 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      setView((v) => clampView({ ...v, x: v.x + dx, y: v.y + dy }, w, h));
    }
    map.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };
  const onDoubleClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("[data-live-controls]")) return;
    const { w, h, left, top } = size();
    setView((v) => (v.s > 1 ? NO_ZOOM : zoomAt(v, 2.5, e.clientX - left, e.clientY - top, w, h)));
  };

  const toggleSound = () => {
    const video = videoRef.current;
    if (!video) return;
    const next = !muted;
    video.muted = next;
    video.volume = volume;
    if (!next) video.play().catch(() => {});
    setMuted(next);
  };
  const changeVolume = (val: number) => {
    setVolume(val);
    const video = videoRef.current;
    if (!video) return;
    video.volume = val;
    if (val > 0 && muted) {
      video.muted = false;
      setMuted(false);
    }
  };
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else boxRef.current?.requestFullscreen?.().catch(() => {});
  };

  // AI boxes with names, drawn over the picture part of the video (it is letter-boxed).
  const boxSize = boxRef.current?.getBoundingClientRect();
  const rect = fitRect(boxSize?.width || 0, boxSize?.height || 0, ratio);
  const showPeople = phase === "playing" && !!people?.people.length && liveBoxesFresh(people.at);

  const btn = "flex h-8 w-8 items-center justify-center rounded-md text-white hover:bg-white/20 disabled:opacity-40";
  const noSound = hasAudio === false;

  return (
    <Dialog open={!!cam} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {phase === "playing" && <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" aria-hidden />}
            {cam?.name} — {tr("Live")}
          </DialogTitle>
          <DialogDescription>{tr("Live video stops when you close this window.")} {tr("Scroll or pinch to zoom, drag to move.")}</DialogDescription>
        </DialogHeader>
        <div
          ref={boxRef}
          className={`relative w-full touch-none select-none overflow-hidden bg-black ${full ? "h-full" : "aspect-video rounded-md"} ${view.s > 1 ? "cursor-grab active:cursor-grabbing" : ""}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={onDoubleClick}
          data-testid="live-box"
        >
          <video
            ref={videoRef}
            className="h-full w-full origin-top-left"
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
            muted
            playsInline
            onLoadedMetadata={(e) => {
              const { videoWidth: w, videoHeight: h } = e.currentTarget;
              if (w && h) setRatio(w / h);
            }}
            data-testid="live-video"
          />
          {showPeople && (
            <div
              className="pointer-events-none absolute inset-0 origin-top-left"
              style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
              data-testid="live-people"
            >
              <div className="absolute" style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}>
                <PeopleBoxes people={people!.people} showScore={showScore} />
              </div>
            </div>
          )}
          {phase === "playing" && (
            <div data-live-controls className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/70 to-transparent px-2 pb-2 pt-6">
              <button
                type="button"
                className={btn}
                onClick={toggleSound}
                disabled={noSound}
                title={noSound ? tr("This camera sends no sound") : muted ? tr("Turn sound on") : tr("Mute")}
                aria-label={muted ? tr("Turn sound on") : tr("Mute")}
                data-testid="live-sound"
              >
                {muted || noSound ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              {!noSound && (
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => changeVolume(Number(e.target.value))}
                  className="w-20 accent-white"
                  aria-label={tr("Volume")}
                  data-testid="live-volume"
                />
              )}
              {noSound && <span className="text-xs text-slate-300">{tr("No sound")}</span>}
              <div className="ml-auto flex items-center gap-1">
                <button type="button" className={btn} onClick={() => zoomCenter(1 / 1.5)} disabled={view.s <= 1} title={tr("Zoom out")} aria-label={tr("Zoom out")} data-testid="live-zoom-out">
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="w-10 text-center text-xs tabular-nums text-white" data-testid="live-zoom-level">{Math.round(view.s * 100)}%</span>
                <button type="button" className={btn} onClick={() => zoomCenter(1.5)} disabled={view.s >= MAX_ZOOM} title={tr("Zoom in")} aria-label={tr("Zoom in")} data-testid="live-zoom-in">
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button type="button" className={btn} onClick={() => setView(NO_ZOOM)} disabled={view.s <= 1} title={tr("Reset zoom")} aria-label={tr("Reset zoom")} data-testid="live-zoom-reset">
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button type="button" className={btn} onClick={toggleFull} title={full ? tr("Exit full screen") : tr("Full screen")} aria-label={tr("Full screen")}>
                  {full ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}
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
