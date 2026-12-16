import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";

// ── fake Pipecat client: records the callbacks so tests can drive the call ──
const h = vi.hoisted(() => ({
  instances: [] as any[],
  connectImpl: null as null | (() => Promise<unknown>),
}));

vi.mock("@pipecat-ai/small-webrtc-transport", () => ({
  SmallWebRTCTransport: class {},
}));

vi.mock("@pipecat-ai/client-js", () => ({
  PipecatClient: class {
    opts: any;
    connect = vi.fn((params: unknown) => (h.connectImpl ? h.connectImpl() : Promise.resolve(params)));
    disconnect = vi.fn(() => Promise.resolve());
    enableMic = vi.fn();
    constructor(opts: any) {
      this.opts = opts;
      h.instances.push(this);
    }
  },
}));

import { VoiceAgentCallDialog, addAgentText, formatCallTime } from "@/components/voice/VoiceAgentCall";

const URL = "http://localhost:7860";
const last = () => h.instances[h.instances.length - 1];

describe("voice agent call screen", () => {
  beforeEach(() => {
    h.instances.length = 0;
    h.connectImpl = null;
  });

  it("connects to the agent's offer endpoint when opened", async () => {
    render(<VoiceAgentCallDialog open onOpenChange={() => {}} url={URL} />);
    await waitFor(() => expect(screen.getByTestId("voice-status").textContent).toBe("Connected"));
    expect(last().connect).toHaveBeenCalledWith({ webrtcUrl: "http://localhost:7860/api/offer" });
    expect(last().opts.enableMic).toBe(true);
    expect(last().opts.enableCam).toBe(false);
    expect(screen.getByTestId("voice-timer").textContent).toBe("00:00");
  });

  it("shows what the user said and the assistant's answer", async () => {
    render(<VoiceAgentCallDialog open onOpenChange={() => {}} url={URL} />);
    await waitFor(() => expect(screen.getByTestId("voice-status").textContent).toBe("Connected"));
    const cb = last().opts.callbacks;
    act(() => cb.onUserTranscript({ text: "How do I create", final: false }));
    expect(screen.getByText("How do I create")).toBeTruthy();
    act(() => cb.onUserTranscript({ text: "How do I create an invoice?", final: true }));
    act(() => cb.onBotStartedSpeaking());
    expect(screen.getByTestId("voice-status").textContent).toBe("Assistant is speaking…");
    act(() => cb.onBotOutput({ text: "First open Sales.", output_type: "sentence" }));
    act(() => cb.onBotOutput({ text: "Then click New Invoice.", output_type: "sentence" }));
    act(() => cb.onBotStoppedSpeaking());
    const t = screen.getByTestId("voice-transcript").textContent || "";
    expect(t).toContain("How do I create an invoice?");
    expect(t).toContain("First open Sales. Then click New Invoice.");
    expect(screen.queryByText("How do I create")).toBeNull();
  });

  it("mute turns the microphone off and on", async () => {
    render(<VoiceAgentCallDialog open onOpenChange={() => {}} url={URL} />);
    await waitFor(() => screen.getByTitle("Mute"));
    fireEvent.click(screen.getByTitle("Mute"));
    expect(last().enableMic).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByTitle("Unmute"));
    expect(last().enableMic).toHaveBeenLastCalledWith(true);
  });

  it("End call disconnects and offers to call again", async () => {
    render(<VoiceAgentCallDialog open onOpenChange={() => {}} url={URL} />);
    await waitFor(() => screen.getByTitle("End call"));
    const client = last();
    fireEvent.click(screen.getByTitle("End call"));
    await waitFor(() => expect(screen.getByTestId("voice-status").textContent).toBe("Call ended"));
    expect(client.disconnect).toHaveBeenCalled();
    fireEvent.click(screen.getByText(/Call again/));
    await waitFor(() => expect(h.instances.length).toBe(2));
  });

  it("explains when the agent is not running", async () => {
    h.connectImpl = () => Promise.reject(new TypeError("Failed to fetch"));
    render(<VoiceAgentCallDialog open onOpenChange={() => {}} url={URL} />);
    await waitFor(() => expect(screen.getByTestId("voice-error").textContent).toMatch(/not reachable/));
    expect(screen.getByTestId("voice-status").textContent).toBe("Could not connect");
  });

  it("explains a blocked microphone", async () => {
    h.connectImpl = () => Promise.reject(Object.assign(new Error("Permission denied"), { name: "NotAllowedError" }));
    render(<VoiceAgentCallDialog open onOpenChange={() => {}} url={URL} />);
    await waitFor(() => expect(screen.getByTestId("voice-error").textContent).toMatch(/Microphone permission/));
  });

  it("disconnects when the screen is closed", async () => {
    const { unmount } = render(<VoiceAgentCallDialog open onOpenChange={() => {}} url={URL} />);
    await waitFor(() => screen.getByTitle("End call"));
    const client = last();
    unmount();
    expect(client.disconnect).toHaveBeenCalled();
  });
});

describe("helpers", () => {
  it("formats the call time", () => {
    expect(formatCallTime(0)).toBe("00:00");
    expect(formatCallTime(75)).toBe("01:15");
  });

  it("joins word pieces into one bubble and ignores duplicates", () => {
    let l = addAgentText([], "First", "word", false);
    l = addAgentText(l, "open", "word", true);
    expect(l).toEqual([{ role: "agent", text: "First open" }]);
    l = addAgentText(l, "open", "sentence", true);
    expect(l).toHaveLength(1);
    l = addAgentText(l, "New answer", "sentence", false);
    expect(l).toHaveLength(2);
  });
});

describe("navbar button", () => {
  it("is hidden when no agent address is configured", async () => {
    vi.resetModules();
    vi.stubEnv("VITE_VOICE_AGENT_URL", "");
    const { VoiceAgentButton } = await import("@/components/voice/VoiceAgentCall");
    const { container } = render(<VoiceAgentButton />);
    expect(container.innerHTML).toBe("");
    vi.unstubAllEnvs();
  });

  it("opens the call screen when configured", async () => {
    vi.resetModules();
    vi.stubEnv("VITE_VOICE_AGENT_URL", "http://localhost:7860/");
    const mod = await import("@/components/voice/VoiceAgentCall");
    expect(mod.VOICE_AGENT_URL).toBe("http://localhost:7860");
    render(<mod.VoiceAgentButton />);
    fireEvent.click(screen.getByTestId("voice-agent-button"));
    await waitFor(() => expect(screen.getByTestId("voice-call-dialog")).toBeTruthy());
    vi.unstubAllEnvs();
  });
});
