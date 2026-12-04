/**
 * CRM Agent (FuerteAI) panel: opening it starts voice typing at once — the
 * words appear in the box live and are sent after a short pause.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const chat = vi.fn(async (_text: string) => ({ reply: "ok", navigateTo: null }));
const navigateFn = vi.fn();

vi.mock("react-speech-recognition", () => ({
  default: { startListening: vi.fn(async () => {}), stopListening: vi.fn(async () => {}), getRecognition: () => null },
  useSpeechRecognition: () => ({
    transcript: "",
    listening: false,
    resetTranscript: vi.fn(),
    browserSupportsSpeechRecognition: true,
    isMicrophoneAvailable: true,
  }),
}));
vi.mock("@/lib/speechControl", () => ({ startListening: vi.fn(async () => {}), stopListening: vi.fn(async () => {}) }));
vi.mock("@/api/services/assistant.service", () => ({
  assistantService: { chat: (text: string) => chat(text), getHistory: vi.fn(async () => ({ messages: [] })), clearHistory: vi.fn() },
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/context/SettingsContext", () => ({ useSettings: () => ({ getSetting: (_k: string, d: any) => d }) }));
vi.mock("@/context/PermissionContext", () => ({
  usePermissionContext: () => ({ isStaff: false, isModuleEnabled: () => true, canView: () => true }),
}));
// Voice replies are off unless a test turns tts.on and drives speak() itself.
const tts = vi.hoisted(() => ({ on: false, calls: [] as { text: string; opts: any }[] }));
vi.mock("@/lib/speak", () => ({
  speak: (text: string, opts: any) => tts.calls.push({ text, opts }),
  stopSpeaking: vi.fn(),
  isVoiceReplyEnabled: () => tts.on,
  setVoiceReplyEnabled: vi.fn(),
  speechSupported: () => tts.on,
}));
vi.mock("@/lib/voiceLog", () => ({ logVoiceEvent: vi.fn(), voiceLogMeta: () => ({}) }));
vi.mock("react-router-dom", async (orig) => ({ ...(await orig<any>()), useNavigate: () => navigateFn }));

// Browser speech engine stand-in.
class FakeRecognition {
  static all: FakeRecognition[] = [];
  continuous = false;
  interimResults = false;
  lang = "";
  started = false;
  stopped = false;
  onresult: any;
  onerror: any;
  onend: any;
  constructor() { FakeRecognition.all.push(this); }
  addEventListener() {}
  start() { this.started = true; }
  stop() { this.stopped = true; this.onend?.(); }
  abort() { this.onend?.(); }
}
const live = () => FakeRecognition.all.filter((r) => r.started && !r.stopped).at(-1)!;
const say = (text: string, isFinal: boolean) =>
  act(() => {
    live().onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] });
  });

import { FuerteAIAssistant, isPageCommand, joinSpoken } from "@/components/shared/FuerteAIAssistant";

const openAgent = async () => {
  render(<MemoryRouter><FuerteAIAssistant /></MemoryRouter>);
  fireEvent.click(screen.getByTitle(/Wake CRM Agent/));
  await waitFor(() => expect(live()).toBeTruthy());
};

beforeEach(() => {
  tts.on = false;
  tts.calls = [];
  FakeRecognition.all = [];
  chat.mockClear();
  navigateFn.mockClear();
  localStorage.clear();
  localStorage.setItem("fuerte_auto_listen", "off"); // no wake-word engine in these tests
  (window as any).SpeechRecognition = FakeRecognition;
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
});
afterEach(() => {
  delete (window as any).SpeechRecognition;
});

describe("CRM Agent voice typing", () => {
  it("opening the agent starts the mic straight away (Gujarati by default, live words on)", async () => {
    await openAgent();
    const rec = live();
    expect(rec.lang).toBe("gu-IN");
    expect(rec.interimResults).toBe(true);
    expect(rec.continuous).toBe(true);
    expect(screen.getByText(/Speak now/)).toBeInTheDocument();
  });

  it("words appear in the box while speaking and are sent after a short pause", async () => {
    await openAgent();
    say("Ramesh ne kale", false);
    expect((screen.getByTestId("agent-input") as HTMLInputElement).value).toBe("Ramesh ne kale");
    say("Ramesh ne kale website update no task aapo", true);
    expect((screen.getByTestId("agent-input") as HTMLInputElement).value).toBe("Ramesh ne kale website update no task aapo");
    expect(chat).not.toHaveBeenCalled();
    await waitFor(() => expect(chat).toHaveBeenCalledWith("Ramesh ne kale website update no task aapo"), { timeout: 3000 });
    // A sentence with the word "task" is a request for the agent, not "open Tasks".
    expect(navigateFn).not.toHaveBeenCalled();
    await waitFor(() => expect((screen.getByTestId("agent-input") as HTMLInputElement).value).toBe(""));
    // Mic stays on for the next sentence ("ha" to confirm).
    expect(live()).toBeTruthy();
  });

  it("still speaking holds the send", async () => {
    await openAgent();
    say("Priya ne", true);
    await new Promise((r) => setTimeout(r, 1000));
    say("GST", false); // talking again before the pause ended
    await new Promise((r) => setTimeout(r, 1000));
    expect(chat).not.toHaveBeenCalled();
    say("GST file karvano task aapo", true);
    await waitFor(() => expect(chat).toHaveBeenCalledWith("Priya ne GST file karvano task aapo"), { timeout: 3000 });
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it("a short page command opens the page instead of asking the agent", async () => {
    await openAgent();
    say("open tasks", true);
    await waitFor(() => expect(navigateFn).toHaveBeenCalledWith("/admin/tasks"), { timeout: 3000 });
    expect(chat).not.toHaveBeenCalled();
  });

  it("language buttons switch and remember the voice language", async () => {
    await openAgent();
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(localStorage.getItem("fuerteVoiceLang")).toBe("en-IN");
    await waitFor(() => expect(live().lang).toBe("en-IN"), { timeout: 2000 });
  });

  it("typing on the keyboard stops the mic; × closes the panel and the mic", async () => {
    await openAgent();
    fireEvent.change(screen.getByTestId("agent-input"), { target: { value: "hello" } });
    await waitFor(() => expect(FakeRecognition.all.every((r) => r.stopped)).toBe(true));
    expect(chat).not.toHaveBeenCalled(); // keyboard text is never auto-sent
    fireEvent.click(screen.getByRole("button", { name: "Start voice typing" }));
    await waitFor(() => expect(live()).toBeTruthy());
    fireEvent.click(screen.getByLabelText("Close CRM Agent"));
    await waitFor(() => expect(FakeRecognition.all.every((r) => r.stopped)).toBe(true));
    expect(screen.queryByTestId("agent-input")).toBeNull();
  });
});

describe("voice reply read aloud", () => {
  it("mic pauses while the reply is spoken (so it is not typed) and comes back after", async () => {
    tts.on = true;
    await openAgent();
    say("Asha ne task aapo", true);
    await waitFor(() => expect(tts.calls.length).toBe(1), { timeout: 3000 });
    act(() => tts.calls[0].opts.onStart());
    await waitFor(() => expect(FakeRecognition.all.every((r) => r.stopped)).toBe(true));
    act(() => tts.calls[0].opts.onEnd());
    await waitFor(() => expect(live()).toBeTruthy());
    expect(live().lang).toBe("gu-IN");
  });

  it("closing the panel while it speaks does not turn the mic back on", async () => {
    tts.on = true;
    await openAgent();
    say("Asha ne task aapo", true);
    await waitFor(() => expect(tts.calls.length).toBe(1), { timeout: 3000 });
    act(() => tts.calls[0].opts.onStart());
    fireEvent.click(screen.getByLabelText("Close CRM Agent"));
    act(() => tts.calls[0].opts.onEnd());
    await new Promise((r) => setTimeout(r, 200));
    expect(live()).toBeFalsy();
  });
});

describe("helpers", () => {
  it("isPageCommand: short commands only", () => {
    expect(isPageCommand("open tasks")).toBe(true);
    expect(isPageCommand("invoices")).toBe(true);
    expect(isPageCommand("new lead")).toBe(true);
    expect(isPageCommand("Ramesh ne kale website update no task aapo")).toBe(false);
    expect(isPageCommand("add Mehul to the GST task")).toBe(false);
  });
  it("joinSpoken", () => {
    expect(joinSpoken("", " hello ")).toBe("hello");
    expect(joinSpoken("Ramesh ne ", "task aapo")).toBe("Ramesh ne task aapo");
  });
});
