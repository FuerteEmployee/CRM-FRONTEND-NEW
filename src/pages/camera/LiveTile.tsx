import { useEffect, useRef, useState, type ReactNode } from "react";
import Hls from "hls.js";
import { Loader2 } from "lucide-react";
import { cameraService } from "@/api/services/camera.service";
import { tr } from "@/lib/i18nText";
import { withToken } from "./LivePlayer";
import { PeopleBoxes } from "./PeopleBoxes";
import { fitRect, liveBoxesFresh, useBoxSize, type PersonBox } from "./usePeople";

/**
 * Always-on live video of one camera for the Overview grid ("Keep live video on").
 * Muted, no controls; click opens the full live window. Shows `fallback`
 * (the latest picture) until the video plays or when it fails.
 */
export function LiveTile({
  cam,
  people,
  peopleAt,
  fallback,
  onOpen,
  showScore = false,
}: {
  cam: { _id: string; name: string };
  people: PersonBox[];
  peopleAt: string | null;
  fallback: ReactNode;
  onOpen: () => void;
  showScore?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const tokenRef = useRef("");
  const [playing, setPlaying] = useState(false);
  const [ratio, setRatio] = useState(16 / 9);
  const size = useBoxSize(boxRef);

  useEffect(() => {
    let alive = true;
    let hls: Hls | null = null;
    let ping: number | undefined;
    let retry: number | undefined;
    const videoEl = videoRef.current;
    setPlaying(false);

    const attach = (src: string) => {
      const video = videoRef.current;
      if (!alive || !video) return;
      if (!Hls.isSupported()) {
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
        video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (!alive || !data.fatal) return;
        hls?.destroy();
        hls = null;
        setPlaying(false);
        // The stream may not be up yet (agent starting): keep trying quietly.
        retry = window.setTimeout(() => attach(src), 5000);
      });
      hls.loadSource(src);
      hls.attachMedia(video);
    };

    // Also refreshes the view token (it expires after a few minutes).
    const keepAlive = async (first: boolean) => {
      try {
        const r = (await cameraService.startLive(cam._id)) as { token: string; hls_url: string; keepalive_sec?: number };
        if (!alive) return;
        tokenRef.current = r.token;
        if (first) {
          attach(r.hls_url);
          ping = window.setInterval(() => keepAlive(false), (r.keepalive_sec || 30) * 1000);
        }
      } catch {
        if (first && alive) retry = window.setTimeout(() => keepAlive(true), 15000);
      }
    };
    keepAlive(true);

    return () => {
      alive = false;
      window.clearInterval(ping);
      window.clearTimeout(retry);
      hls?.destroy();
      videoEl?.removeAttribute("src");
      // No stopLive: with "Keep live video on" the server keeps the stream anyway.
    };
  }, [cam._id]);

  const rect = fitRect(size.w, size.h, ratio);
  const showBoxes = playing && liveBoxesFresh(peopleAt);

  return (
    <div
      ref={boxRef}
      className="relative aspect-video w-full cursor-pointer overflow-hidden rounded-md bg-slate-900"
      onClick={onOpen}
      title={tr("Open live video")}
      data-testid="live-tile"
    >
      <video
        ref={videoRef}
        className={`h-full w-full object-contain ${playing ? "" : "invisible"}`}
        muted
        playsInline
        onPlaying={() => setPlaying(true)}
        onLoadedMetadata={(e) => {
          const { videoWidth: w, videoHeight: h } = e.currentTarget;
          if (w && h) setRatio(w / h);
        }}
        data-testid="live-tile-video"
      />
      {showBoxes && (
        <div className="pointer-events-none absolute" style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}>
          <PeopleBoxes people={people} showScore={showScore} />
        </div>
      )}
      {playing ? (
        <span className="absolute left-1 top-1 flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" aria-hidden /> {tr("LIVE")}
        </span>
      ) : (
        <div className="absolute inset-0">
          {fallback}
          <span className="absolute bottom-1 left-1 flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
            <Loader2 className="h-3 w-3 animate-spin" /> {tr("Connecting live…")}
          </span>
        </div>
      )}
    </div>
  );
}
