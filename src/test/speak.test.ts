import { describe, it, expect, beforeEach, vi } from "vitest";

type FakeVoice = { name: string; lang: string };
let voices: FakeVoice[] = [];
let spoken: any[] = [];

class FakeUtterance {
  text: string;
  lang = "";
  voice: any = null;
  rate = 1;
  pitch = 1;
  onstart: any;
  onend: any;
  onerror: any;
  constructor(text: string) {
    this.text = text;
  }
}

beforeEach(() => {
  voices = [
    { name: "Microsoft David - English (United States)", lang: "en-US" },
    { name: "Google US English", lang: "en-US" },
    { name: "Microsoft Hemant - Hindi (India)", lang: "hi-IN" },
    { name: "Microsoft Dhwani Online (Natural) - Gujarati (India)", lang: "gu-IN" },
  ];
  spoken = [];
  (window as any).SpeechSynthesisUtterance = FakeUtterance;
  (window as any).speechSynthesis = {
    getVoices: () => voices,
    cancel: vi.fn(),
    speak: vi.fn((u: any) => spoken.push(u)),
    speaking: false,
  };
  (globalThis as any).SpeechSynthesisUtterance = FakeUtterance;
  localStorage.clear();
});

const load = async () => {
  vi.resetModules();
  return import("@/lib/speak");
};

describe("lib/speak", () => {
  it("detects Gujarati, Hindi and English text", async () => {
    const { detectSpeechLang } = await load();
    expect(detectSpeechLang("નમસ્તે! હું Fuerte AI છું")).toBe("gu-IN");
    expect(detectSpeechLang("नमस्ते, मैं आपकी मदद करूँगा")).toBe("hi-IN");
    expect(detectSpeechLang("Hello! How can I help?")).toBe("en-US");
  });

  it("speaks Gujarati text with a Gujarati voice automatically", async () => {
    const { speak } = await load();
    speak("નમસ્તે! હું Fuerte AI છું.");
    expect(spoken).toHaveLength(1);
    expect(spoken[0].lang).toBe("gu-IN");
    expect(spoken[0].voice.lang).toBe("gu-IN");
  });

  it("keeps the natural English voice for English replies", async () => {
    const { speak } = await load();
    speak("**Hello** there");
    expect(spoken[0].text).toBe("Hello there");
    expect(spoken[0].lang).toBe("en-US");
    expect(spoken[0].voice.name).toBe("Google US English");
  });

  it("speakText uses the given language and works even with voice replies off", async () => {
    const { speakText, setVoiceReplyEnabled, speak } = await load();
    setVoiceReplyEnabled(false);
    speak("Hello");
    expect(spoken).toHaveLength(0);
    speakText("Hello! I am Fuerte AI.", "en-US");
    speakText("નમસ્તે", "gu-IN");
    expect(spoken.map((u) => u.lang)).toEqual(["en-US", "gu-IN"]);
  });

  it("without a Gujarati voice: sets lang, no wrong-language voice, hasVoiceFor is false", async () => {
    voices = voices.filter((v) => v.lang !== "gu-IN");
    const { speakText, hasVoiceFor } = await load();
    speakText("નમસ્તે", "gu-IN");
    expect(spoken[0].lang).toBe("gu-IN");
    expect(spoken[0].voice).toBeNull();
    expect(hasVoiceFor("gu-IN")).toBe(false);
    expect(hasVoiceFor("en-US")).toBe(true);
  });

  it("stopSpeaking cancels speech", async () => {
    const { stopSpeaking } = await load();
    stopSpeaking();
    expect((window as any).speechSynthesis.cancel).toHaveBeenCalled();
  });
});
