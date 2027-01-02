import "regenerator-runtime/runtime";
import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { Sparkles, Mic, MicOff, X, Volume2, VolumeX, Trash2 } from "lucide-react";
import { usePermissionContext } from "@/context/PermissionContext";
import SpeechRecognition, { useSpeechRecognition } from "react-speech-recognition";
import { startListening, stopListening } from "@/lib/speechControl";
import { DESKTOP_VOICE_TEXT, isDesktopApp, onDictationBusyChange, useDictation } from "@/lib/dictation";
import { resolveCommand, applyBasePath } from "@/lib/voiceCommands";
import { assistantService } from "@/api/services/assistant.service";
import { logVoiceEvent, voiceLogMeta } from "@/lib/voiceLog";
import { speak, stopSpeaking, isVoiceReplyEnabled, setVoiceReplyEnabled, speechSupported } from "@/lib/speak";
import { useSettings } from "@/context/SettingsContext";
import { tr } from "@/lib/i18nText";

// Wake phrase is English ("Hey CRM") instead of the Spanish brand name
// ("Fuerte") because the en-US recognizer mishears "Fuerte" constantly,
// and single fragments like "40" (a former fallback for "fuerte") were
// false-triggering on unrelated speech. Matching is substring-based, so
// keep entries as full "hey ..." phrases, not bare words, to avoid the
// same false-positive problem recurring.
const WAKE_WORDS = [
  "hey crm", "hey, crm", "hey c r m",
];

// Mirrors AppSidebar's URL_MODULE_MAP — route prefix → plan module key
const ROUTE_MODULE_MAP: Record<string, string> = {
  "/admin/invoices": "finance",
  "/admin/payments": "finance",
  "/admin/credit-notes": "finance",
  "/admin/items": "finance",
  "/admin/tasks": "tasks",
  "/admin/projects": "projects",
  "/admin/support": "support",
  "/admin/leads": "leads",
  "/admin/contracts": "contracts",
  "/admin/chat": "chat",
  "/admin/meetings": "meetings",
  "/admin/subscriptions": "subscriptions",
  "/admin/expenses": "expenses",
  "/admin/proposals": "proposals",
  "/admin/estimates": "estimates",
  "/admin/knowledge-base": "knowledge_base",
  "/admin/time-tracking": "time_tracking",
  "/admin/goals": "goals",
  "/admin/announcements": "announcements",
  "/admin/calendar": "calendar",
  "/admin/reports": "reports",
};

// Route prefix → permission feature key used in canView()
const ROUTE_PERMISSION_MAP: Record<string, string> = {
  "/admin/leads": "leads",
  "/admin/customers": "customers",
  "/admin/contacts": "contacts",
  "/admin/tasks": "tasks",
  "/admin/projects": "projects",
  "/admin/invoices": "invoices",
  "/admin/payments": "payments",
  "/admin/expenses": "expenses",
  "/admin/estimates": "estimates",
  "/admin/proposals": "proposals",
  "/admin/credit-notes": "credit_notes",
  "/admin/purchases": "purchases",
  "/admin/contracts": "contracts",
  "/admin/support": "support",
  "/admin/reports": "reports",
  "/admin/knowledge-base": "knowledge_base",
  "/admin/meetings": "meetings",
  "/admin/subscriptions": "subscriptions",
  "/admin/goals": "goals",
  "/admin/announcements": "announcements",
  "/admin/setup/staff": "staff",
};

type AIState = "sleeping" | "listening" | "awake";

// Voice typing languages for the panel (Chrome / Edge speech recognition).
export const AGENT_VOICE_LANGS = [
  { value: "gu-IN", short: "ગુ", label: "ગુજરાતી" },
  { value: "en-IN", short: "EN", label: "English" },
  { value: "hi-IN", short: "हि", label: "हिन्दी" },
];
const VOICE_LANG_KEY = "fuerteVoiceLang";
// Quiet time after the last spoken phrase before it is sent to the agent.
export const SEND_AFTER_PAUSE_MS = 1500;

/** Appends a spoken phrase to what is already in the box. */
export const joinSpoken = (current: string, phrase: string) =>
  !current.trim() ? phrase.trim() : `${current.replace(/\s+$/, "")} ${phrase.trim()}`;

/**
 * Only short page commands ("open tasks", "invoices", "new lead") are handled
 * locally. A sentence like "Ramesh ne kale website update no task aapo" contains
 * "task" too, but it is a request for the agent — not "open the Tasks page".
 */
export const isPageCommand = (text: string) => {
  const t = text.toLowerCase().replace(/[.,!?]/g, "").trim();
  if (/^(open up|open|go to|navigate to|take me to|show me|show|visit|launch|load)\s+/.test(t)) return t.split(/\s+/).length <= 5;
  if (/^(create|new|add|make)\s+/.test(t)) return t.split(/\s+/).length <= 3;
  return t.split(/\s+/).length <= 2;
};

// ─── Draggable floating button ─────────────────────────────────────────────
// The round button floats over every page and can be dragged anywhere; its
// spot is saved per browser and kept inside the window on resize. A press that
// moves less than DRAG_THRESHOLD_PX is still a normal click.
export const FAB_POS_KEY = "fuerte_fab_pos";
export const DRAG_THRESHOLD_PX = 5;
const FAB_SIZE = 44; // h-11 / min-w-11
const FAB_MARGIN = 8; // never closer than this to the window edge
const FAB_DEFAULT_GAP = 24; // bottom-6 right-6

type FabPos = { x: number; y: number }; // top-left of the button, viewport px

const clampFabPos = (p: FabPos): FabPos => ({
  x: Math.min(Math.max(p.x, FAB_MARGIN), Math.max(FAB_MARGIN, window.innerWidth - FAB_SIZE - FAB_MARGIN)),
  y: Math.min(Math.max(p.y, FAB_MARGIN), Math.max(FAB_MARGIN, window.innerHeight - FAB_SIZE - FAB_MARGIN)),
});

const readFabPos = (): FabPos | null => {
  try {
    const p = JSON.parse(localStorage.getItem(FAB_POS_KEY) || "null");
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? clampFabPos(p) : null;
  } catch {
    return null;
  }
};

function useDraggableFab(onClick: () => void) {
  const [pos, setPos] = useState<FabPos | null>(readFabPos);
  const [, setViewport] = useState(0); // re-render on resize (panel side / max height)
  const dragRef = useRef<{ id: number; sx: number; sy: number; ox: number; oy: number; moved: boolean; last?: FabPos } | null>(null);
  const suppressClickRef = useRef(false);

  // Keep the button inside the window when it is resized / rotated.
  useEffect(() => {
    const onResize = () => {
      setPos((p) => (p ? clampFabPos(p) : p));
      setViewport((n) => n + 1);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== undefined && e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    dragRef.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false };
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* not supported */ }
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) <= DRAG_THRESHOLD_PX) return;
    d.moved = true;
    d.last = clampFabPos({ x: d.ox + dx, y: d.oy + dy });
    setPos(d.last);
  };
  const endDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch { /* not captured */ }
    if (d.moved && d.last) {
      // The click that follows a drag must not open/close the agent.
      suppressClickRef.current = true;
      try { localStorage.setItem(FAB_POS_KEY, JSON.stringify(d.last)); } catch { /* storage full / blocked */ }
    }
  };
  const handleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onClick();
  };

  // Anchor to the nearer edges so the hover label and the panel grow towards
  // the middle of the screen, never off it.
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const x = pos ? pos.x : vw - FAB_DEFAULT_GAP - FAB_SIZE;
  const y = pos ? pos.y : vh - FAB_DEFAULT_GAP - FAB_SIZE;
  const onRight = x + FAB_SIZE / 2 >= vw / 2;
  const onBottom = y + FAB_SIZE / 2 >= vh / 2;
  const style: React.CSSProperties = {
    ...(onRight ? { right: vw - x - FAB_SIZE } : { left: x }),
    ...(onBottom ? { bottom: vh - y - FAB_SIZE } : { top: y }),
  };
  // Panel: room left between the button and the window edge, and a sideways
  // shift when a narrow (mobile) screen would cut it off.
  const panelW = Math.min(288, vw - 16); // w-72, max-w-[calc(100vw-1rem)]
  const panelStyle: React.CSSProperties = { maxHeight: Math.max(160, (onBottom ? y : vh - y - FAB_SIZE) - 12 - FAB_MARGIN) };
  if (onRight) panelStyle.right = Math.min(0, x + FAB_SIZE - panelW - FAB_MARGIN);
  else panelStyle.left = Math.min(0, vw - FAB_MARGIN - (x + panelW));

  return {
    style,
    onRight,
    onBottom,
    panelStyle,
    buttonProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onClick: handleClick,
    },
  };
}

export function FuerteAIAssistant() {
  const { getSetting } = useSettings();
  const aiAgentName = getSetting("aiAgentName", "CRM Agent");
  const [aiState, setAIState] = useState<AIState>("sleeping");
  const [tooltip, setTooltip] = useState(false);
  const aiStateRef = useRef<AIState>("sleeping");
  const awakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // How much of `transcript` has already been acted on. react-speech-recognition's
  // resetTranscript() actually aborts + restarts the live mic session under the
  // hood (see node_modules/react-speech-recognition RecognitionManager.disconnect
  // -> abort()), which creates a real dead-air gap. Calling it after every wake /
  // command used to swallow whatever was said in that gap. Tracking a consumed
  // offset instead lets the mic run truly continuously through wake -> command
  // -> next command, and we only fall back to a real resetTranscript() during
  // genuine silence (the 10s idle timeout), where a brief restart is harmless.
  const consumedRef = useRef(0);

  // Claude-backed fallback for anything the local keyword matcher can't resolve
  // (free-form questions, data lookups, task creation, etc.)
  const [isThinking, setIsThinking] = useState(false);
  const [typedCommand, setTypedCommand] = useState("");

  // Phase 6 — persistent chat panel. Transcript is stored server-side per
  // user, so each admin/staff member sees only their own conversation and it
  // survives page reloads.
  type ChatMessage = { role: "user" | "assistant"; text: string };
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!tooltip || historyLoaded) return;
    (async () => {
      try {
        const result = await assistantService.getHistory();
        setChatMessages(Array.isArray(result?.messages) ? result.messages : []);
      } catch {
        // history is a convenience — the assistant still works without it
      } finally {
        setHistoryLoaded(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tooltip]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, isThinking]);

  const clearChat = async () => {
    try {
      await assistantService.clearHistory();
      setChatMessages([]);
      toast({ title: aiAgentName, description: tr("Conversation cleared.") });
    } catch {
      toast({ title: aiAgentName, description: tr("Could not clear the conversation."), variant: "destructive" });
    }
  };

  // Hands-free mode: listen for the wake word from page load, no click needed.
  // Persisted per browser; on by default.
  const [autoListen, setAutoListen] = useState(
    () => localStorage.getItem("fuerte_auto_listen") !== "off"
  );

  const toggleAutoListen = () => {
    const next = !autoListen;
    setAutoListen(next);
    localStorage.setItem("fuerte_auto_listen", next ? "on" : "off");
    if (next) {
      startListening({ continuous: true, language: "en-US" });
      changeState("listening");
      toast({ title: aiAgentName, description: `Hands-free mode on — say "Hey ${aiAgentName}" or "Hey CRM" anytime.` });
    } else {
      stopListening();
      stopSpeaking();
      changeState("sleeping");
      toast({ title: aiAgentName, description: tr("Hands-free mode off. Click the button to use voice.") });
    }
  };

  // Phase 5 — voice replies (TTS). Mic is paused while the assistant speaks
  // so it never hears its own voice and re-triggers the wake word.
  const [voiceReplies, setVoiceReplies] = useState(isVoiceReplyEnabled());
  const [isSpeaking, setIsSpeaking] = useState(false);
  const wasListeningRef = useRef(false);

  // Voice typing in a form field (lib/dictation) needs the speech engine to
  // itself, so the wake word is paused while it runs; the watchdog resumes it.
  const [fieldMicBusy, setFieldMicBusy] = useState(false);
  const fieldMicBusyRef = useRef(false);
  useEffect(
    () =>
      onDictationBusyChange((busy) => {
        fieldMicBusyRef.current = busy;
        setFieldMicBusy(busy);
        // Only wait for the wake-word engine when it is really running: its
        // stopListening() resolves on the engine's "end" event, which never
        // comes when it is already off — that cost a fixed 0.5 s before every
        // voice-typing start.
        if (busy && aiStateRef.current !== "sleeping" && listeningRef.current) return stopListening();
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const toggleVoiceReplies = () => {
    const next = !voiceReplies;
    setVoiceReplies(next);
    setVoiceReplyEnabled(next);
    if (!next) stopSpeaking();
  };

  // Speak a reply aloud, pausing speech recognition for the duration.
  const speakReply = (text: string) => {
    if (!voiceReplies || !speechSupported()) return;
    speak(text, {
      onStart: () => {
        setIsSpeaking(true);
        // The panel mic would type the reply it hears — pause it while speaking.
        if (voiceTypingRef.current && dictationRef.current.isRecording) {
          resumeAfterSpeechRef.current = true;
          dictationRef.current.stop();
        }
        wasListeningRef.current = aiStateRef.current !== "sleeping";
        if (wasListeningRef.current) stopListening();
      },
      onEnd: () => {
        setIsSpeaking(false);
        if (resumeAfterSpeechRef.current) {
          resumeAfterSpeechRef.current = false;
          if (voiceTypingRef.current) dictationRef.current.start();
          return;
        }
        if (wasListeningRef.current && aiStateRef.current !== "sleeping" && !fieldMicBusyRef.current) {
          resetTranscript();
          consumedRef.current = 0;
          startListening({ continuous: true, language: "en-US" });
        }
      },
    });
  };

  const navigate = useNavigate();
  const { isStaff, isModuleEnabled, canView } = usePermissionContext();
  const { toast } = useToast();

  // Returns true if the user's plan includes the module AND they have view permission.
  const canAccessRoute = (route: string): boolean => {
    // Strip query string and /create|/new suffixes to get the base route.
    const base = route.replace(/\?.*$/, "").replace(/\/(create|new)$/, "");
    const moduleKey = ROUTE_MODULE_MAP[base];
    if (moduleKey && !isModuleEnabled(moduleKey)) return false;
    const permKey = ROUTE_PERMISSION_MAP[base];
    if (permKey && !canView(permKey)) return false;
    return true;
  };

  const { transcript, listening, resetTranscript, browserSupportsSpeechRecognition, isMicrophoneAvailable } = useSpeechRecognition();
  const listeningRef = useRef(listening);
  listeningRef.current = listening;

  // Speech recognition (like getUserMedia) only runs in a secure context —
  // https or localhost. On plain http the browser never shows a permission
  // prompt at all and isMicrophoneAvailable just stays stuck, so this is
  // checked separately to give a distinct, accurate error instead of the
  // generic "microphone blocked" message.
  const isSecureCtx = typeof window !== "undefined" && window.isSecureContext;

const changeState = (s: AIState) => {
  setAIState(s);
  aiStateRef.current = s;
};

// ─── Speech engine errors ────────────────────────────────────────────────
// react-speech-recognition swallows the browser's recognition errors, so a
// blocked mic or an unreachable speech service (Chrome streams audio to
// Google) used to look like "nothing happens". Listen on the native
// recognition object and surface each distinct error once.
const [speechError, setSpeechError] = useState<string | null>(null);
const speechErrorRef = useRef<string | null>(null);
// Last thing the mic actually recognised — kept after it's acted on so the
// user can always see whether their voice is being picked up at all.
const [lastHeard, setLastHeard] = useState("");

// ─── Voice typing in the panel ───────────────────────────────────────────
// Opening CRM Agent starts the mic straight away and writes what you say into
// the box, live, in the chosen language — no click on the field and no wake
// word needed. About 1.5 s after you stop talking it is sent to the agent.
// The mic stays on for the next sentence (e.g. "ha" to confirm), pauses
// while a reply is read aloud, and stops when the panel is closed.
const [voiceLang, setVoiceLangState] = useState<string>(() => {
  try { return localStorage.getItem(VOICE_LANG_KEY) || "gu-IN"; } catch { return "gu-IN"; }
});
const [interimText, setInterimText] = useState("");
const voiceTypingRef = useRef(false); // the user wants the panel mic on
const resumeAfterSpeechRef = useRef(false);
const typedRef = useRef("");
const sendTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
const isThinkingRef = useRef(false);
isThinkingRef.current = isThinking;
const sendVoiceRef = useRef<(text: string) => void>(() => {});

const setTyped = (value: string) => {
  typedRef.current = value;
  setTypedCommand(value);
};
const clearSendTimer = () => {
  if (sendTimerRef.current) clearTimeout(sendTimerRef.current);
  sendTimerRef.current = null;
};
const scheduleSend = () => {
  clearSendTimer();
  const fire = () => {
    // Still waiting for the previous answer: keep the words, send right after.
    if (isThinkingRef.current) {
      sendTimerRef.current = setTimeout(fire, 300);
      return;
    }
    sendTimerRef.current = null;
    const text = typedRef.current.trim();
    if (!text) return;
    setTyped("");
    sendVoiceRef.current(text);
  };
  sendTimerRef.current = setTimeout(fire, SEND_AFTER_PAUSE_MS);
};

// "Ask" pressed while a phrase was still being spoken: that phrase was sent
// already, so its late final result must not be typed and sent a second time.
const skipNextPhraseRef = useRef(false);
const dictation = useDictation(
  (phrase) => {
    setInterimText("");
    if (skipNextPhraseRef.current) {
      skipNextPhraseRef.current = false;
      return;
    }
    setTyped(joinSpoken(typedRef.current, phrase));
    scheduleSend();
  },
  {
    lang: voiceLang,
    continuous: true,
    keepAlive: true,
    // Still talking: show the words live and hold the send.
    onInterim: (text) => {
      setInterimText(text);
      clearSendTimer();
    },
  },
);
const dictationRef = useRef(dictation);
dictationRef.current = dictation;
useEffect(() => () => clearSendTimer(), []);

const startVoiceTyping = () => {
  if (!isSecureCtx) return;
  voiceTypingRef.current = true;
  if (!dictationRef.current.isRecording) dictationRef.current.start();
};
const stopVoiceTyping = () => {
  voiceTypingRef.current = false;
  resumeAfterSpeechRef.current = false;
  clearSendTimer();
  setInterimText("");
  dictationRef.current.stop();
};
const changeVoiceLang = (value: string) => {
  setVoiceLangState(value);
  try { localStorage.setItem(VOICE_LANG_KEY, value); } catch { /* private mode */ }
  // The language is read when the mic starts, so restart it if it is on.
  if (dictationRef.current.isRecording) {
    dictationRef.current.stop();
    setTimeout(() => { if (voiceTypingRef.current) dictationRef.current.start(); }, 300);
  }
};

const SPEECH_ERROR_MESSAGES: Record<string, string> = {
  "not-allowed": "Microphone is blocked for this site. Click the lock icon in the address bar → Microphone → Allow, then reload.",
  "service-not-allowed": "This browser doesn't allow speech recognition here. Use Google Chrome or Microsoft Edge on a computer.",
  "audio-capture": "No working microphone found. Check that a mic is connected and selected in Windows Sound settings → Input.",
  "network": "Can't reach the browser's speech service. Brave, VPNs, office firewalls or antivirus web filtering can block it — try plain Chrome or another network.",
  "language-not-supported": "Speech language not supported by this browser.",
};
// Errors that won't fix themselves by retrying — stop the watchdog restart loop.
const FATAL_SPEECH_ERRORS = ["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"];

useEffect(() => {
  const recognition: any = SpeechRecognition.getRecognition?.();
  if (!recognition?.addEventListener) return;
  const onError = (e: any) => {
    const code: string = e?.error || "unknown";
    // "no-speech" (silence) and "aborted" (our own stop/restart) are normal.
    if (code === "no-speech" || code === "aborted") return;
    if (speechErrorRef.current === code) return; // already shown
    speechErrorRef.current = code;
    setSpeechError(code);
    logVoiceEvent("speech_error", { detail: code });
    const desktop = isDesktopApp() && code === "network";
    // Desktop app: say it once per session, not on every page.
    if (desktop) {
      try {
        if (sessionStorage.getItem("fuerte_desktop_voice_told")) return;
        sessionStorage.setItem("fuerte_desktop_voice_told", "1");
      } catch {
        /* storage blocked */
      }
    }
    toast({
      title: `${aiAgentName} — voice not working`,
      description: desktop ? tr(DESKTOP_VOICE_TEXT) : SPEECH_ERROR_MESSAGES[code] || `Speech recognition error: ${code}`,
      variant: "destructive",
    });
  };
  const onResult = () => {
    // Speech is coming through — clear any earlier error.
    if (speechErrorRef.current) {
      speechErrorRef.current = null;
      setSpeechError(null);
    }
  };
  recognition.addEventListener("error", onError);
  recognition.addEventListener("result", onResult);
  return () => {
    recognition.removeEventListener("error", onError);
    recognition.removeEventListener("result", onResult);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

// ─── Process transcript on every change ─────────────────────────────────
// Only hand the NEW portion (since consumedRef) to the matcher — the mic
// itself never gets restarted here, so it keeps listening straight through.
useEffect(() => {
  if (!transcript) return;
  const unread = transcript.slice(consumedRef.current);
  if (!unread.trim()) return;
  setLastHeard(unread.trim());
  handleTranscript(unread.toLowerCase());
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [transcript]);

// ─── Surface mic permission errors instead of failing silently ───────────
// Chrome scopes microphone permission per-origin, so a user who denied it once
// on this domain (or on an origin without a valid HTTPS cert) will see this
// flip to false even though everything works fine on localhost.
useEffect(() => {
  if (!isMicrophoneAvailable && aiStateRef.current !== "sleeping") {
    logVoiceEvent("speech_error", { detail: "microphone-unavailable" });
    changeState("sleeping");
    setTooltip(false);
    resetTranscript();
    consumedRef.current = 0;
    if (awakeTimerRef.current) clearTimeout(awakeTimerRef.current);
    // The wake word auto-starts on every page load, so without this a user who
    // blocked the mic got the same red popup on every page they opened.
    let alreadyWarned = false;
    try { alreadyWarned = sessionStorage.getItem("ai-mic-blocked-warned") === "1"; } catch { /* storage unavailable */ }
    if (!alreadyWarned) {
      try { sessionStorage.setItem("ai-mic-blocked-warned", "1"); } catch { /* storage unavailable */ }
      toast({
        title: aiAgentName,
        description: tr("Microphone access is blocked for this site. Check your browser's site permissions and allow microphone access, then try again."),
        variant: "destructive",
      });
    }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [isMicrophoneAvailable]);

// ─── Hands-free wake word: start listening on page load ──────────────────
// Saying "Hey CRM" now works without clicking the button first. The browser
// will ask for microphone permission the first time; once allowed, the
// assistant is always waiting for the wake word. Users can opt out with the
// auto-listen toggle in the panel (persisted per browser).
useEffect(() => {
  // The desktop app has no speech service: listening there only fails with "network" on every page.
  if (!browserSupportsSpeechRecognition || !autoListen || isDesktopApp()) return;
  if (!isSecureCtx) {
    logVoiceEvent("speech_error", { detail: "insecure-context (page not on https)" });
    toast({
      title: aiAgentName,
      description: tr("Voice control needs a secure (https) connection. This page is loaded over plain http, so the browser won't allow microphone access here."),
      variant: "destructive",
    });
    return;
  }
  startListening({ continuous: true, language: "en-US" });
  changeState("listening");
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

// ─── Watchdog: keep the mic alive ────────────────────────────────────────
// Chrome silently stops continuous recognition after long silence or a
// network hiccup. If we're supposed to be listening but the mic went quiet
// (and we're not deliberately paused for TTS), restart it.
useEffect(() => {
  if (listening || isSpeaking || fieldMicBusy) return;
  if (aiState === "sleeping") return;
  if (isMicrophoneAvailable === false) return;
  // A blocked/missing mic won't recover by itself — don't spin restarting it.
  if (speechError && FATAL_SPEECH_ERRORS.includes(speechError)) return;
  // Back off on network errors instead of hammering the speech service.
  const delay = speechError === "network" ? 5000 : 800;
  const t = setTimeout(() => {
    if (aiStateRef.current !== "sleeping") {
      startListening({ continuous: true, language: "en-US" });
    }
  }, delay);
  return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [listening, aiState, isSpeaking, isMicrophoneAvailable, speechError, fieldMicBusy]);

// Draggable button (hook must run before the early return below); the click
// goes to toggleListening, defined further down.
const toggleListeningRef = useRef<() => void>(() => {});
const fab = useDraggableFab(() => toggleListeningRef.current());

if (!browserSupportsSpeechRecognition) return null;

// ─── FAB toggle ──────────────────────────────────────────────────────────
// Keyed on aiState, not the raw `listening` flag: with hands-free on, the mic
// is already running in "listening" (waiting for "Hey CRM"), and a click there
// used to switch the mic OFF when the user meant "wake up". Now a click wakes
// it; a second click while awake turns it off.
const toggleListening = () => {
  if (aiState === "awake") {
    stopVoiceTyping();
    stopListening();
    stopSpeaking();
    changeState("sleeping");
    resetTranscript();
    consumedRef.current = 0;
    setTooltip(false);
    if (awakeTimerRef.current) clearTimeout(awakeTimerRef.current);
    logVoiceEvent("mic_off");
    toast({ title: aiAgentName, description: tr("Microphone off. AI is sleeping.") });
  } else if (!isSecureCtx) {
    toast({
      title: aiAgentName,
      description: tr("Voice control needs a secure (https) connection. This page is loaded over plain http, so the browser won't allow microphone access here."),
      variant: "destructive",
    });
  } else {
    // Always retry startListening() here, even if isMicrophoneAvailable was
    // last seen as false — that flag only flips back to true once a fresh
    // attempt succeeds, so refusing to retry would permanently lock the
    // button out after a single denial, even after the user re-grants the
    // permission in their browser's site settings. If it's still genuinely
    // blocked, the isMicrophoneAvailable effect below reacts and shows the
    // "blocked" toast once the failed attempt comes back.
    // A manual click is a fresh attempt — the user may have just fixed the
    // permission / mic, so let the engine retry and report again.
    speechErrorRef.current = null;
    setSpeechError(null);
    resetTranscript();
    consumedRef.current = 0;

    logVoiceEvent("mic_on");
    // Opening the agent = voice typing on at once: what you say appears in
    // the box and is sent after a short pause (no click on the field).
    changeState("awake");
    setTooltip(true);
    if (awakeTimerRef.current) clearTimeout(awakeTimerRef.current);
    startVoiceTyping();
  }
};
toggleListeningRef.current = toggleListening;

// Closing the panel (×) turns its mic off; the hands-free wake word resumes.
const closePanel = () => {
  stopVoiceTyping();
  stopSpeaking();
  setTooltip(false);
  if (awakeTimerRef.current) clearTimeout(awakeTimerRef.current);
  changeState(autoListen ? "listening" : "sleeping");
  if (!autoListen) stopListening();
};

// A spoken sentence after the pause: short page commands open the page,
// everything else goes to the agent.
const sendVoice = (text: string) => {
  setLastHeard(text);
  const match = isPageCommand(text) ? matchCommand(text.toLowerCase()) : null;
  if (!match) {
    askFuerteAI(text, "voice");
    return;
  }
  if (!canAccessRoute(match.route)) {
    logVoiceEvent("no_access", { heard: text, result: match.label });
    toast({ title: aiAgentName, description: `You don't have access to ${match.label}.`, variant: "destructive" });
    return;
  }
  logVoiceEvent("command", { heard: text, result: match.label });
  toast({ title: aiAgentName, description: `Opening ${match.label}…` });
  if (match.section) {
    window.dispatchEvent(new CustomEvent("fuerte:open-section", { detail: { section: match.section } }));
  }
  navigate(applyBasePath(match.route, isStaff));
};
sendVoiceRef.current = sendVoice;

// ─── Resolve + navigate (create intent first, then plain navigation) ──────
const matchCommand = resolveCommand;

// ─── Claude fallback — anything the local keyword matcher can't resolve ───
// (free-form questions, "show me overdue invoices from Acme", "create a task
// to call John tomorrow", etc.) Runs server-side against real CRM data.
const askFuerteAI = async (text: string, source: "voice" | "typed" = "voice") => {
  if (!text || !text.trim()) return;
  setIsThinking(true);
  setChatMessages((prev) => [...prev, { role: "user", text }]);
  try {
    // Conversation context lives server-side per user (Phase 6)
    const result = await assistantService.chat(text, voiceLogMeta(source));

    if (result?.navigateTo) {
      if (!canAccessRoute(result.navigateTo)) {
        toast({ title: aiAgentName, description: tr("You don't have access to that section."), variant: "destructive" });
      } else {
        navigate(applyBasePath(result.navigateTo, isStaff));
      }
    }

    if (result?.reply) {
      setChatMessages((prev) => [...prev, { role: "assistant", text: result.reply }]);
      // Voice-only flow (panel closed): still surface the answer as a toast
      if (!tooltip) toast({ title: aiAgentName, description: result.reply });
      speakReply(result.reply);
    }
  } catch (error: any) {
    const msg = error?.response?.data?.message || "Something went wrong. Please try again.";
    setChatMessages((prev) => [...prev, { role: "assistant", text: msg }]);
    toast({ title: aiAgentName, description: msg, variant: "destructive" });
  } finally {
    setIsThinking(false);
  }
};

// ─── Keyword matcher ─────────────────────────────────────────────────────
const handleTranscript = (cmd: string) => {
  // The panel's voice typing owns the mic — ignore the wake-word engine.
  if (voiceTypingRef.current) return;
  // Step 1 — check for the wake word regardless of current state (listening
  // OR already awake). Saying "Hey CRM" again while already awake used to
  // fall through to the command matcher, fail, and get shipped to the Claude
  // fallback as a nonsense query instead of just re-arming the 10s window —
  // that's why a second "Hey CRM" right after the first used to silently do
  // nothing useful.
  // Strip punctuation the recognizer sometimes inserts into acronyms
  // (e.g. "Hey C.R.M." or "Hey, CRM!") before comparing.
  const wakeCmd = cmd.replace(/[.,!?]/g, "").trim();
  const customWake = `hey ${aiAgentName.toLowerCase().replace(/[.,!?]/g, "").trim()}`;
  const dynamicWakeWords = [...WAKE_WORDS];
  if (!dynamicWakeWords.includes(customWake)) dynamicWakeWords.push(customWake);
  const wakeWord = dynamicWakeWords.find((w) => wakeCmd.includes(w));
  if (wakeWord) {
    // Extract anything said AFTER the wake word in the same utterance
    const afterWake = wakeCmd.slice(wakeCmd.indexOf(wakeWord) + wakeWord.length).trim();

    logVoiceEvent("wake", { heard: wakeCmd });
    changeState("awake");
    setTooltip(true); // pop the panel open so the wake is visible, not just a toast
    // Mark consumed WITHOUT calling resetTranscript() — that would abort/restart
    // the live mic session and swallow whatever the user says right after the
    // wake word. The mic just keeps running; only our own "already handled"
    // offset moves forward.
    consumedRef.current = transcript.length;
    if (awakeTimerRef.current) clearTimeout(awakeTimerRef.current);

    // If a command was spoken in the same breath ("Hey CRM open Task")
    if (afterWake.length > 2) {
      const match = isPageCommand(afterWake) ? matchCommand(afterWake) : null;
      if (match) {
        if (!canAccessRoute(match.route)) {
          logVoiceEvent("no_access", { heard: afterWake, result: match.label });
          toast({ title: aiAgentName, description: `You don't have access to ${match.label}.`, variant: "destructive" });
          speakReply(`You don't have access to ${match.label}.`);
          changeState("listening");
          return;
        }
        logVoiceEvent("command", { heard: afterWake, result: match.label });
        toast({ title: aiAgentName, description: `Opening ${match.label}…` });
        speakReply(`Opening ${match.label}`);
        if (match.section) {
          window.dispatchEvent(new CustomEvent("fuerte:open-section", { detail: { section: match.section } }));
        }
        navigate(applyBasePath(match.route, isStaff));
        changeState("listening");
        return;
      }
    }

    // Anything else — switch to voice typing in the open panel: what was
    // already said after the wake word goes into the box, the rest of the
    // sentence is typed live, and it is sent after a short pause.
    resetTranscript();
    consumedRef.current = 0;
    if (afterWake.length > 2) {
      setTyped(joinSpoken(typedRef.current, afterWake));
      scheduleSend();
    }
    startVoiceTyping();
    return;
  }

  // Step 2 — only match commands when awake
  if (aiStateRef.current !== "awake") return;

  // Step 3 — keyword matcher: short page commands → route
  const match = isPageCommand(cmd) ? matchCommand(cmd) : null;
  if (match) {
    if (!canAccessRoute(match.route)) {
      logVoiceEvent("no_access", { heard: cmd, result: match.label });
      toast({ title: aiAgentName, description: `You don't have access to ${match.label}.`, variant: "destructive" });
      speakReply(`You don't have access to ${match.label}.`);
      changeState("listening");
      // Consume without touching the mic — so a follow-up command right after
      // this one is heard instead of falling into the abort/restart gap.
      consumedRef.current = transcript.length;
      if (awakeTimerRef.current) clearTimeout(awakeTimerRef.current);
      return;
    }
    logVoiceEvent("command", { heard: cmd, result: match.label });
    toast({ title: aiAgentName, description: `Opening ${match.label}…` });
    speakReply(`Opening ${match.label}`);
    if (match.section) {
      window.dispatchEvent(new CustomEvent("fuerte:open-section", { detail: { section: match.section } }));
    }
    navigate(applyBasePath(match.route, isStaff));
    changeState("listening");
    consumedRef.current = transcript.length;
    if (awakeTimerRef.current) clearTimeout(awakeTimerRef.current);
    return;
  }

  // Step 4 — no local match: fall back to Claude instead of giving up
  // We do not reset the transcript here because the Web Speech API continuously
  // fires interim results (e.g., "open" -> "open t" -> "open tasks").
  // If we reset on an incomplete mismatch, the user can never finish a command.

  // Debounce: every interim result restarts this timer, so it fires ~3 s after
  // the user STOPS talking — the question goes to the AI almost immediately
  // instead of waiting out a long fixed window.
  if (awakeTimerRef.current) clearTimeout(awakeTimerRef.current);
  awakeTimerRef.current = setTimeout(() => {
    changeState("listening");
    const heard = cmd.trim();
    // Consume without aborting the mic — same reasoning as the wake/command
    // paths above: keep the session alive so the next thing said is heard.
    consumedRef.current = transcript.length;
    if (heard) {
      askFuerteAI(heard);
    } else {
      logVoiceEvent("timeout");
      toast({ title: aiAgentName, description: tr("No command heard. Back to listening…") });
    }
  }, 3000);
};

// ─── UI helpers ──────────────────────────────────────────────────────────
// FAB follows the CRM design system: primary-color gradient pill that
// expands on hover, with a live status ring + badge per assistant state.
const fabColor =
  aiState === "awake"
    ? "bg-gradient-to-br from-emerald-500 to-green-600 shadow-emerald-500/40"
    : aiState === "listening"
      ? "bg-gradient-to-br from-primary to-primary/75 shadow-primary/40"
      : "bg-gradient-to-br from-slate-800 to-slate-950 shadow-slate-900/40";

const fabBadge = isThinking
  ? "bg-amber-400 animate-pulse"
  : isSpeaking
    ? "bg-purple-400 animate-pulse"
    : aiState === "awake"
      ? "bg-emerald-400"
      : aiState === "listening"
        ? "bg-sky-400 animate-pulse"
        : "bg-gray-400";

const fabLabel = isThinking
  ? "Thinking…"
  : isSpeaking
    ? "Speaking…"
    : aiState === "awake"
      ? "Listening…"
      : aiState === "listening"
        ? `Say "Hey ${aiAgentName}"`
        : aiAgentName;

const statusLabel =
  aiState === "awake"
    ? "Say a command…"
    : aiState === "listening"
      ? `Say "Hey ${aiAgentName}" to wake me`
      : "Microphone off";

const statusDot =
  aiState === "awake"
    ? "bg-green-400"
    : aiState === "listening"
      ? "bg-blue-400 animate-pulse"
      : "bg-gray-400";

return (
  // Fixed to the window (never scrolls away). z-[45]: above page content and
  // sticky bars (z-40), below dialogs/popovers (z-50) and toasts (z-[100]).
  <div data-testid="agent-fab-wrap" className="fixed z-[45]" style={fab.style}>

    {/* ── Tooltip panel ── */}
    {/* Gated on aiState (not the raw `listening` mic-engine flag) so the panel
        tracks the same state that colors the FAB button — `listening` updates
        asynchronously after startListening() and lags behind aiState turning
        "awake", which used to leave the button green with no popup showing. */}
    {tooltip && aiState !== "sleeping" && (
      // Opens on the side of the button that faces the middle of the screen,
      // so it stays on-screen wherever the button was dragged.
      <div
        data-testid="agent-panel"
        className={`absolute ${fab.onBottom ? "bottom-full mb-3" : "top-full mt-3"} bg-white border border-gray-200 rounded-2xl shadow-xl p-4 w-72 max-w-[calc(100vw-1rem)] overflow-y-auto animate-fade-in`}
        style={fab.panelStyle}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${statusDot}`} />
            <span className="text-sm font-bold text-gray-800">{aiAgentName}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={toggleAutoListen}
              title={autoListen ? "Turn off hands-free wake word" : "Turn on hands-free wake word"}
              className={`transition-colors ${autoListen ? "text-primary hover:text-primary/80" : "text-gray-400 hover:text-gray-600"}`}
            >
              {autoListen ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            </button>
            {chatMessages.length > 0 && (
              <button
                onClick={clearChat}
                title={tr("Clear conversation")}
                className="text-gray-400 hover:text-red-500 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            {speechSupported() && (
              <button
                onClick={toggleVoiceReplies}
                title={voiceReplies ? "Mute voice replies" : "Unmute voice replies"}
                className={`transition-colors ${voiceReplies ? "text-primary hover:text-primary/80" : "text-gray-400 hover:text-gray-600"}`}
              >
                {voiceReplies ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>
            )}
            <button
              onClick={closePanel}
              title={tr("Close")}
              aria-label={`Close ${aiAgentName}`}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Status */}
        <p className="text-xs text-gray-500 mb-2">
          {dictation.isRecording ? "Speak now — your words are typed below" : statusLabel}
        </p>

        {/* Voice typing language (saved per browser) */}
        <div className="mb-2 flex items-center gap-1" role="group" aria-label={tr("Voice language")}>
          <span className="mr-1 text-[10px] uppercase tracking-wider text-gray-400">{tr("Voice")}</span>
          {AGENT_VOICE_LANGS.map((l) => (
            <button
              key={l.value}
              type="button"
              onClick={() => changeVoiceLang(l.value)}
              title={l.label}
              aria-pressed={voiceLang === l.value}
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                voiceLang === l.value ? "bg-primary text-primary-foreground" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {l.short}
            </button>
          ))}
        </div>

        {/* Voice diagnostics — makes "nothing happens" visible: is the mic
            engine actually running, what did it last hear, and did the
            browser report an error. */}
        <div className="mb-3 space-y-1 rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-[11px] leading-snug">
          <p className="text-gray-500">
            {tr("Mic:")}{" "}
            <span className={listening ? "font-semibold text-green-600" : "font-semibold text-gray-500"}>
              {listening ? "on — listening" : "not listening"}
            </span>
          </p>
          <p className="text-gray-500">
            {tr("Heard:")}{" "}
            <span className="font-medium text-gray-700">
              {lastHeard ? `"${lastHeard}"` : "nothing yet — try speaking"}
            </span>
          </p>
          {speechError && (
            <p className="font-medium text-red-600">
              {SPEECH_ERROR_MESSAGES[speechError] || `Voice error: ${speechError}`}
            </p>
          )}
        </div>

        {/* Chat thread — persisted per user on the server (Phase 6) */}
        {(chatMessages.length > 0 || isThinking) && (
          <div className="max-h-64 overflow-y-auto space-y-2 mb-3 pr-1">
            {chatMessages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-xs leading-snug whitespace-pre-wrap break-words ${
                    m.role === "user"
                      ? "bg-primary text-primary-foreground rounded-br-sm"
                      : "bg-gray-100 text-gray-800 rounded-bl-sm"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {isThinking && (
              <div className="flex justify-start">
                <div className="bg-gray-100 text-gray-400 rounded-2xl rounded-bl-sm px-3 py-1.5 text-xs animate-pulse">
                  {tr("Thinking…")}
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
        )}

        {/* Live transcript — only the part not yet acted on, not the whole
            session (the mic itself no longer resets between commands). */}
        {!dictation.isRecording && transcript.slice(consumedRef.current).trim() && (
          <div className="bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 mb-3">
            <p className="text-[10px] text-gray-400 uppercase tracking-wider mb-0.5">{tr("Hearing")}</p>
            <p className="text-xs text-gray-700 font-medium leading-snug line-clamp-2">{transcript.slice(consumedRef.current)}</p>
          </div>
        )}

        {/* Typed command — same Claude-backed assistant, no mic required */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const text = joinSpoken(typedCommand, interimText).trim();
            if (!text || isThinking) return;
            clearSendTimer();
            if (interimText) skipNextPhraseRef.current = true;
            setInterimText("");
            setTyped("");
            askFuerteAI(text, dictation.isRecording ? "voice" : "typed");
          }}
          className="flex items-center gap-2 mb-3"
        >
          <input
            type="text"
            data-testid="agent-input"
            // Live words (still being spoken) are shown in the box too.
            value={interimText ? joinSpoken(typedCommand, interimText) : typedCommand}
            onChange={(e) => {
              // Typing on the keyboard: stop the mic so the two don't mix.
              if (dictation.isRecording) stopVoiceTyping();
              clearSendTimer();
              setInterimText("");
              setTyped(e.target.value);
            }}
            placeholder={dictation.isRecording ? "Listening… speak" : "Type or click the mic…"}
            className={`flex-1 text-xs px-2.5 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-primary ${
              dictation.isRecording ? "border-primary/50 bg-primary/5" : "border-gray-200"
            }`}
          />
          <button
            type="button"
            onClick={() => (dictation.isRecording ? stopVoiceTyping() : startVoiceTyping())}
            title={dictation.isRecording ? "Stop voice typing" : "Start voice typing"}
            aria-label={dictation.isRecording ? "Stop voice typing" : "Start voice typing"}
            className={`rounded-full p-1.5 transition-colors ${
              dictation.isRecording ? "bg-red-50 text-red-600 animate-pulse" : "text-gray-400 hover:text-primary"
            }`}
          >
            {dictation.isRecording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          </button>
          <button
            type="submit"
            disabled={isThinking || !joinSpoken(typedCommand, interimText).trim()}
            className="text-xs font-bold text-primary disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isThinking ? "…" : "Ask"}
          </button>
        </form>

        {/* State badge + API label */}
        <div className="flex items-center justify-between">
          <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ${isThinking
              ? "bg-amber-100 text-amber-700 animate-pulse"
              : isSpeaking
                ? "bg-purple-100 text-purple-700 animate-pulse"
                : aiState === "awake"
                  ? "bg-green-100 text-green-700"
                  : "bg-blue-50 text-blue-600"
            }`}>
            {isThinking ? "Thinking…" : isSpeaking ? "Speaking…" : aiState === "awake" ? "Awake" : "Listening"}
          </span>
          <span className="text-[10px] text-gray-400">{aiAgentName}</span>
        </div>
      </div>
    )}

    {/* ── FAB button — CRM-styled pill that expands on hover ── */}
    <button
      {...fab.buttonProps}
      title={aiState === "awake" ? `Stop ${aiAgentName}` : `Wake ${aiAgentName}`}
      // touch-none: a finger drag moves the button instead of scrolling the page.
      className="group relative touch-none select-none"
    >
      {/* Soft ping ring while the mic is live */}
      {aiState !== "sleeping" && (
        <span
          className={`absolute inset-0 rounded-full animate-ping opacity-25 ${
            aiState === "awake" ? "bg-emerald-500" : "bg-primary"
          }`}
        />
      )}

      <div
        className={`relative flex h-11 min-w-11 items-center justify-center rounded-full px-3 text-white shadow-xl ring-[3px] ring-background transition-all duration-300 group-hover:shadow-2xl group-hover:scale-[1.03] active:scale-95 ${fabColor}`}
      >
        {aiState === "sleeping" ? (
          <Sparkles className="h-5 w-5 shrink-0" />
        ) : (
          <Mic className="h-5 w-5 shrink-0" />
        )}
        {/* Label slides out on hover */}
        <span className="max-w-0 overflow-hidden whitespace-nowrap text-sm font-semibold tracking-tight opacity-0 transition-all duration-300 group-hover:ml-2 group-hover:max-w-[110px] group-hover:opacity-100">
          {fabLabel}
        </span>
      </div>

      {/* Status badge (thinking / speaking / awake / listening / off) */}
      <span
        className={`absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-background ${fabBadge}`}
      />
    </button>
  </div>
);
}
