import { useState, useMemo, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useOpenCreateModal } from "@/hooks/useOpenCreateModal";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, Calendar, Clock, Users, Trash2, Edit, Video, Copy, Sparkles, Mic, StopCircle } from "lucide-react";
import SpeechRecognition, { useSpeechRecognition } from "react-speech-recognition";
import { startListening, stopListening } from "@/lib/speechControl";
import { onDictationBusyChange } from "@/lib/dictation";
import {
  isQuestionLike,
  SCRIBE_LANGUAGES,
  scribeLanguageLabel,
  speechErrorMessage,
  getDefaultScribeLanguage,
  rememberScribeLanguage,
  type ScribeQaEntry,
} from "@/lib/meetingScribe";
import { startMeetingCapture, NoMeetingAudioError, type MeetingCapture } from "@/lib/meetingRecorder";
import { MeetingSummaryView } from "@/components/meetings/MeetingSummaryView";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { meetingService } from "@/api/services/meeting.service";
import { staffService } from "@/api/services/staff.service";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/dateFormat";
import { Badge } from "@/components/ui/badge";
import { ExportButton } from "@/components/ui/export-button";
import { ImportDialog, type ImportColumn } from "@/components/ui/import-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { usePermissions } from "@/hooks/usePermissions";
import { isTrinetraPilotUser } from "@/lib/trinetraPilot";
import { hrmsbranchService } from "@/hrms/services/hrmsbranchService";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableEmpty } from "@/components/ui/table";
import { useSettings } from "@/context/SettingsContext";
import { useTableSort, sortRows } from "@/lib/tableSort";
import { tr } from "@/lib/i18nText";
import { RuleFilter, useRuleFilter, type FilterField } from "@/components/ui/rule-filter";
import { applyRuleFilter } from "@/lib/ruleFilterLocal";
import { ALL_DATES, inDateFilter, companyYmd, type DateFilterValue } from "@/lib/dateRange";

const memberLabel = (m: any) =>
  typeof m === "string" ? m : [m?.firstname, m?.lastname].filter(Boolean).join(" ") || m?.email || m?._id;

const MEETING_SORT_KEYS = new Set(["topic", "datetime", "members", "status"]);
// Status arrows follow the meeting's life: Scheduled → Completed → Cancelled.
const MEETING_STATUS_ORDER: Record<string, number> = { Scheduled: 1, Completed: 2, Cancelled: 3 };

/** What each Meetings column shows, used by the header arrows. */
export const meetingSortValue = (m: any, key: string): unknown => {
  switch (key) {
    case "topic": return m.topic;
    // Date first, then time (HH:MM sorts as text).
    case "datetime": return m.date ? `${String(m.date).slice(0, 10)} ${m.time || ""}`.trim() : null;
    case "members": return Array.isArray(m.members) && m.members.length ? m.members.map(memberLabel).join(", ") : null;
    case "status": return MEETING_STATUS_ORDER[m.status] ?? m.status;
    default: return null;
  }
};

// Import popup columns = sample-file headers the backend's importMeetings reads.
const MEETING_IMPORT_COLUMNS: ImportColumn[] = [
  { key: "Topic", sample: "Weekly sales review", required: true, aliases: ["Title", "Subject", "Meeting", "Meeting Name"] },
  { key: "Date", sample: "2026-12-01", required: true, aliases: ["Meeting Date"] },
  { key: "Time", sample: "11:00", aliases: ["Meeting Time", "Start Time"] },
  { key: "Agenda", sample: "Targets and pending follow-ups", aliases: ["Description", "Notes"] },
  { key: "Members", sample: "staff1@company.com, staff2@company.com", aliases: ["Attendees", "Participants", "Staff"] },
  { key: "Meeting Type", sample: "Internal", aliases: ["Type", "meeting_type"] },
  { key: "Status", sample: "Scheduled", core: false },
];

export default function Meetings() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  useOpenCreateModal(() => setIsModalOpen(true));
  const [editingMeeting, setEditingMeeting] = useState<any>(null);
  const [search, setSearch] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { getSetting } = useSettings();
  const aiAgentName = getSetting("aiAgentName", "CRM Agent");
  const { user, isModuleEnabled, can } = usePermissions();
  // Setup > Roles > Meetings: View / Create / Edit / Delete (admins: all).
  // Members of a meeting can still use Join, Scribe, recording and notes.
  const canCreate = can("Meetings", "Create");
  const canEdit = can("Meetings", "Edit");
  const canDelete = can("Meetings", "Delete");
  const isPilot = isTrinetraPilotUser(user?.email);
  const canUseBranch = isPilot && isModuleEnabled("hrms");
  const { data: branchesRaw = [] } = useQuery<any[]>({
    queryKey: ["hrms-branches-list"],
    queryFn: () => hrmsbranchService.getAll().then((r) => r.data || []),
    enabled: canUseBranch,
    staleTime: 5 * 60 * 1000,
  });
  const branches: { _id: string; name: string }[] = branchesRaw;

  const [scribeMeeting, setScribeMeeting] = useState<any>(null);
  const [scribeText, setScribeTextState] = useState("");
  // Live CRM Q&A (❓ heard / ✅ answer) — its own list, never mixed into the
  // transcript that gets summarized.
  const [scribeQa, setScribeQaState] = useState<ScribeQaEntry[]>([]);
  const [isScribing, setIsScribing] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summarizeStage, setSummarizeStage] = useState("");
  // Last language picked (Hindi until one is picked); a meeting's saved language wins.
  const [scribeLanguage, setScribeLanguage] = useState(getDefaultScribeLanguage);
  const [isScribeThinking, setIsScribeThinking] = useState(false);
  // Why live speech-to-text is NOT running (unsupported browser, mic blocked, …).
  const [scribeError, setScribeError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<{ status: "idle" | "saving" | "saved" | "error"; at?: Date; message?: string }>({ status: "idle" });
  // Manual diagnostic test box — lets you type a single line and see CRM Agent's
  // full reasoning (verdict + reason), instead of needing a live meeting and
  // guessing why it stayed silent.
  const [diagnosticInput, setDiagnosticInput] = useState("");
  const [diagnosticResult, setDiagnosticResult] = useState<any>(null);
  const [isDiagnosing, setIsDiagnosing] = useState(false);

  // Meeting audio/video recording (separate from the SpeechRecognition-based
  // live transcript above) — captures the shared Google Meet tab itself via
  // getDisplayMedia + MediaRecorder, so it needs its own explicit consent step
  // and its own S3 upload, not just local state.
  const [recordVideo, setRecordVideo] = useState(false); // audio-only by default — much smaller files
  const [isCapturingMedia, setIsCapturingMedia] = useState(false);
  const [isUploadingRecording, setIsUploadingRecording] = useState(false);
  // The running recording (tab audio + your mic), see lib/meetingRecorder.ts.
  const captureRef = useRef<MeetingCapture | null>(null);
  const [recordingUrls, setRecordingUrls] = useState<Record<string, string>>({});
  const [loadingRecordingId, setLoadingRecordingId] = useState<string | null>(null);
  // finalTranscript only — NOT the combined transcript (which also includes
  // unfinalized interim results). Triggering off interim text would mean
  // reacting to half-spoken sentences, which the backend RULE 2/4 both assume
  // never happens (it expects to see completed sentences only).
  const {
    finalTranscript,
    interimTranscript,
    listening: speechListening,
    resetTranscript: resetSpeechTranscript,
    browserSupportsSpeechRecognition,
    isMicrophoneAvailable,
  } = useSpeechRecognition();
  const micAvailable = isMicrophoneAvailable !== false;

  const isScribingRef = useRef(false);
  isScribingRef.current = isScribing;
  const scribeLanguageRef = useRef(scribeLanguage);
  scribeLanguageRef.current = scribeLanguage;
  const scribeMeetingRef = useRef<any>(null);
  scribeMeetingRef.current = scribeMeeting;
  const speechListeningRef = useRef(false);
  speechListeningRef.current = speechListening;
  const interimRef = useRef("");
  interimRef.current = interimTranscript || "";

  // Transcript + Q&A live in refs too, so saving on Stop / close always sends
  // the very latest text (state updates land a render later).
  const scribeTextRef = useRef("");
  const scribeQaRef = useRef<ScribeQaEntry[]>([]);
  const setScribeText = (next: string | ((prev: string) => string)) => {
    const value = typeof next === "function" ? next(scribeTextRef.current) : next;
    scribeTextRef.current = value;
    setScribeTextState(value);
  };
  const setScribeQa = (next: ScribeQaEntry[]) => {
    scribeQaRef.current = next;
    setScribeQaState(next);
  };

  // ---- Autosave (PUT /meetings/:id/transcript) ----
  const lastSavedRef = useRef({ text: "", qaLen: 0, lang: "" });
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const AUTOSAVE_MS = 5000;
  const isScribeDirty = () =>
    scribeTextRef.current !== lastSavedRef.current.text ||
    scribeQaRef.current.length !== lastSavedRef.current.qaLen ||
    scribeLanguageRef.current !== lastSavedRef.current.lang;
  const markScribeSaved = () => {
    lastSavedRef.current = { text: scribeTextRef.current, qaLen: scribeQaRef.current.length, lang: scribeLanguageRef.current };
  };

  /** Saves the transcript now if it changed. Resolves false when the save failed. */
  const inFlightSaveRef = useRef<Promise<boolean> | null>(null);
  const saveScribeNow = async (): Promise<boolean> => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    // One save at a time, so an older text can never land after a newer one.
    while (inFlightSaveRef.current) await inFlightSaveRef.current;
    const run = saveScribeOnce();
    inFlightSaveRef.current = run;
    try {
      return await run;
    } finally {
      inFlightSaveRef.current = null;
    }
  };
  const saveScribeOnce = async (): Promise<boolean> => {
    const meeting = scribeMeetingRef.current;
    if (!meeting?._id || !isScribeDirty()) return true;
    const snapshot = { text: scribeTextRef.current, qaLen: scribeQaRef.current.length, lang: scribeLanguageRef.current };
    setSaveState({ status: "saving" });
    try {
      await meetingService.saveTranscript(meeting._id, {
        transcript: snapshot.text,
        scribe_qa: scribeQaRef.current.slice(0, snapshot.qaLen),
        scribe_language: snapshot.lang,
      });
      lastSavedRef.current = snapshot;
      setSaveState({ status: "saved", at: new Date() });
      return true;
    } catch (err: any) {
      setSaveState({ status: "error", message: err?.response?.data?.message || err?.message || "Save failed" });
      return false;
    }
  };
  const saveScribeNowRef = useRef(saveScribeNow);
  saveScribeNowRef.current = saveScribeNow;

  // Save within ~5 s of a change (not reset by every new word, so a long
  // stretch of speech still gets saved).
  useEffect(() => {
    if (!scribeMeeting || !isScribeDirty() || saveTimerRef.current) return;
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      saveScribeNowRef.current();
    }, AUTOSAVE_MS);
  }, [scribeText, scribeQa, scribeLanguage, scribeMeeting]);

  // Leaving / reloading the page while scribing or with unsaved text asks first.
  useEffect(() => {
    if (!scribeMeeting) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isScribingRef.current && !isScribeDirty()) return;
      saveScribeNowRef.current();
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [scribeMeeting]);

  useEffect(() => () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
  }, []);

  // ---- Microphone problems ----
  // The library only reports "not-allowed" (isMicrophoneAvailable); other
  // recognition errors (no mic, network, …) are caught from the recognizer.
  const stopScribeWithError = (message: string) => {
    setScribeError(message);
    if (isScribingRef.current) {
      isScribingRef.current = false;
      setIsScribing(false);
      stopListening();
    }
  };
  const stopScribeWithErrorRef = useRef(stopScribeWithError);
  stopScribeWithErrorRef.current = stopScribeWithError;
  useEffect(() => {
    const recognition: any = (SpeechRecognition as any).getRecognition?.();
    if (!recognition?.addEventListener) return;
    const onError = (event: any) => {
      if (!isScribingRef.current) return;
      const message = speechErrorMessage(event?.error || "unknown");
      if (message) stopScribeWithErrorRef.current(message);
    };
    recognition.addEventListener("error", onError);
    return () => recognition.removeEventListener?.("error", onError);
  }, []);
  useEffect(() => {
    if (!micAvailable && isScribingRef.current) stopScribeWithError(speechErrorMessage("not-allowed")!);
  }, [micAvailable]);

  // Stop the scribe mic when leaving this page, and resume it (in the scribe's
  // language) after voice typing in a form field borrowed the speech engine.
  useEffect(() => {
    const unsubscribe = onDictationBusyChange((busy) => {
      if (!isScribingRef.current) return;
      if (busy) return stopListening();
      startListening({ continuous: true, language: scribeLanguageRef.current });
    });
    return () => {
      unsubscribe();
      if (isScribingRef.current) stopListening();
    };
  }, []);


  // No wake word — CRM Agent decides per RULE 1/4 in the backend prompt whether
  // a transcript chunk is a CRM question worth answering. Client-side we only
  // gate on (a) a lightweight local "does this look like a question" check so
  // we don't spam the API on pure statements, and (b) a short cooldown so we
  // don't fire on every recognizer tick.
  const lastScribeCallRef = useRef(0);
  const scribeProcessingRef = useRef(false);
  const scribeProcessedLenRef = useRef(0);
  const SCRIBE_MIN_GAP_MS = 3000;
  // answer_key -> { reply, at } — the same "already answered" ledger the
  // backend keys ALREADY_ANSWERED off of, mirrored here so the client can
  // also refuse to re-display a duplicate even if the model slips (RULE 1's
  // "ek sawaal, ek jawab" is enforced on both sides, not just trusted blindly).
  const scribeAnsweredRef = useRef<Map<string, { reply: string; at: number }>>(new Map());

  // isQuestionLike (lib/meetingScribe.ts) understands the script Chrome
  // returns: Devanagari for hi-IN, Gujarati for gu-IN, plus Roman Hindi/English.

  const speakScribeReply = (text: string) => {
    if (!text || !("speechSynthesis" in window)) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "hi-IN"; // this Scribe persona replies in Hindi only, always (RULE 5)
    const voices = window.speechSynthesis.getVoices();
    const exact = voices.find((v) => v.lang === utterance.lang);
    const partial = voices.find((v) => v.lang?.startsWith("hi"));
    if (exact || partial) utterance.voice = (exact || partial) as SpeechSynthesisVoice;
    window.speechSynthesis.speak(utterance);
  };

  // CRM Agent is always on — no wake word needed. Every fresh, finalized chunk
  // of speech that looks like a question is sent to the backend, which picks
  // the right module first (RULE 1) then decides "a": ans/clarify/none/silent/
  // blocked/no_module itself, after running the RULE 5 data checks.
  const maybeTriggerScribeTurn = async (fullText: string, meeting: any) => {
    if (!meeting || scribeProcessingRef.current) return;
    if (fullText.length <= scribeProcessedLenRef.current) return; // nothing new since last check
    const now = Date.now();
    if (now - lastScribeCallRef.current < SCRIBE_MIN_GAP_MS) return;

    const newChunk = fullText.slice(scribeProcessedLenRef.current);
    if (!isQuestionLike(newChunk)) {
      scribeProcessedLenRef.current = fullText.length; // seen, not a question — don't re-check it
      return;
    }

    lastScribeCallRef.current = now;
    scribeProcessedLenRef.current = fullText.length;
    scribeProcessingRef.current = true;
    setIsScribeThinking(true);
    try {
      const recentTranscript = fullText.split("\n").slice(-15).join("\n");
      const hasExternalParticipant = !!meeting.meeting_type && meeting.meeting_type !== "Internal";
      const turn = await meetingService.scribeTurn(
        meeting._id,
        recentTranscript,
        hasExternalParticipant,
        Array.from(scribeAnsweredRef.current.keys())
      );
      // "a" is one of: ans | clarify | none | silent | blocked | no_module.
      // Only "silent" means nothing to show — everything else carries a reply.
      if (!turn?.a || turn.a === "silent") return;

      // Client-side dedup guard: even if the model slips and answers a key we
      // already have, don't re-display it — unless it's an explicit repeat request.
      if (turn.k && scribeAnsweredRef.current.has(turn.k) && !turn.is_repeat) return;

      // Kept in its own list (shown as "Live CRM Q&A"), NOT in the transcript —
      // the summary must only describe what people discussed. The raw speech
      // chunk that triggered this turn is the "question heard".
      if (scribeMeetingRef.current?._id === meeting._id) {
        setScribeQa([...scribeQaRef.current, { q: newChunk.trim(), a: turn.r || "", key: turn.k || "", at: new Date().toISOString() }]);
      }
      if (turn.k) scribeAnsweredRef.current.set(turn.k, { reply: turn.r, at: Date.now() });
      if (turn.r) speakScribeReply(turn.r);
    } catch (err) {
      // A failed live-answer attempt should never interrupt the meeting itself.
      console.error("CRM Agent Scribe live turn failed:", err);
    } finally {
      scribeProcessingRef.current = false;
      setIsScribeThinking(false);
    }
  };


  const [formData, setFormData] = useState({
    topic: "",
    agenda: "",
    branch: "",
    date: "",
    time: "",
    status: "Scheduled",
    members: [] as string[],
    summary: "",
    meeting_link: "",
    reminder_time: "15",
  });

  const { data: meetings = [], isLoading, isError, error: meetingsError, refetch: refetchMeetings } = useQuery({
    queryKey: ["meetings"],
    queryFn: async () => {
      const res = await meetingService.getMeetings();
      return res || [];
    },
  });

  // Members are picked from actual Staff accounts, fetched dynamically —
  // each entry shows whether it's a regular Staff member or an Admin.
  // /staff/assignable (same list as the task form) needs only a login, so staff
  // without the Staff module permission can pick members too (GET /staff
  // answered them 403 → "No staff found"). Inactive staff are not offered.
  const { data: staffList = [] } = useQuery({
    queryKey: ["staff-for-meetings"],
    queryFn: async () => {
      const res = await staffService.getAssignable();
      return (Array.isArray(res) ? res : []).filter((s: any) => s.active !== false);
    },
    retry: false,
  });

  const toggleMember = (staffId: string) => {
    setFormData((prev) => ({
      ...prev,
      members: prev.members.includes(staffId)
        ? prev.members.filter((id) => id !== staffId)
        : [...prev.members, staffId],
    }));
  };

  // "Filter" button: every meeting is loaded, so the rules (and the date
  // period, by meeting date) run here in the browser before the search.
  const [ruleFilter, setRuleFilter] = useRuleFilter("meetings");
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(ALL_DATES);
  const meetingFilterFields: FilterField[] = useMemo(() => {
    const memberOpts = new Map<string, string>();
    (staffList as any[]).forEach((s: any) => { if (s?._id) memberOpts.set(String(s._id), memberLabel(s) || String(s._id)); });
    (meetings as any[]).forEach((m: any) => (Array.isArray(m.members) ? m.members : []).forEach((x: any) => {
      if (x && typeof x === "object" && x._id && !memberOpts.has(String(x._id))) memberOpts.set(String(x._id), memberLabel(x) || String(x._id));
    }));
    const distinct = (key: string, extra: string[] = []) =>
      Array.from(new Set([...extra, ...(meetings as any[]).map((m: any) => m?.[key]).filter(Boolean)].map(String)))
        .sort((a, b) => a.localeCompare(b))
        .map((v) => ({ value: v, label: v }));
    const yesNo = [{ value: "true", label: "Yes" }, { value: "false", label: "No" }];
    const today = () => companyYmd(new Date());
    const isMine = (m: any) => !!user?._id && (Array.isArray(m.members) ? m.members : []).some((x: any) => String(x?._id ?? x) === String(user._id));
    const fields: FilterField[] = [
      { key: "topic", label: "Topic", type: "text" },
      { key: "agenda", label: "Agenda", type: "text" },
      { key: "date", label: "Meeting Date", type: "date" },
      { key: "time", label: "Time", type: "text" },
      { key: "members", label: "Members", type: "select", options: Array.from(memberOpts, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)) },
      { key: "status", label: "Status", type: "select", options: distinct("status", ["Scheduled", "Completed", "Cancelled"]) },
      { key: "meeting_type", label: "Meeting Type", type: "select", options: distinct("meeting_type", ["Internal"]), get: (m: any) => m.meeting_type || "Internal" },
      ...(canUseBranch ? [{ key: "branch", label: "Branch", type: "text" } as FilterField] : []),
      { key: "summary", label: "Summary", type: "text" },
      { key: "has_link", label: "Has meeting link", type: "select", options: yesNo, get: (m: any) => (m.meeting_link ? "true" : "false") },
      { key: "has_recording", label: "Has recording", type: "select", options: yesNo, get: (m: any) => (Array.isArray(m.recordings) && m.recordings.length ? "true" : "false") },
      { key: "createdAt", label: "Created Date", type: "date" },
      { key: "today", label: "Today", type: "preset", test: (m: any) => !!m.date && companyYmd(m.date) === today() },
      { key: "upcoming", label: "Upcoming", type: "preset", test: (m: any) => !!m.date && companyYmd(m.date) >= today() && (m.status || "Scheduled") === "Scheduled" },
      { key: "mine", label: "My meetings", type: "preset", test: isMine },
      { key: "overdue", label: "Past, still scheduled", type: "preset", test: (m: any) => !!m.date && companyYmd(m.date) < today() && (m.status || "Scheduled") === "Scheduled" },
      { key: "no_summary", label: "No summary yet", type: "preset", test: (m: any) => !m.summary },
    ];
    return fields;
  }, [meetings, staffList, user?._id, canUseBranch]);

  const filteredMeetings = useMemo(() => {
    const q = search.toLowerCase();
    const ruled = applyRuleFilter(meetings as any[], ruleFilter, meetingFilterFields).filter((m: any) => dateFilter.period === "all" || inDateFilter(m.date, dateFilter));
    return ruled.filter((m: any) =>
      !q ||
      m.topic?.toLowerCase().includes(q) ||
      m.agenda?.toLowerCase().includes(q) ||
      m.branch?.toLowerCase().includes(q) ||
      m.summary?.toLowerCase().includes(q) ||
      m.status?.toLowerCase().includes(q) ||
      (Array.isArray(m.members) && m.members.some((member: any) => memberLabel(member)?.toLowerCase().includes(q)))
    );
  }, [meetings, search, ruleFilter, meetingFilterFields, dateFilter]);

  // Table header arrows (?sort=&dir=): every meeting is loaded, so the list is sorted here.
  const tableSort = useTableSort((k) => MEETING_SORT_KEYS.has(k));
  const sortedMeetings = useMemo(
    () => (tableSort.key ? sortRows(filteredMeetings, (m: any) => meetingSortValue(m, tableSort.key as string), tableSort.dir) : filteredMeetings),
    [filteredMeetings, tableSort.key, tableSort.dir],
  );

  // Blocks a second Save before the first request has even started rendering.
  const savingRef = useRef(false);

  const createMutation = useMutation({
    mutationFn: (data: any) => meetingService.createMeeting(data),
    onSettled: () => {
      savingRef.current = false;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      toast({ title: tr("Success"), description: tr("Meeting created successfully") });
      handleCloseModal();
    },
    onError: (err: any) => {
      toast({ title: tr("Error"), description: err.response?.data?.message || err.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => meetingService.updateMeeting(id, data),
    onSettled: () => {
      savingRef.current = false;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      toast({ title: tr("Success"), description: tr("Meeting updated successfully") });
      handleCloseModal();
    },
    onError: (err: any) => {
      toast({ title: tr("Error"), description: err.response?.data?.message || err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => meetingService.deleteMeeting(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      toast({ title: tr("Success"), description: tr("Meeting deleted successfully") });
    },
    onError: (err: any) => {
      toast({ title: tr("Error"), description: err.response?.data?.message || err.message, variant: "destructive" });
    },
  });

  const importMutation = useMutation({
    mutationFn: (rows: any[]) => meetingService.importMeetings(rows),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      const count = data?.count ?? 0;
      const skipped = data?.skipped ?? 0;
      toast({
        title: count === 0 ? "No Meetings Imported" : "Import Successful",
        description: count === 0 ? "No rows had the required Topic and Date columns." : `Imported ${count} meeting(s)${skipped ? `, skipped ${skipped} invalid row(s)` : ""}.`,
        variant: count === 0 ? "destructive" : "default",
      });
    },
    onError: (err: any) => {
      toast({ title: tr("Import Failed"), description: err.response?.data?.message || err.message, variant: "destructive" });
    },
  });

  const handleImportData = (rows: Record<string, any>[]) => {
    importMutation.mutate(rows as any);
  };

  const handleInputChange = (e: any) => {
    const { id, value } = e.target;
    setFormData((prev) => ({ ...prev, [id]: value }));
  };

  const handleSelectChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingMeeting(null);
    setFormData({
      topic: "",
      agenda: "",
      branch: "",
      date: "",
      time: "",
      status: "Scheduled",
      members: [],
      summary: "",
      meeting_link: "",
      reminder_time: "15",
    });
  };

  const handleEdit = (meeting: any) => {
    setEditingMeeting(meeting);
    setFormData({
      topic: meeting.topic || "",
      agenda: meeting.agenda || "",
      branch: meeting.branch || "",
      date: meeting.date ? new Date(meeting.date).toISOString().split('T')[0] : "",
      time: meeting.time || "",
      status: meeting.status || "Scheduled",
      members: Array.isArray(meeting.members)
        ? meeting.members.map((m: any) => (typeof m === "string" ? m : m._id)).filter(Boolean)
        : [],
      summary: meeting.summary || "",
      meeting_link: meeting.meeting_link || "",
      reminder_time: meeting.reminder_time?.toString() || "15",
    });
    setIsModalOpen(true);
  };

  const handleDelete = (id: string) => {
    if (window.confirm("Are you sure you want to delete this meeting?")) {
      deleteMutation.mutate(id);
    }
  };

  const openGoogleMeet = (link: string) => {
    if (!link) return;
    const width = 1100;
    const height = 750;
    const left = window.screen.width / 2 - width / 2;
    const top = window.screen.height / 2 - height / 2;
    
    // Opens Google Meet in a dedicated, app-like popup window
    window.open(
      link,
      "GoogleMeetApp",
      `width=${width},height=${height},top=${top},left=${left},menubar=no,toolbar=no,location=no,status=no,resizable=yes,scrollbars=yes`
    );
  };

  const handleSave = () => {
    if (!formData.topic.trim() || !formData.date) {
      toast({ title: tr("Validation Error"), description: tr("Topic and Date are required"), variant: "destructive" });
      return;
    }
    
    const meetingLink = (formData.meeting_link || "").trim();
    if (!meetingLink) {
      toast({ title: tr("Validation Error"), description: tr("Please provide a Google Meet link"), variant: "destructive" });
      return;
    }
    // The link is opened in a popup window, so it must be a real web address.
    if (!/^https?:\/\/[^\s/$.?#][^\s]*$/i.test(meetingLink)) {
      toast({ title: tr("Validation Error"), description: tr("Google Meet link must start with http:// or https://"), variant: "destructive" });
      return;
    }

    // A fast double-click must not create the meeting twice.
    if (savingRef.current || createMutation.isPending || updateMutation.isPending) return;
    savingRef.current = true;

    const payload = {
      ...formData,
      topic: formData.topic.trim(),
      meeting_link: meetingLink,
      reminder_time: parseInt(formData.reminder_time, 10) || 15,
    };

    if (editingMeeting) {
      updateMutation.mutate({ id: editingMeeting._id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  // ---- Live speech -> transcript ----
  // finalTranscript keeps growing while the mic runs; only the part not taken
  // yet is appended. (Calling resetTranscript after every phrase aborted the
  // recognizer mid-sentence and dropped words.)
  const consumedFinalRef = useRef(0);
  // After Stop the browser still delivers the last phrase as "final" for a
  // moment: accept it for STOP_GRACE_MS, and if it never comes keep the
  // half-finished (interim) words instead of dropping them.
  const STOP_GRACE_MS = 1500;
  const stopGraceUntilRef = useRef(0);
  const pendingInterimRef = useRef("");
  const graceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const appendSpeech = (text: string) => {
    const clean = text.trim();
    if (clean) setScribeText((prev) => (prev ? `${prev}\n${clean}` : clean));
  };

  useEffect(() => {
    if (!finalTranscript) {
      consumedFinalRef.current = 0;
      return;
    }
    if (finalTranscript.length < consumedFinalRef.current) consumedFinalRef.current = 0; // transcript was reset
    const fresh = finalTranscript.slice(consumedFinalRef.current);
    consumedFinalRef.current = finalTranscript.length;
    const capturing = isScribingRef.current || Date.now() < stopGraceUntilRef.current;
    if (!capturing || !scribeMeetingRef.current || !fresh.trim()) return;
    pendingInterimRef.current = ""; // the last phrase arrived as final
    appendSpeech(fresh);
  }, [finalTranscript]);

  const flushPendingInterim = () => {
    if (graceTimerRef.current) {
      clearTimeout(graceTimerRef.current);
      graceTimerRef.current = null;
    }
    stopGraceUntilRef.current = 0;
    const pending = pendingInterimRef.current;
    pendingInterimRef.current = "";
    if (pending && scribeMeetingRef.current) appendSpeech(pending);
  };

  /** Stops live speech-to-text. `immediate` keeps the unfinished words right away (used on close / summarize). */
  const stopScribe = ({ saveAfter = false, immediate = false } = {}) => {
    const wasScribing = isScribingRef.current;
    isScribingRef.current = false;
    setIsScribing(false);
    if (wasScribing) {
      pendingInterimRef.current = interimRef.current.trim();
      stopListening();
    }
    if (immediate) {
      flushPendingInterim();
      if (saveAfter) saveScribeNow();
      return;
    }
    stopGraceUntilRef.current = Date.now() + STOP_GRACE_MS;
    if (graceTimerRef.current) clearTimeout(graceTimerRef.current);
    graceTimerRef.current = setTimeout(() => {
      graceTimerRef.current = null;
      flushPendingInterim();
      if (saveAfter) saveScribeNowRef.current();
    }, STOP_GRACE_MS);
  };

  /** Starts live speech-to-text; false (with an error shown) when the browser / mic can't. */
  const startScribe = (lang: string) => {
    flushPendingInterim(); // a resume never drops the words from the last stop
    if (!browserSupportsSpeechRecognition) {
      setScribeError("Live speech-to-text needs Google Chrome or Microsoft Edge. You can still type notes, or record the meeting and press Transcribe.");
      return false;
    }
    if (!micAvailable) {
      setScribeError(speechErrorMessage("not-allowed"));
      return false;
    }
    setScribeError(null);
    resetSpeechTranscript();
    consumedFinalRef.current = 0;
    isScribingRef.current = true;
    setIsScribing(true);
    startListening({ continuous: true, language: lang });
    // If the mic never really starts, say so instead of showing "Listening…".
    setTimeout(() => {
      if (isScribingRef.current && !speechListeningRef.current) {
        stopScribeWithErrorRef.current("The microphone did not start. Allow microphone access for this site and close other apps/tabs using the mic, then press Start again.");
      }
    }, 5000);
    return true;
  };

  useEffect(() => () => {
    if (graceTimerRef.current) clearTimeout(graceTimerRef.current);
  }, []);

  // Fires on every scribeText change (new speech appended) while actively
  // listening — maybeTriggerScribeTurn itself decides whether that actually
  // warrants calling the AI (new content + rate limit; the model itself
  // decides answer vs. stay_silent, there's no wake word gate anymore).
  useEffect(() => {
    if (isScribing && scribeMeeting) {
      maybeTriggerScribeTurn(scribeText, scribeMeeting);
    }
  }, [scribeText]);

  // ---- Recording -> transcript (server-side, every participant) ----
  const TRANSCRIBE_POLL_MS = 4000;
  const transcriptionWaitersRef = useRef<Map<string, Promise<boolean>>>(new Map());

  const mergeRecordingTranscript = (meetingId: string, rec: any, force = false) => {
    if (scribeMeetingRef.current?._id !== meetingId) return;
    const t = rec?.transcription;
    if (!t?.text) return;
    const local = scribeTextRef.current;
    if (!force && local.includes(t.text)) return;
    const section = `${t.label || "—— Recording transcript (all participants) ——"}\n${t.text}`;
    setScribeText(t.mode === "replace" ? section : local.trim() ? `${local}\n\n${section}` : section);
    // Recording text is not live speech — don't send it to the live Q&A.
    scribeProcessedLenRef.current = scribeTextRef.current.length;
  };

  // Polls the meeting until the recording's transcription is done or failed.
  // Stops when the dialog closes — the server still finishes and saves it.
  const waitForTranscription = (meetingId: string, recordingId: string): Promise<boolean> => {
    const existing = transcriptionWaitersRef.current.get(recordingId);
    if (existing) return existing;
    const run = (async () => {
      const deadline = Date.now() + 15 * 60 * 1000;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, TRANSCRIBE_POLL_MS));
        if (scribeMeetingRef.current?._id !== meetingId) return false;
        let fresh: any;
        try {
          fresh = await meetingService.getMeeting(meetingId);
        } catch {
          continue;
        }
        const rec = fresh?.recordings?.find((r: any) => r._id === recordingId);
        const status = rec?.transcription?.status;
        if (status === "processing") continue;
        if (scribeMeetingRef.current?._id === meetingId) setScribeMeeting(fresh);
        if (status === "done") {
          mergeRecordingTranscript(meetingId, rec);
          toast({ title: tr("Recording transcribed"), description: tr("What every participant said was added to the transcript.") });
          return true;
        }
        toast({ title: tr("Recording not transcribed"), description: rec?.transcription?.error || "The recording could not be transcribed.", variant: "destructive" });
        return false;
      }
      return false;
    })().finally(() => transcriptionWaitersRef.current.delete(recordingId));
    transcriptionWaitersRef.current.set(recordingId, run);
    return run;
  };

  const startRecordingTranscription = async (meeting: any, recordingId: string, mode: "append" | "replace"): Promise<boolean> => {
    await saveScribeNow(); // the server adds the text to the SAVED transcript
    try {
      const res = await meetingService.transcribeRecording(meeting._id, recordingId, { mode, language: scribeLanguageRef.current });
      if (res?.status === "done" && res.meeting) {
        if (scribeMeetingRef.current?._id === meeting._id) setScribeMeeting(res.meeting);
        mergeRecordingTranscript(meeting._id, res.meeting.recordings?.find((r: any) => r._id === recordingId), mode === "replace");
        return true;
      }
      if (scribeMeetingRef.current?._id === meeting._id) {
        setScribeMeeting((prev: any) =>
          prev && {
            ...prev,
            recordings: (prev.recordings || []).map((r: any) => (r._id === recordingId ? { ...r, transcription: { ...(r.transcription || {}), status: "processing" } } : r)),
          },
        );
      }
      toast({ title: tr("Transcribing the recording…"), description: tr("Long meetings take a few minutes. The text is added to the transcript when ready.") });
      return await waitForTranscription(meeting._id, recordingId);
    } catch (err: any) {
      if (err?.response?.data?.status === "processing") return waitForTranscription(meeting._id, recordingId);
      toast({ title: tr("Could not transcribe the recording"), description: err?.response?.data?.message || err?.message, variant: "destructive" });
      return false;
    }
  };

  const handleTranscribeClick = (meeting: any, rec: any) => {
    let mode: "append" | "replace" = "append";
    if (scribeTextRef.current.trim()) {
      const append = window.confirm(
        "Add the recording's transcript (every participant) to the END of the current transcript?\n\nOK = add at the end · Cancel = other options",
      );
      if (!append) {
        if (!window.confirm("Replace the current transcript with the recording's transcript?\n\nThe text now in the transcript box will be removed.")) return;
        mode = "replace";
      }
    }
    startRecordingTranscription(meeting, rec._id, mode);
  };

  // ---- Open / close the Scribe dialog ----
  // Re-opening shows the saved transcript; the list may be older than the
  // last autosave, so the latest copy is fetched too (and merged with anything
  // heard since the dialog opened).
  const refreshScribeMeeting = async (id: string, openedText: string, openedQaLen: number) => {
    let fresh: any;
    try {
      fresh = await meetingService.getMeeting(id);
    } catch {
      return;
    }
    if (!fresh || scribeMeetingRef.current?._id !== id) return;
    setScribeMeeting(fresh);
    const savedText = typeof fresh.transcript === "string" ? fresh.transcript : openedText;
    const local = scribeTextRef.current;
    if (savedText !== openedText && local.startsWith(openedText)) {
      setScribeText(savedText + local.slice(openedText.length));
      scribeProcessedLenRef.current += savedText.length - openedText.length;
      lastSavedRef.current = { ...lastSavedRef.current, text: savedText };
    }
    if (Array.isArray(fresh.scribe_qa) && scribeQaRef.current.length === openedQaLen && fresh.scribe_qa.length !== openedQaLen) {
      setScribeQa(fresh.scribe_qa);
      lastSavedRef.current = { ...lastSavedRef.current, qaLen: fresh.scribe_qa.length };
    }
    for (const rec of fresh.recordings || []) {
      if (rec.transcription?.status === "processing") waitForTranscription(id, rec._id);
    }
  };

  const openScribe = (meeting: any, { autoStart = false } = {}) => {
    const text = typeof meeting.transcript === "string" ? meeting.transcript : "";
    const qa: ScribeQaEntry[] = Array.isArray(meeting.scribe_qa) ? meeting.scribe_qa : [];
    const lang = SCRIBE_LANGUAGES.some((l) => l.value === meeting.scribe_language) ? meeting.scribe_language : scribeLanguageRef.current;
    scribeMeetingRef.current = meeting;
    setScribeMeeting(meeting);
    setScribeText(text);
    setScribeQa(qa);
    setScribeLanguage(lang);
    scribeLanguageRef.current = lang;
    markScribeSaved();
    setSaveState({ status: "idle" });
    setScribeError(null);
    setSummarizeStage("");
    lastScribeCallRef.current = 0;
    scribeProcessedLenRef.current = text.length; // only NEW speech goes to the live Q&A
    scribeAnsweredRef.current = new Map(qa.filter((e) => e.key).map((e) => [e.key as string, { reply: e.a, at: Date.now() }]));
    if (autoStart && startScribe(lang)) {
      toast({
        title: `${aiAgentName} Scribe Active`,
        description: `Listening in ${scribeLanguageLabel(lang)} — change the language in the Scribe window if needed. CRM questions are answered automatically.`,
      });
    }
    refreshScribeMeeting(meeting._id, text, qa.length);
  };

  const handleStartScribe = (meeting: any) => openScribe(meeting);

  // CRM Agent Scribe starts automatically the moment the user joins the meeting —
  // nobody has to remember to click "AI Scribe" separately.
  const handleJoinAndScribe = (meeting: any) => {
    openGoogleMeet(meeting.meeting_link || "https://meet.google.com/new");
    openScribe(meeting, { autoStart: true });
  };

  // X / Esc / outside click / Close: keep the last words, stop the mic, save,
  // and only then close — if saving fails, ask before losing anything.
  const closingRef = useRef(false);
  const closeScribe = async () => {
    const meeting = scribeMeetingRef.current;
    if (!meeting || closingRef.current) return;
    closingRef.current = true;
    try {
      if (isScribingRef.current) stopScribe({ immediate: true });
      else flushPendingInterim();
      if (captureRef.current) handleStopAndUploadRecording(meeting);
      const saved = await saveScribeNow();
      if (!saved && !window.confirm("The transcript could not be saved. Close anyway? Unsaved text will be lost.\n\nCancel = keep this window open and try again.")) return;
      setRecordingUrls({});
      scribeMeetingRef.current = null;
      setScribeMeeting(null);
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
    } finally {
      closingRef.current = false;
    }
  };

  // Manually test a single line without a live meeting — always returns a
  // verdict + reason (no "stay_silent" in diagnostic mode), so you can see
  // exactly why CRM Agent would or wouldn't answer a given sentence.
  const handleRunDiagnostic = async () => {
    if (!scribeMeeting || !diagnosticInput.trim()) return;
    setIsDiagnosing(true);
    setDiagnosticResult(null);
    try {
      const result = await meetingService.scribeDiagnostic(
        scribeMeeting._id,
        diagnosticInput,
        Array.from(scribeAnsweredRef.current.keys())
      );
      setDiagnosticResult(result);
    } catch (err: any) {
      toast({ title: tr("Diagnostic failed"), description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setIsDiagnosing(false);
    }
  };

  const toggleScribeRecording = () => {
    if (isScribing) {
      stopScribe({ saveAfter: true });
      toast({ title: tr("AI Scribe Paused"), description: tr("Stopped recording meeting speech. The transcript is being saved.") });
    } else if (startScribe(scribeLanguage)) {
      toast({ title: tr("AI Scribe Recording"), description: `Listening in ${scribeLanguageLabel(scribeLanguage)}…` });
    }
  };

  // The language can be changed at any time — while listening, the mic is
  // restarted in the new language (the text heard so far is kept).
  const handleScribeLanguageChange = (value: string) => {
    setScribeLanguage(value);
    scribeLanguageRef.current = value;
    rememberScribeLanguage(value);
    // The library stops (keeping the last phrase) and restarts in the new language.
    if (isScribingRef.current) startListening({ continuous: true, language: value });
  };

  // Captures the SHARED TAB itself (audio + optionally video), not just the
  // speech-to-text transcript above — so the organizer can play the meeting
  // back later, not just read a summary. Requires an explicit per-meeting
  // consent confirmation first (recorded server-side for audit), then asks
  // the browser to share a tab/screen — this permission prompt cannot be
  // skipped or automated, it's a browser security requirement.
  const handleStartMediaRecording = async (meeting: any) => {
    const confirmed = window.confirm(
      `This will record ${recordVideo ? "audio and video" : "audio"} of the shared tab for this meeting.\n\n` +
      `Have you informed the other participants that this meeting is being recorded?\n\n` +
      `Click OK to confirm and start recording, or Cancel to skip recording.`
    );
    if (!confirmed) return;

    try {
      await meetingService.setRecordingConsent(meeting._id, true);
    } catch (err: any) {
      toast({ title: tr("Could not save consent"), description: err.response?.data?.message || err.message, variant: "destructive" });
      return;
    }

    try {
      // Tab audio (other participants) + your microphone, mixed (lib/meetingRecorder.ts).
      const capture = await startMeetingCapture(recordVideo);
      captureRef.current = capture;
      setIsCapturingMedia(true);

      if (capture.warnings.includes("no-tab-audio")) {
        toast({
          title: tr("Only your microphone is being recorded"),
          description: tr("To include the other participants, stop and share the Google Meet tab (Chrome Tab) with “Share tab audio” ticked."),
        });
      } else if (capture.warnings.includes("no-mic")) {
        toast({ title: tr("Your own voice is not in the recording"), description: tr("Microphone access was blocked — only the other participants are recorded.") });
      } else {
        toast({ title: tr("Recording started"), description: `Capturing ${recordVideo ? "audio + video" : "audio"}: the meeting tab and your microphone.` });
      }

      // The browser's own "Stop sharing" control ends the share directly —
      // still finalize and upload instead of leaving a recorder stuck.
      capture.onShareEnded(() => handleStopAndUploadRecording(meeting));
    } catch (err: any) {
      const noAudio = err instanceof NoMeetingAudioError;
      toast({
        title: noAudio ? "No audio to record" : "Recording not started",
        description: noAudio ? err.message : err.message || "Screen/tab share permission was not granted.",
        variant: "destructive",
      });
    }
  };

  // Returns the started transcription of the new recording (as { transcription })
  // so Summarize can wait for it; null when nothing was uploaded.
  const handleStopAndUploadRecording = async (meeting: any): Promise<{ transcription: Promise<boolean> } | null> => {
    const capture = captureRef.current;
    if (!capture) return null;
    captureRef.current = null;
    const blob = await capture.stop();
    setIsCapturingMedia(false);
    if (!blob) return null;

    const fileName = `meeting-${meeting._id}-${Date.now()}.webm`;
    setIsUploadingRecording(true);
    try {
      const durationSeconds = Math.round((Date.now() - capture.startedAt) / 1000);
      const type = capture.video && capture.mimeType.startsWith("video") ? "video" : "audio";
      const formData = new FormData();
      formData.append("file", blob, fileName);
      formData.append("type", type);
      formData.append("duration_seconds", String(durationSeconds));

      const updated = await meetingService.uploadRecording(meeting._id, formData);
      // The dialog may have been closed while uploading — don't reopen it.
      if (scribeMeetingRef.current?._id === meeting._id) setScribeMeeting(updated);
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      toast({ title: tr("Recording saved"), description: tr("Uploaded and stored securely — now turning it into text so every participant is in the transcript.") });
      // The newest recording is the one just uploaded: transcribe it (added to the end of the transcript).
      const recs = Array.isArray(updated?.recordings) ? updated.recordings : [];
      const newest = recs[recs.length - 1];
      return newest?._id ? { transcription: startRecordingTranscription(meeting, newest._id, "append") } : null;
    } catch (err: any) {
      // Never lose the meeting: save the file to this computer instead.
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      toast({
        title: tr("Upload failed — recording downloaded instead"),
        description: `${err.response?.data?.message || err.message}. The file “${fileName}” was saved to your Downloads so the meeting is not lost.`,
        variant: "destructive",
      });
      return null;
    } finally {
      setIsUploadingRecording(false);
    }
  };

  const handlePlayRecording = async (meeting: any, recordingId: string) => {
    if (recordingUrls[recordingId]) return; // already fetched this dialog session
    setLoadingRecordingId(recordingId);
    try {
      const { url } = await meetingService.getRecordingUrl(meeting._id, recordingId);
      setRecordingUrls((prev) => ({ ...prev, [recordingId]: url }));
    } catch (err: any) {
      toast({ title: tr("Could not load recording"), description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setLoadingRecordingId(null);
    }
  };

  const handleDeleteRecording = async (meeting: any, recordingId: string) => {
    if (!window.confirm("Delete this recording permanently? This cannot be undone.")) return;
    setLoadingRecordingId(recordingId);
    try {
      const updated = await meetingService.deleteRecording(meeting._id, recordingId);
      setScribeMeeting(updated);
      setRecordingUrls((prev) => {
        const next = { ...prev };
        delete next[recordingId];
        return next;
      });
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      toast({ title: tr("Recording deleted") });
    } catch (err: any) {
      toast({ title: tr("Could not delete recording"), description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setLoadingRecordingId(null);
    }
  };

  // Summarize: keep the last words, save + transcribe a running recording
  // first (so every participant is in it), then summarize in the chosen
  // language. The dialog stays open to show the result; a failure shows
  // only an error (the old summary stays as it was on the server).
  const handleSummarizeScribe = async () => {
    const meeting = scribeMeetingRef.current;
    if (!meeting || isSummarizing) return;
    if (!scribeTextRef.current.trim() && !captureRef.current) {
      toast({ title: tr("No Transcript"), description: tr("Please record or type meeting notes first."), variant: "destructive" });
      return;
    }
    setIsSummarizing(true);
    try {
      if (isScribingRef.current) stopScribe({ immediate: true });
      if (captureRef.current) {
        setSummarizeStage("Saving the recording…");
        const upload = await handleStopAndUploadRecording(meeting);
        if (upload) {
          setSummarizeStage("Transcribing the recording…");
          // Wait at most 5 minutes; a slower transcript is still added to the meeting later.
          const ok = await Promise.race([upload.transcription, new Promise<boolean>((r) => setTimeout(() => r(false), 5 * 60 * 1000))]);
          if (!ok) toast({ title: tr("Summarizing without the recording"), description: tr("The recording could not be turned into text in time — the summary uses the live transcript.") });
        }
      }
      if (!scribeTextRef.current.trim()) {
        toast({ title: tr("No Transcript"), description: tr("Nothing was heard or typed for this meeting yet."), variant: "destructive" });
        return;
      }
      setSummarizeStage("AI summarizing…");
      const updated = await meetingService.summarizeMeeting(meeting._id, scribeTextRef.current, scribeLanguageRef.current);
      if (!updated || !String(updated.summary || "").trim()) throw new Error("The AI returned no summary. The previous summary was kept.");
      markScribeSaved();
      if (scribeMeetingRef.current?._id === meeting._id) setScribeMeeting(updated);
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      toast({ title: tr("AI Scribe Complete!"), description: tr("Summary saved — see Meeting Summary in this window.") });
    } catch (err: any) {
      toast({ title: tr("Summarization Error"), description: err?.response?.data?.message || err?.message, variant: "destructive" });
    } finally {
      setIsSummarizing(false);
      setSummarizeStage("");
    }
  };

  return (

    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col">
            <h1 className="text-2xl font-bold">{tr("Meetings")}</h1>
            <p className="text-sm text-muted-foreground">{tr("Manage your team and client meetings")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ExportButton
              data={sortedMeetings}
              filename="meetings"
              columns={[
                { header: "Topic", key: "topic" },
                { header: "Date", key: "date" },
                { header: "Time", key: "time" },
                { header: "Members", key: (m) => Array.isArray(m.members) ? m.members.map(memberLabel).join(", ") : m.members },
                { header: "Status", key: "status" },
                { header: "Agenda", key: "agenda" },
                { header: "Summary", key: "summary" }
              ]}
            />
            {canCreate && (
              <ImportDialog
                title="Import Meetings"
                triggerLabel="Import"
                columns={MEETING_IMPORT_COLUMNS}
                onData={handleImportData}
                loading={importMutation.isPending}
                templateFilename="meetings_sample_import.xlsx"
                sheetName="Meetings"
                mappingNote="Members: staff emails or full names, comma-separated. Date as YYYY-MM-DD, Time as HH:MM."
              />
            )}
            <Dialog open={isModalOpen} onOpenChange={(open) => (open ? setIsModalOpen(true) : handleCloseModal())}>
              {canCreate && (
                <DialogTrigger asChild>
                  <Button onClick={() => setEditingMeeting(null)} className="rounded-xl font-black gap-2 shadow-lg shadow-primary/20 px-6 h-11 uppercase text-xs tracking-widest">
                    <Plus className="mr-2 h-4 w-4" />
                    {tr("New Meeting")}
                  </Button>
                </DialogTrigger>
              )}
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>{editingMeeting ? "Edit Meeting" : "Schedule New Meeting"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="topic" className="text-xs font-bold uppercase tracking-wider">{tr("Topic")} <span className="text-red-500">*</span></Label>
                  <Input id="topic" value={formData.topic} onChange={handleInputChange} placeholder={tr("E.g. Weekly Sync")} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="date" className="text-xs font-bold uppercase tracking-wider">{tr("Date")} <span className="text-red-500">*</span></Label>
                    <Input id="date" type="date" value={formData.date} onChange={handleInputChange} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="time" className="text-xs font-bold uppercase tracking-wider">{tr("Time")}</Label>
                    <Input id="time" type="time" value={formData.time} onChange={handleInputChange} />
                  </div>
                </div>
                {canUseBranch && (
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-wider">{tr("Branch")}</Label>
                    <Select value={formData.branch || "none"} onValueChange={(v) => handleSelectChange('branch', v === "none" ? "" : v)}>
                      <SelectTrigger>
                        <SelectValue placeholder={tr("Select Branch")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{tr("Select Branch")}</SelectItem>
                        {branches.map((b) => (
                          <SelectItem key={b._id} value={b.name}>{b.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase tracking-wider">{tr("Members")}</Label>
                  <div className="max-h-40 overflow-y-auto border rounded-lg divide-y">
                    {staffList.length === 0 ? (
                      <div className="p-3 text-xs text-muted-foreground">{tr("No staff found.")}</div>
                    ) : (
                      staffList.map((s: any) => (
                        <label key={s._id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50">
                          <Checkbox
                            checked={formData.members.includes(s._id)}
                            onCheckedChange={() => toggleMember(s._id)}
                          />
                          <span className="flex-1">{s.firstname} {s.lastname}</span>
                          <Badge variant={s.is_superadmin || s.admin ? "default" : "secondary"} className="text-[10px] uppercase">
                            {s.is_superadmin || s.admin ? "Admin" : "Staff"}
                          </Badge>
                        </label>
                      ))
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="status" className="text-xs font-bold uppercase tracking-wider">{tr("Status")}</Label>
                    <Select value={formData.status} onValueChange={(v) => handleSelectChange('status', v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Scheduled">{tr("Scheduled")}</SelectItem>
                        <SelectItem value="Completed">{tr("Completed")}</SelectItem>
                        <SelectItem value="Cancelled">{tr("Cancelled")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="reminder_time" className="text-xs font-bold uppercase tracking-wider">{tr("Reminder Alert")}</Label>
                    <Select value={formData.reminder_time} onValueChange={(v) => handleSelectChange('reminder_time', v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">{tr("At time of meeting")}</SelectItem>
                        <SelectItem value="5">{tr("5 minutes before")}</SelectItem>
                        <SelectItem value="10">{tr("10 minutes before")}</SelectItem>
                        <SelectItem value="15">{tr("15 minutes before")}</SelectItem>
                        <SelectItem value="30">{tr("30 minutes before")}</SelectItem>
                        <SelectItem value="60">{tr("1 hour before")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                
                <div className="space-y-2 p-4 bg-blue-50/50 border border-blue-100 rounded-xl">
                  <Label htmlFor="meeting_link" className="text-xs font-bold uppercase tracking-wider text-blue-700">{tr("Google Meet Link")} <span className="text-red-500">*</span></Label>
                  <Input id="meeting_link" value={formData.meeting_link} onChange={handleInputChange} placeholder="https://meet.google.com/xxx-xxxx-xxx" className="bg-white" />
                  <p className="text-[10px] text-blue-600/80 font-semibold mt-1">
                    {tr("Go to")} <a href="https://meet.google.com/new" target="_blank" rel="noopener noreferrer" className="underline">{tr("meet.google.com/new")}</a> {tr("to create a real meeting, then paste its link here.")}
                  </p>
                </div>
                

                <div className="space-y-2">
                  <Label htmlFor="agenda" className="text-xs font-bold uppercase tracking-wider">{tr("Agenda")}</Label>
                  <Textarea id="agenda" value={formData.agenda} onChange={handleInputChange} placeholder={tr("What will be discussed?")} className="min-h-[80px]" />
                </div>
                {editingMeeting && (
                  <div className="space-y-2">
                    <Label htmlFor="summary" className="text-xs font-bold uppercase tracking-wider">{tr("Live Summary")}</Label>
                    <Textarea id="summary" value={formData.summary} onChange={handleInputChange} placeholder={tr("Meeting notes and outcome...")} className="min-h-[80px] border-primary/20 bg-primary/5 focus-visible:ring-primary/20" />
                  </div>
                )}
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline" onClick={handleCloseModal}>{tr("Cancel")}</Button>
                </DialogClose>
                <Button onClick={handleSave} disabled={createMutation.isPending || updateMutation.isPending}>
                  {editingMeeting ? "Update" : "Save"}
                </Button>
              </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div className="p-4 border-b bg-slate-50/50 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 w-full max-w-md">
              <RuleFilter
                moduleKey="meetings"
                fields={meetingFilterFields}
                value={ruleFilter}
                onChange={setRuleFilter}
                dateFilter={{ value: dateFilter, onChange: setDateFilter, field: "Meeting date" }}
              />
              <div className="relative w-full max-w-sm">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder={tr("Search meetings...")}
                  className="pl-9 h-9 w-full text-sm bg-white"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead {...tableSort.headProps("topic")}>{tr("Topic")}</TableHead>
                    <TableHead {...tableSort.headProps("datetime")}>{tr("Date & Time")}</TableHead>
                    <TableHead {...tableSort.headProps("members")}>{tr("Members")}</TableHead>
                    <TableHead {...tableSort.headProps("status")}>{tr("Status")}</TableHead>
                    <TableHead>{tr("Summary")}</TableHead>
                    <TableHead className="text-right sticky right-0 bg-card z-10">{tr("Actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                      <TableRow key={i}>
                        <TableCell colSpan={6}><Skeleton className="h-12 w-full" /></TableCell>
                      </TableRow>
                    ))
                  ) : isError ? (
                    // A failed load is not "no meetings" — say so, and offer a retry.
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8">
                        <p className="text-sm text-destructive font-medium">
                          {tr("Could not load meetings")}{(meetingsError as any)?.message ? `: ${(meetingsError as any).message}` : "."}
                        </p>
                        <Button variant="outline" size="sm" className="mt-3" onClick={() => refetchMeetings()}>
                          {tr("Try again")}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ) : filteredMeetings.length === 0 ? (
                    <TableEmpty colSpan={6}>{tr("No meetings found.")}</TableEmpty>
                  ) : (
                    sortedMeetings.map((meeting: any) => (
                      <TableRow key={meeting._id}>
                        <TableCell>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold">{meeting.topic}</span>
                            {canUseBranch && meeting.branch && (
                              <Badge variant="outline" className="text-[10px] font-semibold text-slate-600 border-slate-300">
                                {meeting.branch}
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground line-clamp-1">{meeting.agenda}</div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5 font-medium">
                            <Calendar className="h-3.5 w-3.5 text-blue-500" />
                            {meeting.date ? formatDate(meeting.date) : "N/A"}
                          </div>
                          {meeting.time && (
                            <div className="flex items-center gap-1.5 text-muted-foreground text-xs mt-1">
                              <Clock className="h-3 w-3" />
                              {meeting.time}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Users className="h-4 w-4 text-slate-400" />
                            <span>{meeting.members && meeting.members.length > 0 ? meeting.members.map(memberLabel).join(", ") : "None"}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={meeting.status === 'Completed' ? 'default' : meeting.status === 'Cancelled' ? 'destructive' : 'secondary'} className="font-bold uppercase text-[10px]">
                            {meeting.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs text-slate-600 line-clamp-2 max-w-xs italic">
                            {meeting.summary || <span className="text-slate-400">{tr("No summary yet")}</span>}
                          </div>
                        </TableCell>
                        <TableCell className="text-right sticky right-0 bg-card z-10">
                          <div className="flex items-center justify-end gap-2">
                            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-green-600 border-green-200 hover:bg-green-50" onClick={() => handleJoinAndScribe(meeting)}>
                              <Video className="h-3.5 w-3.5" />
                              {tr("Join Meet")}
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 gap-1 text-purple-600 border-purple-200 hover:bg-purple-50 font-bold text-xs"
                              onClick={() => handleStartScribe(meeting)}
                              title="AI Meeting Scribe"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              {tr("AI Scribe")}
                            </Button>
                            
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-500 hover:bg-slate-100" onClick={() => {
                              const link = meeting.meeting_link || "";
                              if (link) {
                                navigator.clipboard.writeText(link);
                                toast({ title: tr("Copied!"), description: tr("Meeting link copied to clipboard.") });
                              } else {
                                toast({ title: tr("Error"), description: tr("No link available to copy."), variant: "destructive" });
                              }
                            }} title="Copy Link">
                              <Copy className="h-4 w-4" />
                            </Button>
                            {canEdit && (
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-600 hover:bg-slate-100" onClick={() => handleEdit(meeting)} title="Edit">
                                <Edit className="h-4 w-4" />
                              </Button>
                            )}
                            {canDelete && (
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-red-600 hover:bg-red-50" onClick={() => handleDelete(meeting._id)} title="Delete">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
        <Dialog open={!!scribeMeeting} onOpenChange={(open) => {
          if (!open) closeScribe();
        }}>
          <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-purple-700">
                <Sparkles className="h-5 w-5 shrink-0" />
                <span className="truncate">{tr("AI Meeting Scribe —")} {scribeMeeting?.topic}</span>
              </DialogTitle>
              <DialogDescription>
                {tr("Live")} {scribeLanguageLabel(scribeLanguage)} {tr("transcript for this meeting (saved automatically) and the")} {aiAgentName} Q&amp;A log — listening starts automatically on Join Meet.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-3">
              <div className="flex items-center justify-between gap-3 flex-wrap p-3 bg-purple-50/70 border border-purple-200 rounded-xl">
                <div className="flex items-center gap-3">
                  {(() => {
                    const live = isScribing && speechListening && micAvailable;
                    return (
                      <>
                        <div className={`h-3 w-3 rounded-full ${live ? "bg-red-500 animate-pulse" : isScribing ? "bg-amber-400" : "bg-gray-400"}`} />
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-purple-900 flex items-center gap-1.5" data-testid="scribe-status">
                            {live ? "Listening…" : isScribing ? "Starting microphone…" : "Not listening"}
                            {isScribeThinking && <span className="text-purple-500 normal-case font-semibold animate-pulse">{aiAgentName} {tr("is answering…")}</span>}
                          </p>
                          <p className="text-xs text-purple-700/80">
                            {live
                              ? `Hearing your microphone in ${scribeLanguageLabel(scribeLanguage)}. Other participants are added from the meeting recording.`
                              : "Press Start Listening to turn your speech into text, or type notes below."}
                          </p>
                        </div>
                      </>
                    );
                  })()}
                </div>
                <div className="flex items-center gap-2">
                  <Select value={scribeLanguage} onValueChange={handleScribeLanguageChange}>
                    <SelectTrigger className="h-9 w-[130px] text-xs bg-white" aria-label={tr("Scribe language")}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {SCRIBE_LANGUAGES.map((l) => (
                        <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant={isScribing ? "destructive" : "default"}
                    size="sm"
                    className={`rounded-xl font-bold text-xs gap-1.5 ${!isScribing && "bg-purple-600 hover:bg-purple-700 text-white"}`}
                    onClick={toggleScribeRecording}
                  >
                    {isScribing ? <StopCircle className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    {isScribing ? "Stop Listening" : "Start Listening"}
                  </Button>
                </div>
              </div>

              {scribeError && (
                <div role="alert" className="p-3 text-xs rounded-xl border border-red-200 bg-red-50 text-red-700">
                  {scribeError}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="scribe-transcript" className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {tr("Live Meeting Transcript / Notes")}
                  </Label>
                  <span className="text-[11px] text-muted-foreground" data-testid="scribe-save-state">
                    {saveState.status === "saving"
                      ? "Saving…"
                      : saveState.status === "saved"
                        ? `Saved ${saveState.at ? saveState.at.toLocaleTimeString() : ""}`
                        : saveState.status === "error"
                          ? <span className="text-red-600">{tr("Not saved —")} {saveState.message}{tr(". Retrying on the next change.")}</span>
                          : "Saved automatically · you can also type or paste notes"}
                  </span>
                </div>
                <Textarea
                  id="scribe-transcript"
                  value={scribeText}
                  onChange={(e) => setScribeText(e.target.value)}
                  placeholder={tr("Your speech appears here while listening. You can also type or paste notes.")}
                  className="min-h-[180px] font-mono text-xs leading-relaxed border-purple-200 focus-visible:ring-purple-400"
                />
                {isScribing && interimTranscript && (
                  <p className="text-[11px] text-slate-500 italic truncate" data-testid="scribe-interim">… {interimTranscript}</p>
                )}
              </div>

              {scribeQa.length > 0 && (
                <div className="space-y-2 p-3 bg-indigo-50/50 border border-indigo-200 rounded-xl" data-testid="scribe-qa">
                  <Label className="text-xs font-bold uppercase tracking-wider text-indigo-800">Live CRM Q&amp;A ({aiAgentName})</Label>
                  <p className="text-[11px] text-muted-foreground">{tr("Kept separate — not part of the transcript or the summary.")}</p>
                  <ul className="space-y-1.5 text-xs max-h-48 overflow-y-auto">
                    {scribeQa.map((e, i) => (
                      <li key={i} className="bg-white border rounded-lg px-2.5 py-1.5">
                        {e.q && <div>❓ {e.q}</div>}
                        {e.a && <div className="text-indigo-900">✅ {aiAgentName}: {e.a}</div>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {scribeMeeting && <MeetingSummaryView meeting={scribeMeeting} />}

              <div className="space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <Label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      {tr("Meeting Recording (Audio/Video)")}
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      {tr("Separate from the text transcript above — records the shared tab itself. Requires your confirmation that participants were informed.")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                      <Checkbox checked={recordVideo} onCheckedChange={(v) => setRecordVideo(!!v)} disabled={isCapturingMedia} />
                      {tr("Include video")}
                    </label>
                    {isCapturingMedia ? (
                      <Button
                        variant="destructive"
                        size="sm"
                        className="rounded-xl font-bold text-xs gap-1.5"
                        onClick={() => handleStopAndUploadRecording(scribeMeeting)}
                        disabled={isUploadingRecording}
                      >
                        <StopCircle className="h-4 w-4" />
                        {isUploadingRecording ? "Saving…" : "Stop & Save Recording"}
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-xl font-bold text-xs gap-1.5 text-purple-600 border-purple-200 hover:bg-purple-50"
                        onClick={() => handleStartMediaRecording(scribeMeeting)}
                        disabled={isUploadingRecording}
                      >
                        <Video className="h-4 w-4" />
                        {tr("Start Recording")}
                      </Button>
                    )}
                  </div>
                </div>
                {isCapturingMedia && (
                  <p className="text-[11px] text-red-600 flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" /> {tr("Recording in progress — captured from the shared tab/screen.")}
                  </p>
                )}
                {scribeMeeting?.recordings?.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {scribeMeeting.recordings.map((rec: any) => (
                      <div key={rec._id} className="flex items-center justify-between gap-2 text-xs bg-white border rounded-lg px-2.5 py-1.5">
                        <span className="text-slate-600">
                          {rec.type === "video" ? "Video" : "Audio"} — {rec.duration_seconds ? `${Math.round(rec.duration_seconds / 60)} min` : "duration n/a"} · {rec.created_at ? new Date(rec.created_at).toLocaleString() : ""}
                          {rec.transcription?.status === "processing" && <span className="block text-amber-600">{tr("Transcribing…")}</span>}
                          {rec.transcription?.status === "done" && <span className="block text-emerald-600">{tr("Transcribed — in the transcript")}</span>}
                          {rec.transcription?.status === "failed" && <span className="block text-red-600">{rec.transcription.error || "Transcription failed"}</span>}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {rec.transcription?.status !== "processing" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs text-purple-600"
                              onClick={() => handleTranscribeClick(scribeMeeting, rec)}
                              title="Turn this recording (every participant) into text and add it to the transcript"
                            >
                              {rec.transcription?.status === "done" ? "Add text again" : "Transcribe"}
                            </Button>
                          )}
                          {recordingUrls[rec._id] ? (
                            rec.type === "video" ? (
                              <video src={recordingUrls[rec._id]} controls className="h-8 max-w-[200px]" />
                            ) : (
                              <audio src={recordingUrls[rec._id]} controls className="h-8 max-w-[200px]" />
                            )
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs text-purple-600"
                              onClick={() => handlePlayRecording(scribeMeeting, rec._id)}
                              disabled={loadingRecordingId === rec._id}
                            >
                              {loadingRecordingId === rec._id ? "Loading…" : "Play"}
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-red-600 hover:bg-red-50 shrink-0"
                              onClick={() => handleDeleteRecording(scribeMeeting, rec._id)}
                              disabled={loadingRecordingId === rec._id}
                              title="Delete recording"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <Label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  {tr("Manual Diagnostic Test")}
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  {tr("Type a line (no live meeting needed) — always returns a full verdict + reason, never a silent \"nothing happened.\"")}
                </p>
                <div className="flex items-center gap-2">
                  <Input
                    value={diagnosticInput}
                    onChange={(e) => setDiagnosticInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleRunDiagnostic()}
                    placeholder={tr("e.g. Sharma Construction ka payment aaya ya nahi?")}
                    className="text-sm bg-white"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isDiagnosing || !diagnosticInput.trim()}
                    onClick={handleRunDiagnostic}
                    className="shrink-0 font-bold text-xs"
                  >
                    {isDiagnosing ? "Testing…" : "Test"}
                  </Button>
                </div>
                {diagnosticResult && (
                  <div className="mt-2 p-3 bg-white border rounded-lg text-xs space-y-1 font-mono">
                    <div><span className="text-slate-500">{tr("verdict:")}</span> <span className="font-bold">{diagnosticResult.verdict}</span></div>
                    {diagnosticResult.reply_hi && <div><span className="text-slate-500">{tr("reply_hi:")}</span> {diagnosticResult.reply_hi}</div>}
                    <div><span className="text-slate-500">{tr("reason:")}</span> {diagnosticResult.reason}</div>
                    <div><span className="text-slate-500">{tr("had_question_word:")}</span> {String(diagnosticResult.had_question_word)}</div>
                    {diagnosticResult.name_heard && <div><span className="text-slate-500">{tr("name_heard → searched:")}</span> {diagnosticResult.name_heard} → {diagnosticResult.name_searched}</div>}
                    <div><span className="text-slate-500">{tr("records_found:")}</span> {diagnosticResult.records_found} <span className="text-slate-500 ml-2">{tr("confidence:")}</span> {diagnosticResult.confidence}</div>
                    {diagnosticResult.answer_key && <div><span className="text-slate-500">{tr("answer_key:")}</span> {diagnosticResult.answer_key}</div>}
                  </div>
                )}
              </div>
            </div>
            <DialogFooter className="flex items-center justify-between sm:justify-between border-t pt-3">
              <Button variant="outline" onClick={() => closeScribe()}>
                {tr("Close")}
              </Button>
              <Button
                onClick={handleSummarizeScribe}
                disabled={isSummarizing || (!scribeText.trim() && !isCapturingMedia)}
                className="bg-purple-600 hover:bg-purple-700 text-white font-bold gap-2 rounded-xl"
              >
                <Sparkles className="h-4 w-4" />
                {isSummarizing ? summarizeStage || "AI Summarizing & Saving..." : `Summarize in ${scribeLanguageLabel(scribeLanguage)} & Save`}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}

