import { useEffect, useRef, useState } from "react";
import { Loader2, Maximize2, Mic, MicOff, Minimize2, MonitorOff, MonitorUp, PhoneOff, Video, VideoOff, Volume2, WifiOff } from "lucide-react";
import { useCall, type CallPeer } from "@/context/CallContext";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18nText";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "?";

/** Starts a media element, and reports when the browser blocks sound until a click. */
const usePlay = (ref: React.RefObject<HTMLMediaElement>, stream: MediaStream | null, onBlocked?: (b: boolean) => void) => {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream;
    if (!stream) return;
    const p = el.play?.();
    if (p && typeof p.then === "function") {
      p.then(() => onBlocked?.(false)).catch((err: { name?: string }) => {
        if (err?.name === "NotAllowedError") onBlocked?.(true);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream]);
};

/** Their picture only (always muted: the sound plays in <PeerAudio>). */
const StreamVideo = ({ stream, className }: { stream: MediaStream | null; className?: string }) => {
  const ref = useRef<HTMLVideoElement>(null);
  usePlay(ref, stream);
  return <video ref={ref} autoPlay playsInline muted className={className} />;
};

/**
 * Their voice, in its own <audio>: a hidden / see-through video can be paused
 * by the browser, an audio element keeps playing (voice calls, camera off,
 * small window).
 */
const PeerAudio = ({ stream, onBlocked }: { stream: MediaStream | null; onBlocked: (b: boolean) => void }) => {
  const ref = useRef<HTMLAudioElement>(null);
  usePlay(ref, stream, onBlocked);
  return <audio ref={ref} autoPlay className="hidden" />;
};

const useElapsed = (since: number | null) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!since) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [since]);
  if (!since) return "";
  const sec = Math.max(0, Math.floor((now - since) / 1000));
  const mm = String(Math.floor(sec / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  return `${mm}:${ss}`;
};

/** Initials in a soft ring (pulsing while it rings / connects). */
const Avatar = ({ name, size, pulse }: { name: string; size: "sm" | "md" | "lg"; pulse?: boolean }) => (
  <div className="relative flex items-center justify-center">
    {pulse && (
      <>
        <span className="absolute inset-0 rounded-full bg-primary/30 animate-ping" />
        <span className="absolute -inset-3 rounded-full border border-white/10" />
      </>
    )}
    <div
      className={cn(
        "relative rounded-full bg-gradient-to-br from-primary to-indigo-500 flex items-center justify-center font-semibold text-white shadow-lg ring-4 ring-white/10",
        size === "lg" ? "h-28 w-28 text-4xl" : size === "md" ? "h-20 w-20 text-2xl" : "h-14 w-14 text-lg"
      )}
    >
      {initials(name)}
    </div>
  </div>
);

/** One other person: their video, or their initials when the camera is off. */
const PeerTile = ({ peer, single, large }: { peer: CallPeer; single: boolean; large: boolean }) => {
  const connecting = peer.connection !== "connected";
  const hasVideo = peer.video && !!peer.stream?.getVideoTracks().some((t) => t.readyState === "live" && !t.muted);
  return (
    <div className="relative w-full h-full min-h-0 rounded-2xl overflow-hidden bg-zinc-900/80 ring-1 ring-white/10">
      <StreamVideo
        stream={peer.stream}
        // One person on a big screen, or a shared screen: show the whole picture (nothing cut off).
        className={cn("w-full h-full bg-black", single || peer.screen ? "object-contain" : "object-cover", !hasVideo && "opacity-0")}
      />
      {!hasVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white">
          <Avatar name={peer.name} size={single && large ? "lg" : large ? "md" : "sm"} pulse={connecting} />
          {single && large && <p className="text-lg font-semibold">{peer.name}</p>}
        </div>
      )}
      <div className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full bg-black/60 backdrop-blur px-2.5 py-1 text-xs text-white">
        {peer.audio ? <Mic className="h-3 w-3 text-emerald-400" /> : <MicOff className="h-3 w-3 text-red-400" aria-label={tr("Muted")} />}
        <span className="truncate max-w-[160px]">{peer.name}</span>
      </div>
      {peer.screen && hasVideo && (
        <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded-full bg-primary/90 px-2.5 py-1 text-[11px] font-medium text-white">
          <MonitorUp className="h-3 w-3" /> {peer.name} is presenting
        </div>
      )}
      {connecting && (
        <div className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-black/60 backdrop-blur px-2.5 py-1 text-[11px] text-white">
          <Loader2 className="h-3 w-3 animate-spin" /> {peer.connection === "failed" ? "Reconnecting…" : "Connecting…"}
        </div>
      )}
    </div>
  );
};

/** A round control with a small label under it (label hidden in the small window). */
const Control = ({
  onClick,
  label,
  tone = "dark",
  showLabel,
  children,
}: {
  onClick: () => void;
  label: string;
  tone?: "dark" | "light" | "red";
  showLabel: boolean;
  children: React.ReactNode;
}) => (
  <div className="flex flex-col items-center gap-1.5">
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        "rounded-full flex items-center justify-center transition-all active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
        showLabel ? "h-14 w-14" : "h-11 w-11",
        tone === "red" && "bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-900/40",
        tone === "light" && "bg-white text-zinc-900 hover:bg-white/90",
        tone === "dark" && "bg-white/10 hover:bg-white/20 text-white"
      )}
    >
      {children}
    </button>
    {showLabel && <span className="text-[11px] text-white/70">{label}</span>}
  </div>
);

/** The call itself: a small floating window, or large. Shown on any CRM page. */
export const CallWindow = () => {
  const { state, hangUp, toggleMute, toggleCamera, toggleScreenShare, canShareScreen, setMinimized } = useCall();
  const elapsed = useElapsed(state.answeredAt);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const active = state.phase === "outgoing" || state.phase === "connecting" || state.phase === "active";
  useEffect(() => {
    if (!active) setSoundBlocked(false);
  }, [active]);
  if (!active) return null;

  const status = state.note
    ? state.note
    : state.phase === "outgoing"
      ? "Ringing…"
      : state.phase === "connecting"
        ? "Connecting…"
        : state.reconnecting
          ? "Reconnecting…"
          : elapsed;
  const large = !state.minimized;
  const peers = state.peers;
  const single = peers.length === 1;
  const icon = large ? "h-6 w-6" : "h-5 w-5";

  // The browser refused to play sound without a click: one click starts every player.
  const enableSound = () => {
    document.querySelectorAll<HTMLMediaElement>("[data-call-media] audio").forEach((el) => el.play().catch(() => {}));
    setSoundBlocked(false);
  };

  const controls = (
    <div className={cn("flex items-start justify-center", large ? "gap-5" : "gap-2")}>
      <Control onClick={toggleMute} label={state.muted ? "Unmute" : "Mute"} tone={state.muted ? "light" : "dark"} showLabel={large}>
        {state.muted ? <MicOff className={icon} /> : <Mic className={icon} />}
      </Control>
      <Control onClick={toggleCamera} label={state.cameraOn ? "Camera off" : "Camera on"} tone={state.cameraOn ? "dark" : "light"} showLabel={large}>
        {state.cameraOn ? <Video className={icon} /> : <VideoOff className={icon} />}
      </Control>
      {canShareScreen && (
        <Control onClick={toggleScreenShare} label={state.sharing ? "Stop sharing" : "Share screen"} tone={state.sharing ? "light" : "dark"} showLabel={large}>
          {state.sharing ? <MonitorOff className={icon} /> : <MonitorUp className={icon} />}
        </Control>
      )}
      <Control onClick={() => setMinimized(large)} label={large ? "Small" : "Large"} showLabel={large}>
        {large ? <Minimize2 className={icon} /> : <Maximize2 className={icon} />}
      </Control>
      <Control onClick={hangUp} label="End" tone="red" showLabel={large}>
        <PhoneOff className={icon} />
      </Control>
    </div>
  );

  const waiting = (
    <div className="flex flex-col items-center justify-center gap-4 text-white h-full">
      <Avatar name={state.title} size={large ? "lg" : "md"} pulse />
      <div className="text-center">
        <p className={cn("font-semibold", large ? "text-2xl" : "text-base")}>{state.title}</p>
        <p className="text-sm text-white/70 mt-1">{status}</p>
      </div>
    </div>
  );

  // While sharing, the small preview shows what the others see (the screen, not mirrored).
  const localPreview = state.sharing && state.screenStream ? (
    <div className={cn("absolute rounded-xl overflow-hidden ring-2 ring-primary shadow-2xl bg-zinc-800", large ? "top-4 right-4 w-44 h-28 sm:w-64 sm:h-40" : "top-2 right-2 w-24 h-16")}>
      <StreamVideo stream={state.screenStream} className="w-full h-full object-contain bg-black" />
      <span className="absolute bottom-1 left-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-white">You are presenting</span>
    </div>
  ) : state.cameraOn && state.localStream && (
    <StreamVideo
      stream={state.localStream}
      className={cn(
        "absolute rounded-xl object-cover ring-2 ring-white/20 shadow-2xl -scale-x-100 bg-zinc-800",
        large ? "top-4 right-4 w-36 h-48 sm:w-56 sm:h-40" : "top-2 right-2 w-16 h-20"
      )}
    />
  );

  return (
    <div
      role="dialog"
      aria-label={`Call with ${state.title}`}
      data-call-media
      className={cn(
        "fixed z-[60] text-white shadow-2xl flex flex-col overflow-hidden bg-gradient-to-b from-zinc-900 via-zinc-950 to-black",
        large ? "inset-0 sm:inset-6 sm:rounded-3xl" : "bottom-4 right-4 w-[calc(100%-2rem)] sm:w-80 h-72 rounded-2xl border border-white/10"
      )}
    >
      {/* Their voice (one player each, outside the video tiles). */}
      {peers.map((p) => (
        <PeerAudio key={`a-${p.userId}`} stream={p.stream} onBlocked={setSoundBlocked} />
      ))}

      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <div className="min-w-0">
          <p className={cn("font-semibold truncate", large ? "text-base" : "text-sm")}>{state.title}</p>
          <p className="text-xs text-white/60 flex items-center gap-1.5">
            {state.reconnecting ? <WifiOff className="h-3 w-3" /> : <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
            {state.type === "video" ? "Video call" : "Voice call"}
            {status && ` · ${status}`}
          </p>
        </div>
      </div>

      <div className="relative flex-1 min-h-0 px-3 pb-2">
        {peers.length === 0 ? (
          waiting
        ) : (
          <div className={cn("grid gap-3 h-full", single ? "grid-cols-1" : large ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2")}>
            {peers.map((p) => (
              <PeerTile key={p.userId} peer={p} single={single} large={large} />
            ))}
          </div>
        )}
        {localPreview}
        {soundBlocked && (
          <button
            type="button"
            onClick={enableSound}
            className="absolute left-1/2 -translate-x-1/2 bottom-4 flex items-center gap-2 rounded-full bg-white text-zinc-900 px-4 py-2 text-sm font-medium shadow-xl animate-bounce"
          >
            <Volume2 className="h-4 w-4" /> {tr("Click to hear the call")}
          </button>
        )}
      </div>

      <div className={cn("px-4", large ? "pt-3 pb-6" : "py-2")}>{controls}</div>
    </div>
  );
};
