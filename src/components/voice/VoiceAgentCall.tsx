import { useCallback, useEffect, useRef, useState } from "react";
import { PipecatClient } from "@pipecat-ai/client-js";
import { SmallWebRTCTransport } from "@pipecat-ai/small-webrtc-transport";
import { Headset, Mic, MicOff, PhoneOff, PhoneCall } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * "Call the CRM assistant" – a phone-call style screen that talks to our own
 * self-hosted voice agent (D:\CRM ALL\voice-agent, AGENT_MODE=crm_help) over
 * WebRTC. Hidden unless VITE_VOICE_AGENT_URL is set, so pushing this changes
 * nothing for companies that have no agent running.
 */
export const VOICE_AGENT_URL: string = String(import.meta.env.VITE_VOICE_AGENT_URL || "").replace(/\/+$/, "");

type CallStatus = "idle" | "connecting" | "connected" | "ended" | "error";
type Line = { role: "user" | "agent"; text: string };

export function formatCallTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Adds one piece of bot text: word/token pieces grow the current bubble, sentences start or extend it. */
export function addAgentText(lines: Line[], text: string, outputType: string | undefined, open: boolean): Line[] {
  const t = (text || "").trim();
  if (!t) return lines;
  const last = lines[lines.length - 1];
  if (open && last?.role === "agent") {
    if (last.text.endsWith(t)) return lines; // same sentence sent twice (word + sentence channels)
    const joiner = outputType === "token" ? "" : " ";
    return [...lines.slice(0, -1), { role: "agent", text: `${last.text}${joiner}${t}`.trim() }];
  }
  return [...lines, { role: "agent", text: t }];
}

const STATUS_TEXT: Record<CallStatus, string> = {
  idle: "Ready",
  connecting: "Connecting…",
  connected: "Connected",
  ended: "Call ended",
  error: "Could not connect",
};

export function VoiceAgentCallDialog({ open, onOpenChange, url = VOICE_AGENT_URL }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  url?: string;
}) {
  const [status, setStatus] = useState<CallStatus>("idle");
  const [error, setError] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [interim, setInterim] = useState("");
  const [muted, setMuted] = useState(false);
  const [botTalking, setBotTalking] = useState(false);
  const [userTalking, setUserTalking] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const clientRef = useRef<PipecatClient | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bubbleOpen = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const hangUp = useCallback(async () => {
    const c = clientRef.current;
    clientRef.current = null;
    if (c) {
      try {
        await c.disconnect();
      } catch {
        /* already gone */
      }
    }
    setBotTalking(false);
    setUserTalking(false);
    setStatus((s) => (s === "error" ? s : "ended"));
  }, []);

  const startCall = useCallback(async () => {
    if (!url) return;
    setLines([]);
    setInterim("");
    setError("");
    setSeconds(0);
    setMuted(false);
    setStatus("connecting");
    bubbleOpen.current = false;

    const client = new PipecatClient({
      transport: new SmallWebRTCTransport(),
      enableMic: true,
      enableCam: false,
      callbacks: {
        onTrackStarted: (track, participant) => {
          if (participant?.local || track.kind !== "audio" || !audioRef.current) return;
          audioRef.current.srcObject = new MediaStream([track]);
          void audioRef.current.play().catch(() => undefined);
        },
        onUserTranscript: (data) => {
          if (!data.final) {
            setInterim(data.text);
            return;
          }
          setInterim("");
          bubbleOpen.current = false;
          const t = (data.text || "").trim();
          if (t) setLines((l) => [...l, { role: "user", text: t }]);
        },
        onBotOutput: (data) => {
          const open = bubbleOpen.current;
          bubbleOpen.current = true;
          setLines((l) => addAgentText(l, data.text, data.output_type, open));
        },
        onBotStartedSpeaking: () => setBotTalking(true),
        onBotStoppedSpeaking: () => {
          setBotTalking(false);
          bubbleOpen.current = false;
        },
        onUserStartedSpeaking: () => setUserTalking(true),
        onUserStoppedSpeaking: () => setUserTalking(false),
        onDisconnected: () => {
          clientRef.current = null;
          setStatus((s) => (s === "connecting" || s === "error" ? s : "ended"));
        },
      },
    });
    clientRef.current = client;
    try {
      await client.connect({ webrtcUrl: `${url}/api/offer` });
      if (clientRef.current === client) setStatus("connected");
    } catch (e) {
      clientRef.current = null;
      setStatus("error");
      setError(
        e instanceof Error && /permission|denied|NotAllowed/i.test(`${e.name} ${e.message}`)
          ? "Microphone permission was blocked. Allow the mic in the browser and try again."
          : "The voice assistant is not reachable. Make sure it is running and try again.",
      );
      try {
        await client.disconnect();
      } catch {
        /* nothing to close */
      }
    }
  }, [url]);

  // Start when the dialog opens, hang up when it closes or the page unmounts.
  useEffect(() => {
    if (open) void startCall();
    else void hangUp();
  }, [open, startCall, hangUp]);
  useEffect(() => () => void clientRef.current?.disconnect().catch(() => undefined), []);

  useEffect(() => {
    if (status !== "connected") return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [status]);

  useEffect(() => {
    scrollRef.current?.scrollTo?.({ top: scrollRef.current.scrollHeight });
  }, [lines, interim]);

  const toggleMute = () => {
    const next = !muted;
    clientRef.current?.enableMic(!next);
    setMuted(next);
  };

  const live = status === "connected";
  const orbMode: OrbMode = status === "connecting"
    ? "connecting"
    : botTalking
      ? "speaking"
      : userTalking
        ? "listening"
        : live
          ? "live"
          : "idle";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-md overflow-hidden rounded-3xl border border-white/10 bg-[linear-gradient(160deg,#141b3a_0%,#0d1230_55%,#080b1f_100%)] p-0 text-white shadow-[0_30px_80px_-20px_rgba(37,99,235,0.45)] [&>button]:text-white/60 [&>button:hover]:text-white"
        data-testid="voice-call-dialog"
      >
        <div className="relative px-6 pt-6 pb-4 text-center">
          {/* soft glow behind the header, like the card in the design reference */}
          <div className="pointer-events-none absolute -left-10 top-16 h-28 w-28 rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.35),transparent_70%)] blur-2xl" />
          <div className="pointer-events-none absolute -right-8 top-4 h-24 w-24 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.25),transparent_70%)] blur-2xl" />

          <DialogTitle className="relative text-base font-semibold text-white">CRM Assistant</DialogTitle>
          <DialogDescription className="relative text-xs text-white/60">
            Ask how to do anything in the CRM – in Gujarati, Hindi or English.
          </DialogDescription>

          <div className="relative my-7 flex justify-center">
            <VoiceOrb mode={orbMode} />
          </div>

          <div className="relative text-sm font-medium text-white" data-testid="voice-status">
            {botTalking ? "Assistant is speaking…" : userTalking ? "Listening…" : STATUS_TEXT[status]}
          </div>
          {live && (
            <div className="relative text-xs text-white/55 tabular-nums" data-testid="voice-timer">
              {formatCallTime(seconds)}
            </div>
          )}
          {error && (
            <p className="relative mt-2 text-xs text-red-300" data-testid="voice-error">
              {error}
            </p>
          )}
        </div>

        <div
          ref={scrollRef}
          className="mx-4 max-h-56 min-h-24 space-y-2 overflow-y-auto rounded-2xl border border-white/5 bg-white/[0.03] px-3 py-3"
          data-testid="voice-transcript"
        >
          {lines.length === 0 && !interim && (
            <p className="text-center text-xs text-white/45">
              {live ? "Say something like “How do I create an invoice?”" : ""}
            </p>
          )}
          {lines.map((l, i) => (
            <div key={i} className={`flex ${l.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-sm ${
                  l.role === "user"
                    ? "bg-gradient-to-br from-blue-600 to-indigo-600 text-white"
                    : "bg-white/10 text-white/90"
                }`}
              >
                {l.text}
              </div>
            </div>
          ))}
          {interim && (
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl bg-blue-500/30 px-3 py-1.5 text-sm italic text-white/80">{interim}</div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-5 px-6 py-5">
          {live ? (
            <>
              <Button
                variant="ghost"
                size="icon"
                className={`h-12 w-12 rounded-full border border-white/15 ${
                  muted ? "bg-white text-slate-900 hover:bg-white/90" : "bg-white/10 text-white hover:bg-white/20 hover:text-white"
                }`}
                onClick={toggleMute}
                title={muted ? "Unmute" : "Mute"}
              >
                {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </Button>
              <Button
                variant="destructive"
                size="icon"
                className="h-12 w-12 rounded-full shadow-[0_8px_24px_-6px_rgba(239,68,68,0.7)]"
                onClick={() => void hangUp()}
                title="End call"
              >
                <PhoneOff className="h-5 w-5" />
              </Button>
            </>
          ) : status === "connecting" ? (
            <Button variant="destructive" className="rounded-full px-6" onClick={() => onOpenChange(false)}>
              <PhoneOff className="mr-2 h-4 w-4" /> Cancel
            </Button>
          ) : (
            <Button
              className="rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 px-6 text-white shadow-[0_8px_24px_-6px_rgba(37,99,235,0.8)] hover:from-blue-500 hover:to-indigo-500"
              onClick={() => void startCall()}
            >
              <PhoneCall className="mr-2 h-4 w-4" /> {status === "idle" ? "Call" : "Call again"}
            </Button>
          )}
        </div>
        <audio ref={audioRef} autoPlay className="hidden" />
      </DialogContent>
    </Dialog>
  );
}

type OrbMode = "idle" | "connecting" | "live" | "listening" | "speaking";

/** Per state: spin speed (s), size scale, glow strength and an optional listening tint. */
const ORB_LOOK: Record<OrbMode, { spin: number; scale: number; glow: number; dim: boolean }> = {
  idle: { spin: 14, scale: 1, glow: 0.35, dim: true },
  connecting: { spin: 5, scale: 0.96, glow: 0.45, dim: false },
  live: { spin: 10, scale: 1, glow: 0.55, dim: false },
  listening: { spin: 6, scale: 1.05, glow: 0.7, dim: false },
  speaking: { spin: 3.5, scale: 1.1, glow: 0.9, dim: false },
};

const ORB_CSS = `
@keyframes voice-orb-spin { to { transform: rotate(360deg); } }
@keyframes voice-orb-spin-rev { to { transform: rotate(-360deg); } }
@keyframes voice-orb-breathe { 0%,100% { transform: scale(1); opacity: .85; } 50% { transform: scale(1.12); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { [data-voice-orb] * { animation: none !important; } }
`;

/** Glowing, swirling sphere (Siri-style) in the CRM blue / indigo / cyan palette. */
export function VoiceOrb({ mode }: { mode: OrbMode }) {
  const look = ORB_LOOK[mode];
  const spin = `${look.spin}s`;
  const listening = mode === "listening";
  return (
    <div
      data-testid="voice-orb"
      data-voice-orb
      data-mode={mode}
      className="relative h-36 w-36 transition-transform duration-500 ease-out"
      style={{ transform: `scale(${look.scale})` }}
    >
      <style>{ORB_CSS}</style>
      {/* outer halo */}
      <div
        className="absolute -inset-6 rounded-full blur-2xl transition-opacity duration-500"
        style={{
          opacity: look.glow,
          background: listening
            ? "radial-gradient(circle, rgba(34,211,238,0.75), rgba(37,99,235,0.3) 55%, transparent 72%)"
            : "radial-gradient(circle, rgba(99,102,241,0.8), rgba(37,99,235,0.35) 55%, transparent 72%)",
          animation: "voice-orb-breathe 3.2s ease-in-out infinite",
        }}
      />
      {/* sphere */}
      <div
        className={`absolute inset-0 overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_55%,#1e2a6b,#0b1033_75%)] ring-1 ring-white/15 transition-[filter] duration-500 ${
          look.dim ? "saturate-[0.6] brightness-75" : ""
        }`}
      >
        {/* swirling colour ribbons */}
        <div
          className="absolute -inset-4 mix-blend-screen blur-md"
          style={{
            background:
              "conic-gradient(from 0deg, transparent 0deg, rgba(37,99,235,0.95) 60deg, transparent 130deg, rgba(139,92,246,0.9) 200deg, transparent 260deg, rgba(56,189,248,0.85) 320deg, transparent 360deg)",
            animation: `voice-orb-spin ${spin} linear infinite`,
          }}
        />
        <div
          className="absolute inset-2 mix-blend-screen blur-sm"
          style={{
            background:
              "conic-gradient(from 90deg, transparent 0deg, rgba(236,72,153,0.55) 50deg, transparent 110deg, rgba(99,102,241,0.9) 190deg, transparent 250deg, rgba(14,165,233,0.7) 300deg, transparent 360deg)",
            borderRadius: "42% 58% 55% 45% / 50% 45% 55% 50%",
            animation: `voice-orb-spin-rev ${look.spin * 1.4}s linear infinite`,
          }}
        />
        <div
          className="absolute inset-6 mix-blend-screen blur-[6px]"
          style={{
            background: listening
              ? "radial-gradient(circle at 35% 35%, rgba(34,211,238,0.9), transparent 60%)"
              : "radial-gradient(circle at 65% 40%, rgba(167,139,250,0.9), transparent 60%)",
            borderRadius: "55% 45% 40% 60% / 45% 55% 45% 55%",
            animation: `voice-orb-spin ${look.spin * 0.8}s linear infinite`,
          }}
        />
        {/* bright core */}
        <div
          className="absolute inset-[30%] rounded-full blur-md"
          style={{
            background: "radial-gradient(circle, rgba(255,255,255,0.95), rgba(191,219,254,0.6) 45%, transparent 75%)",
            animation: "voice-orb-breathe 2.4s ease-in-out infinite",
          }}
        />
        {/* glass highlight */}
        <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_22%,rgba(255,255,255,0.35),transparent_38%)]" />
      </div>
      {mode === "connecting" && (
        <div className="absolute -inset-1.5 animate-spin rounded-full border-2 border-transparent border-t-sky-300/80 border-r-indigo-400/40" />
      )}
    </div>
  );
}

/** Navbar button; renders nothing when no voice agent is configured. */
export function VoiceAgentButton({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  if (!VOICE_AGENT_URL) return null;
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className={`h-9 w-9 text-foreground ${className}`}
        title="Call CRM assistant"
        onClick={() => setOpen(true)}
        data-testid="voice-agent-button"
      >
        <Headset className="h-4 w-4" />
      </Button>
      {open && <VoiceAgentCallDialog open={open} onOpenChange={setOpen} />}
    </>
  );
}
