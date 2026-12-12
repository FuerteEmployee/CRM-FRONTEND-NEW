// AI Meeting Scribe dialog (Meetings page) — mic errors, transcript autosave,
// save-on-close, live Q&A kept out of the transcript, last phrase on Stop,
// summary sections, summary language and recording transcription.
// Speech recognition, services and toasts are mocked — no real mic / AI.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

const svc = vi.hoisted(() => ({
  getMeetings: vi.fn(),
  getMeeting: vi.fn(),
  createMeeting: vi.fn(),
  updateMeeting: vi.fn(),
  deleteMeeting: vi.fn(),
  importMeetings: vi.fn(),
  summarizeMeeting: vi.fn(),
  saveTranscript: vi.fn(),
  scribeTurn: vi.fn(),
  scribeDiagnostic: vi.fn(),
  setRecordingConsent: vi.fn(),
  uploadRecording: vi.fn(),
  getRecordingUrl: vi.fn(),
  transcribeRecording: vi.fn(),
  deleteRecording: vi.fn(),
}));
const toastFn = vi.hoisted(() => vi.fn());
const speechCtl = vi.hoisted(() => ({ startListening: vi.fn(async () => {}), stopListening: vi.fn(async () => {}) }));
// Live state of the mocked useSpeechRecognition hook; emitSpeech() re-renders its users.
const speech = vi.hoisted(() => ({
  state: {} as Record<string, any>,
  listeners: new Set<() => void>(),
}));

vi.mock("@/api/services/meeting.service", () => ({ meetingService: svc }));
vi.mock("@/api/services/staff.service", () => ({ staffService: { getAssignable: vi.fn(async () => []) } }));
vi.mock("@/hrms/services/hrmsbranchService", () => ({ hrmsbranchService: { getAll: vi.fn(async () => ({ data: [] })) } }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastFn }) }));
vi.mock("@/components/layout/DashboardLayout", () => ({ DashboardLayout: ({ children }: any) => <div>{children}</div> }));
vi.mock("@/components/ui/export-button", () => ({ ExportButton: () => <button>Export</button> }));
vi.mock("react-speech-recognition", async () => {
  const React = await import("react");
  return {
    default: { startListening: vi.fn(), stopListening: vi.fn() },
    useSpeechRecognition: () => {
      const [, force] = React.useReducer((x: number) => x + 1, 0);
      React.useEffect(() => {
        speech.listeners.add(force);
        return () => {
          speech.listeners.delete(force);
        };
      }, []);
      return { ...speech.state };
    },
  };
});
vi.mock("@/lib/speechControl", () => speechCtl);
vi.mock("@/lib/dictation", async (importOriginal) => ({ ...(await importOriginal<any>()), onDictationBusyChange: () => () => {} }));
vi.mock("@/context/SettingsContext", () => ({ useSettings: () => ({ getSetting: (_k: string, d: any) => d }) }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    user: { _id: "u1", email: "admin@crm-test.local", admin: true },
    isAdmin: true,
    isModuleEnabled: () => true,
    can: () => true,
    canView: () => true,
    permissions: {},
  }),
}));

import Meetings from "@/pages/Meetings";

const emitSpeech = (patch: Record<string, any>) =>
  act(() => {
    Object.assign(speech.state, patch);
    speech.listeners.forEach((f) => f());
  });

const BASE = {
  _id: "m1", topic: "Weekly Sync", agenda: "", date: "2026-12-15T00:00:00.000Z", time: "11:00", status: "Scheduled",
  members: [], summary: "", transcript: "", meeting_link: "https://meet.google.com/abc", recordings: [], scribe_qa: [],
};
let current: any;

const renderPage = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <Meetings />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};
const row = async () => (await screen.findByText("Weekly Sync")).closest("tr") as HTMLElement;
const openScribe = async () => {
  fireEvent.click(within(await row()).getByTitle("AI Meeting Scribe"));
  return screen.findByRole("dialog");
};
const joinMeet = async () => {
  fireEvent.click(within(await row()).getByText("Join Meet"));
  return screen.findByRole("dialog");
};
const transcriptBox = (dlg: HTMLElement) => within(dlg).getByPlaceholderText(/Your speech appears here/i) as HTMLTextAreaElement;

beforeEach(() => {
  vi.clearAllMocks();
  speech.state = {
    finalTranscript: "", interimTranscript: "", listening: false, resetTranscript: vi.fn(),
    browserSupportsSpeechRecognition: true, isMicrophoneAvailable: true,
  };
  current = { ...BASE };
  svc.getMeetings.mockImplementation(async () => [current]);
  svc.getMeeting.mockImplementation(async () => current);
  svc.saveTranscript.mockResolvedValue({ ok: true });
  vi.spyOn(window, "open").mockImplementation(() => null);
  try {
    localStorage.removeItem("meetingScribeLanguage");
  } catch {
    /* ignore */
  }
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Scribe — microphone problems", () => {
  it("mic blocked: Join Meet shows a clear error, does not start the mic and never says Listening", async () => {
    speech.state.isMicrophoneAvailable = false;
    renderPage();
    const dlg = await joinMeet();
    expect(within(dlg).getByRole("alert").textContent).toMatch(/Microphone access is blocked/);
    expect(within(dlg).getByTestId("scribe-status").textContent).toMatch(/Not listening/);
    expect(speechCtl.startListening).not.toHaveBeenCalled();
  });

  it("unsupported browser: Start Listening explains it needs Chrome / Edge", async () => {
    speech.state.browserSupportsSpeechRecognition = false;
    renderPage();
    const dlg = await openScribe();
    fireEvent.click(within(dlg).getByRole("button", { name: /Start Listening/ }));
    expect(within(dlg).getByRole("alert").textContent).toMatch(/Google Chrome or Microsoft Edge/);
    expect(speechCtl.startListening).not.toHaveBeenCalled();
  });

  it("shows 'Starting microphone…' until the browser really listens, then 'Listening…'", async () => {
    renderPage();
    const dlg = await joinMeet();
    expect(speechCtl.startListening).toHaveBeenCalledWith({ continuous: true, language: "hi-IN" });
    expect(within(dlg).getByTestId("scribe-status").textContent).toMatch(/Starting microphone/);
    await emitSpeech({ listening: true });
    expect(within(dlg).getByTestId("scribe-status").textContent).toMatch(/Listening…/);
    // The mic is lost mid-meeting (permission revoked): error + not listening.
    await emitSpeech({ isMicrophoneAvailable: false, listening: false });
    expect(within(dlg).getByRole("alert").textContent).toMatch(/Microphone access is blocked/);
    expect(within(dlg).getByTestId("scribe-status").textContent).toMatch(/Not listening/);
  });
});

describe("Scribe — transcript is never lost", () => {
  it("loads the saved transcript when the dialog opens", async () => {
    current = { ...BASE, transcript: "Saved earlier" };
    renderPage();
    const dlg = await openScribe();
    expect(transcriptBox(dlg).value).toBe("Saved earlier");
  });

  it("autosaves about 5 s after a change", async () => {
    renderPage();
    const dlg = await openScribe();
    fireEvent.change(transcriptBox(dlg), { target: { value: "Typed note" } });
    expect(svc.saveTranscript).not.toHaveBeenCalled();
    await waitFor(() => expect(svc.saveTranscript).toHaveBeenCalledWith("m1", expect.objectContaining({ transcript: "Typed note", scribe_language: "hi-IN" })), { timeout: 7000 });
  }, 15000);

  it("closing with unsaved text saves first, then closes", async () => {
    renderPage();
    const dlg = await openScribe();
    fireEvent.change(transcriptBox(dlg), { target: { value: "Do not lose me" } });
    fireEvent.click(within(dlg).getAllByRole("button", { name: "Close" })[0]);
    await waitFor(() => expect(svc.saveTranscript).toHaveBeenCalledWith("m1", expect.objectContaining({ transcript: "Do not lose me" })));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("Esc also saves before closing", async () => {
    renderPage();
    const dlg = await openScribe();
    fireEvent.change(transcriptBox(dlg), { target: { value: "Esc text" } });
    fireEvent.keyDown(dlg, { key: "Escape" });
    await waitFor(() => expect(svc.saveTranscript).toHaveBeenCalledWith("m1", expect.objectContaining({ transcript: "Esc text" })));
  });

  it("if saving fails, closing asks first; Cancel keeps the dialog and the text", async () => {
    svc.saveTranscript.mockRejectedValue(new Error("Network down"));
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderPage();
    const dlg = await openScribe();
    fireEvent.change(transcriptBox(dlg), { target: { value: "Precious" } });
    fireEvent.click(within(dlg).getAllByRole("button", { name: "Close" })[0]);
    await waitFor(() => expect(confirmSpy).toHaveBeenCalled());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(transcriptBox(screen.getByRole("dialog")).value).toBe("Precious");
  });

  it("Stop keeps the last unfinished phrase and saves it", async () => {
    renderPage();
    const dlg = await joinMeet();
    await emitSpeech({ listening: true, finalTranscript: "first sentence" });
    expect(transcriptBox(dlg).value).toBe("first sentence");
    await emitSpeech({ interimTranscript: "last words still being spoken" });
    fireEvent.click(within(dlg).getByRole("button", { name: /Stop Listening/ }));
    await waitFor(() => expect(transcriptBox(dlg).value).toBe("first sentence\nlast words still being spoken"), { timeout: 3000 });
    await waitFor(() =>
      expect(svc.saveTranscript).toHaveBeenCalledWith("m1", expect.objectContaining({ transcript: "first sentence\nlast words still being spoken" })),
    );
  });

  it("a final result arriving just after Stop is kept once (no duplicate of the interim)", async () => {
    renderPage();
    const dlg = await joinMeet();
    await emitSpeech({ listening: true, interimTranscript: "almost don" });
    fireEvent.click(within(dlg).getByRole("button", { name: /Stop Listening/ }));
    await emitSpeech({ listening: false, interimTranscript: "", finalTranscript: "almost done" });
    await new Promise((r) => setTimeout(r, 1700));
    expect(transcriptBox(dlg).value).toBe("almost done");
  });

  it("resuming does not wipe the text heard before", async () => {
    renderPage();
    const dlg = await joinMeet();
    await emitSpeech({ listening: true, finalTranscript: "before pause" });
    fireEvent.click(within(dlg).getByRole("button", { name: /Stop Listening/ }));
    await emitSpeech({ listening: false, finalTranscript: "" });
    fireEvent.click(within(dlg).getByRole("button", { name: /Start Listening/ }));
    await emitSpeech({ listening: true, finalTranscript: "after pause" });
    expect(transcriptBox(dlg).value).toBe("before pause\nafter pause");
  });
});

describe("Scribe — live Q&A is kept out of the transcript", () => {
  it("the question and the agent's answer go to their own section, not into the transcript", async () => {
    svc.scribeTurn.mockResolvedValue({ a: "ans", r: "शर्मा का payment pending है", k: "payments:1:status" });
    renderPage();
    const dlg = await joinMeet();
    await emitSpeech({ listening: true, finalTranscript: "Sharma ka payment aaya kya" });
    const qa = await within(dlg).findByTestId("scribe-qa");
    expect(qa.textContent).toMatch(/शर्मा का payment pending है/);
    expect(transcriptBox(dlg).value).toBe("Sharma ka payment aaya kya");
    expect(transcriptBox(dlg).value).not.toMatch(/✅|❓|pending/);
    fireEvent.click(within(dlg).getAllByRole("button", { name: "Close" })[0]);
    await waitFor(() => expect(svc.saveTranscript).toHaveBeenCalled());
    const body = svc.saveTranscript.mock.calls.at(-1)![1];
    expect(body.transcript).toBe("Sharma ka payment aaya kya");
    expect(body.scribe_qa).toEqual([expect.objectContaining({ a: "शर्मा का payment pending है", key: "payments:1:status" })]);
  });
});

describe("Scribe — summary", () => {
  const SUMMARIZED = {
    ...BASE,
    transcript: "talk",
    summary: "ભાવ પર સહમતી થઈ.",
    summary_en: "Agreed on the price.",
    scribe_language: "gu-IN",
    scribe_data: {
      decisions: [{ decision: "Final price 2 lakh", agreed_by: ["Ravi"] }],
      action_items: [{ task: "Send quotation", owner: "Ravi", due_date: "2026-12-12" }],
      open_questions_hi: ["Delivery date?"],
    },
  };

  it("shows the summary, English copy, decisions, action items and open questions", async () => {
    current = SUMMARIZED;
    renderPage();
    const dlg = await openScribe();
    const box = within(dlg).getByTestId("meeting-summary");
    expect(box.textContent).toMatch(/ભાવ પર સહમતી થઈ/);
    expect(within(box).getByRole("region", { name: "Summary (English)" }).textContent).toMatch(/Agreed on the price/);
    expect(within(box).getByRole("region", { name: "Decisions" }).textContent).toMatch(/Final price 2 lakh.*Ravi/);
    expect(within(box).getByRole("region", { name: "Action items" }).textContent).toMatch(/Send quotation.*Ravi.*2026-12-12/);
    expect(within(box).getByRole("region", { name: "Open questions" }).textContent).toMatch(/Delivery date\?/);
  });

  it("summarizes in the meeting's language and shows the result in the dialog", async () => {
    current = { ...BASE, transcript: "ભાવ નક્કી", scribe_language: "gu-IN" };
    svc.summarizeMeeting.mockResolvedValue(SUMMARIZED);
    renderPage();
    const dlg = await openScribe();
    fireEvent.click(within(dlg).getByRole("button", { name: /Summarize in Gujarati/ }));
    await waitFor(() => expect(svc.summarizeMeeting).toHaveBeenCalledWith("m1", "ભાવ નક્કી", "gu-IN"));
    expect(await within(dlg).findByTestId("meeting-summary")).toBeInTheDocument();
    expect(toastFn).toHaveBeenCalledWith(expect.objectContaining({ title: "AI Scribe Complete!" }));
  });

  it("a failed summary shows the server's error and never a success toast", async () => {
    current = { ...BASE, transcript: "talk" };
    svc.summarizeMeeting.mockRejectedValue(Object.assign(new Error("x"), { response: { data: { message: "AI key is not set on the server (GEMINI_API_KEY)." } } }));
    renderPage();
    const dlg = await openScribe();
    fireEvent.click(within(dlg).getByRole("button", { name: /Summarize in/ }));
    await waitFor(() =>
      expect(toastFn).toHaveBeenCalledWith(expect.objectContaining({ title: "Summarization Error", description: expect.stringMatching(/AI key is not set/) })),
    );
    expect(toastFn).not.toHaveBeenCalledWith(expect.objectContaining({ title: "AI Scribe Complete!" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("Scribe — recording transcription (all participants)", () => {
  it("Transcribe adds the recording's text to the transcript", async () => {
    const rec = { _id: "r1", type: "audio", duration_seconds: 120, created_at: "2026-12-10T10:00:00Z" };
    current = { ...BASE, recordings: [rec] };
    const done = { ...current, recordings: [{ ...rec, transcription: { status: "done", mode: "append", label: "—— Recording transcript ——", text: "Speaker 2: Payment kal aayega" } }] };
    svc.transcribeRecording.mockResolvedValue({ status: "done", meeting: done });
    renderPage();
    const dlg = await openScribe();
    fireEvent.click(await within(dlg).findByRole("button", { name: "Transcribe" }));
    await waitFor(() => expect(svc.transcribeRecording).toHaveBeenCalledWith("m1", "r1", expect.objectContaining({ mode: "append", language: "hi-IN" })));
    await waitFor(() => expect(transcriptBox(dlg).value).toBe("—— Recording transcript ——\nSpeaker 2: Payment kal aayega"));
  });

  it("with text already in the box, Cancel then OK replaces (asks both times)", async () => {
    const rec = { _id: "r1", type: "audio", created_at: "2026-12-10T10:00:00Z" };
    current = { ...BASE, transcript: "typed", recordings: [rec] };
    svc.transcribeRecording.mockResolvedValue({ status: "processing" });
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderPage();
    const dlg = await openScribe();
    fireEvent.click(await within(dlg).findByRole("button", { name: "Transcribe" }));
    await waitFor(() => expect(svc.transcribeRecording).toHaveBeenCalledWith("m1", "r1", expect.objectContaining({ mode: "replace" })));
    expect(confirmSpy).toHaveBeenCalledTimes(2);
  });

  it("a server error (no AI key) is shown, the transcript is unchanged", async () => {
    current = { ...BASE, recordings: [{ _id: "r1", type: "audio" }] };
    svc.transcribeRecording.mockRejectedValue(Object.assign(new Error("x"), { response: { status: 503, data: { message: "AI key is not set on the server (GEMINI_API_KEY)." } } }));
    renderPage();
    const dlg = await openScribe();
    fireEvent.click(await within(dlg).findByRole("button", { name: "Transcribe" }));
    await waitFor(() =>
      expect(toastFn).toHaveBeenCalledWith(expect.objectContaining({ title: "Could not transcribe the recording", description: expect.stringMatching(/AI key is not set/) })),
    );
    expect(transcriptBox(dlg).value).toBe("");
  });
});
