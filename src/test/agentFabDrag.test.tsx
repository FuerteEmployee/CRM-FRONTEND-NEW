/**
 * CRM Agent (FuerteAI) round button: floats fixed over every page, can be
 * dragged (position saved), and a press with a tiny movement is still a click.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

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
  assistantService: { chat: vi.fn(async () => ({ reply: "ok" })), getHistory: vi.fn(async () => ({ messages: [] })), clearHistory: vi.fn() },
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/context/SettingsContext", () => ({ useSettings: () => ({ getSetting: (_k: string, d: any) => d }) }));
vi.mock("@/context/PermissionContext", () => ({
  usePermissionContext: () => ({ isStaff: false, isModuleEnabled: () => true, canView: () => true }),
}));
vi.mock("@/lib/speak", () => ({
  speak: vi.fn(),
  stopSpeaking: vi.fn(),
  isVoiceReplyEnabled: () => false,
  setVoiceReplyEnabled: vi.fn(),
  speechSupported: () => false,
}));
vi.mock("@/lib/voiceLog", () => ({ logVoiceEvent: vi.fn(), voiceLogMeta: () => ({}) }));
vi.mock("react-router-dom", async (orig) => ({ ...(await orig<any>()), useNavigate: () => vi.fn() }));

class FakeRecognition {
  continuous = false;
  interimResults = false;
  lang = "";
  onresult: any;
  onerror: any;
  onend: any;
  addEventListener() {}
  start() {}
  stop() { this.onend?.(); }
  abort() { this.onend?.(); }
}

// jsdom has no PointerEvent: a MouseEvent with a pointerId is enough here.
class FakePointerEvent extends MouseEvent {
  pointerId: number;
  constructor(type: string, init: any = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 1;
  }
}

import { FuerteAIAssistant, FAB_POS_KEY } from "@/components/shared/FuerteAIAssistant";

const renderAgent = () => {
  render(<MemoryRouter><FuerteAIAssistant /></MemoryRouter>);
  return screen.getByTitle(/Wake CRM Agent/);
};
const press = (el: Element, from: [number, number], to: [number, number]) => {
  fireEvent.pointerDown(el, { pointerId: 1, button: 0, clientX: from[0], clientY: from[1] });
  fireEvent.pointerMove(el, { pointerId: 1, clientX: to[0], clientY: to[1] });
  fireEvent.pointerUp(el, { pointerId: 1, clientX: to[0], clientY: to[1] });
  fireEvent.click(el);
};

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("fuerte_auto_listen", "off");
  (window as any).SpeechRecognition = FakeRecognition;
  (window as any).PointerEvent = FakePointerEvent;
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  Object.defineProperty(window, "innerWidth", { value: 1024, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: 768, configurable: true });
});
afterEach(() => {
  delete (window as any).SpeechRecognition;
  delete (window as any).PointerEvent;
});

describe("CRM Agent floating button", () => {
  it("is fixed to the window, bottom-right by default, above content but below dialogs", () => {
    renderAgent();
    const wrap = screen.getByTestId("agent-fab-wrap");
    expect(wrap.className).toContain("fixed");
    expect(wrap.className).toContain("z-[45]");
    expect(wrap.style.right).toBe("24px");
    expect(wrap.style.bottom).toBe("24px");
  });

  it("a plain click opens the agent", async () => {
    const btn = renderAgent();
    fireEvent.click(btn);
    await waitFor(() => expect(screen.getByTestId("agent-input")).toBeInTheDocument());
  });

  it("a small movement (≤ 5px) still counts as a click", async () => {
    const btn = renderAgent();
    press(btn, [100, 100], [103, 103]);
    await waitFor(() => expect(screen.getByTestId("agent-input")).toBeInTheDocument());
    expect(localStorage.getItem(FAB_POS_KEY)).toBeNull();
  });

  it("dragging moves the button, saves the spot and does not open the agent", async () => {
    const btn = renderAgent();
    // jsdom rect is 0,0 → the button ends up at the drag distance (top-left half).
    press(btn, [10, 10], [210, 160]);
    const wrap = screen.getByTestId("agent-fab-wrap");
    expect(wrap.style.left).toBe("200px");
    expect(wrap.style.top).toBe("150px");
    expect(JSON.parse(localStorage.getItem(FAB_POS_KEY)!)).toEqual({ x: 200, y: 150 });
    expect(screen.queryByTestId("agent-input")).toBeNull();

    // Next click opens it, and the panel opens below/right of a top-left button.
    fireEvent.click(btn);
    await waitFor(() => expect(screen.getByTestId("agent-panel")).toBeInTheDocument());
    expect(screen.getByTestId("agent-panel").className).toContain("top-full");
  });

  it("restores the saved spot and keeps it inside the window on resize", () => {
    localStorage.setItem(FAB_POS_KEY, JSON.stringify({ x: 900, y: 600 }));
    renderAgent();
    const wrap = screen.getByTestId("agent-fab-wrap");
    // Right/bottom half → anchored to the right/bottom edges.
    expect(wrap.style.right).toBe(`${1024 - 900 - 44}px`);
    expect(wrap.style.bottom).toBe(`${768 - 600 - 44}px`);

    act(() => {
      Object.defineProperty(window, "innerWidth", { value: 400, configurable: true });
      Object.defineProperty(window, "innerHeight", { value: 500, configurable: true });
      window.dispatchEvent(new Event("resize"));
    });
    // Clamped to 400-44-8 = 348, 500-44-8 = 448 → 8px from the edges.
    expect(wrap.style.right).toBe("8px");
    expect(wrap.style.bottom).toBe("8px");
  });

  it("drag is clamped inside the window", () => {
    const btn = renderAgent();
    press(btn, [0, 0], [-500, 5000]);
    const saved = JSON.parse(localStorage.getItem(FAB_POS_KEY)!);
    expect(saved).toEqual({ x: 8, y: 768 - 44 - 8 });
  });
});
