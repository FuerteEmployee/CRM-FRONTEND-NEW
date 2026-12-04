// ─── Phase 5: CRM Agent voice replies (browser SpeechSynthesis, no API cost) ──
// speak() reads assistant replies aloud. Callers can pass onStart/onEnd so the
// assistant can pause the microphone while talking — otherwise the mic hears
// the assistant's own voice and re-triggers the wake word.
// The language is detected from the text (Gujarati / Hindi script, else
// English) unless the caller passes `lang`, and a voice for that language is
// picked. speakText(text, "gu-IN") is the simple "just say this" helper.

const PREF_KEY = "fuerte_voice_replies";

export const isVoiceReplyEnabled = (): boolean =>
  localStorage.getItem(PREF_KEY) !== "off"; // on by default

export const setVoiceReplyEnabled = (on: boolean) =>
  localStorage.setItem(PREF_KEY, on ? "on" : "off");

export const speechSupported = (): boolean =>
  typeof window !== "undefined" && "speechSynthesis" in window;

/** "gu-IN" for Gujarati script, "hi-IN" for Devanagari, otherwise "en-US". */
export const detectSpeechLang = (text: string): string => {
  if (/[઀-૿]/.test(text)) return "gu-IN";
  if (/[ऀ-ॿ]/.test(text)) return "hi-IN";
  return "en-US";
};

// Best voice for a language: exact match (gu-IN), then same language (gu),
// preferring natural/neural/Google voices. English falls back to any voice.
export const pickVoice = (lang = "en-US"): SpeechSynthesisVoice | null => {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const want = lang.toLowerCase().replace("_", "-");
  const base = want.split("-")[0];
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");
  const natural = (v: SpeechSynthesisVoice) => /google|natural|neural|online/i.test(v.name);
  const exact = voices.filter((v) => norm(v) === want);
  const sameLang = voices.filter((v) => norm(v).split("-")[0] === base);
  return (
    exact.find(natural) ||
    exact[0] ||
    sameLang.find(natural) ||
    sameLang[0] ||
    (base === "en" ? voices[0] : null)
  );
};

export const stopSpeaking = () => {
  if (speechSupported()) window.speechSynthesis.cancel();
};

type SpeakOptions = {
  onStart?: () => void;
  onEnd?: () => void;
  /** BCP-47 language, e.g. "gu-IN". Default: detected from the text. */
  lang?: string;
  /** Speak even when the user switched voice replies off. */
  force?: boolean;
};

export const speak = (text: string, opts: SpeakOptions = {}) => {
  if (!speechSupported() || (!opts.force && !isVoiceReplyEnabled()) || !text?.trim()) {
    opts.onEnd?.();
    return;
  }

  // Drop markdown markers and emoji-ish noise so they aren't read literally.
  const clean = text.replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
  const lang = opts.lang || detectSpeechLang(clean);

  window.speechSynthesis.cancel(); // never queue over a previous reply

  const utterance = new SpeechSynthesisUtterance(clean);
  // lang is set even with no matching voice, so the browser can still choose one.
  utterance.lang = lang;
  const voice = pickVoice(lang);
  if (voice) utterance.voice = voice;
  utterance.rate = 1.05;
  utterance.pitch = 1;

  let started = false;
  utterance.onstart = () => {
    started = true;
    opts.onStart?.();
  };
  utterance.onend = () => opts.onEnd?.();
  utterance.onerror = () => opts.onEnd?.();

  window.speechSynthesis.speak(utterance);

  // Safari/Chrome occasionally never fire onstart for empty/cancelled queues —
  // make sure onEnd still runs so the mic is never left paused forever.
  setTimeout(() => {
    if (!started && !window.speechSynthesis.speaking) opts.onEnd?.();
  }, 1500);
};

/** Say this text now in the given language (e.g. "gu-IN"), ignoring the voice-reply setting. */
export const speakText = (text: string, language?: string) =>
  speak(text, { lang: language, force: true });

/** True when the browser has a voice for this language (e.g. a Gujarati voice for "gu-IN"). */
export const hasVoiceFor = (lang: string): boolean => {
  if (!speechSupported()) return false;
  const v = pickVoice(lang);
  return !!v && v.lang.toLowerCase().split(/[-_]/)[0] === lang.toLowerCase().split("-")[0];
};

// Chrome loads voices asynchronously; touching getVoices() early warms the list.
if (speechSupported()) {
  try {
    window.speechSynthesis.getVoices();
  } catch {
    /* ignore */
  }
}
