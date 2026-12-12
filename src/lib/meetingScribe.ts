// Client-side pre-filter for the live meeting Scribe: only speech that looks
// like a question is sent to the AI (saves cost and noise). The AI itself
// still decides whether to answer.
//
// Chrome returns speech in the script of the chosen language: hi-IN comes back
// in Devanagari ("क्या", not "kya"), gu-IN in Gujarati script. So the word
// lists cover Devanagari, Gujarati, Roman Hindi (typed notes / en-IN speech)
// and English.

const QUESTION_WORDS = [
  // Roman Hindi / Hinglish
  "kya", "kaun", "kab", "kahan", "kaise", "kitna", "kitne", "kitni", "konsa", "kaunsa", "kyun", "kyon",
  "bakaya", "hua", "aaya", "aayi", "bheja", "bheji", "nahi", "batao", "bataiye",
  // Hindi (Devanagari)
  "क्या", "कौन", "कब", "कहाँ", "कहां", "कैसे", "कितना", "कितने", "कितनी", "कौनसा", "कौन सा", "क्यों",
  "बकाया", "हुआ", "आया", "आई", "भेजा", "भेजी", "नहीं", "बताओ", "बताइए", "बताइये",
  // Gujarati
  "શું", "કોણ", "ક્યારે", "ક્યાં", "કેવી રીતે", "કેટલું", "કેટલા", "કેટલી", "કયું", "કયો", "કેમ",
  "બાકી", "આવ્યું", "આવ્યો", "મોકલ્યું", "નહીં", "કહો",
  // English
  "what", "who", "when", "where", "how", "which", "why", "status", "pending", "outstanding", "due",
];

// "Say it again" requests: always worth sending (the AI may repeat an answer).
const REPEAT_PHRASES = ["phir se batao", "repeat karo", "kitna bola tha", "फिर से बताओ", "दोबारा बताओ", "ફરી કહો", "ફરીથી કહો", "say that again"];

const hasWord = (text: string, word: string) => {
  // Latin words must match as whole words ("who" must not match inside "whole");
  // Indic scripts have no reliable \b, so a plain substring check is used there.
  if (/^[a-z ]+$/i.test(word)) return new RegExp(`(^|[^a-z])${word}([^a-z]|$)`, "i").test(text);
  return text.includes(word);
};

/** True when a chunk of meeting speech looks like a question worth sending to the AI. */
export const isQuestionLike = (text: string) => {
  if (!text || !text.trim()) return false;
  if (/[?？]/.test(text)) return true;
  const lower = text.toLowerCase();
  if (REPEAT_PHRASES.some((p) => lower.includes(p))) return true;
  return QUESTION_WORDS.some((w) => hasWord(lower, w.toLowerCase()));
};

export const SCRIBE_LANGUAGES = [
  { value: "hi-IN", label: "Hindi" },
  { value: "gu-IN", label: "Gujarati" },
  { value: "en-IN", label: "English (India)" },
  { value: "en-US", label: "English (US)" },
];

export const scribeLanguageLabel = (value: string) => SCRIBE_LANGUAGES.find((l) => l.value === value)?.label || value;

// The last language picked in the Scribe (per browser); a meeting's own saved
// scribe_language wins over it.
const LANGUAGE_KEY = "meetingScribeLanguage";
export const getDefaultScribeLanguage = () => {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    if (saved && SCRIBE_LANGUAGES.some((l) => l.value === saved)) return saved;
  } catch {
    /* storage blocked */
  }
  return "hi-IN";
};
export const rememberScribeLanguage = (value: string) => {
  try {
    localStorage.setItem(LANGUAGE_KEY, value);
  } catch {
    /* storage blocked */
  }
};

/** One live CRM question heard in the meeting and the agent's reply — kept out of the transcript. */
export type ScribeQaEntry = { q: string; a: string; key?: string; at?: string };

/** Browser SpeechRecognition error code -> message for the Scribe (null = not worth stopping for). */
export const speechErrorMessage = (code: string): string | null => {
  switch (code) {
    case "no-speech":
    case "aborted":
      return null;
    case "not-allowed":
      return "Microphone access is blocked. Click the lock icon in the address bar → Microphone → Allow, then reload the page.";
    case "service-not-allowed":
      return "This browser does not allow live speech-to-text here. Use Google Chrome or Microsoft Edge.";
    case "audio-capture":
      return "No working microphone was found. Check that a mic is connected and not used by another app.";
    case "network":
      return "The browser's speech service can't be reached. Check the internet connection, then press Start again.";
    case "language-not-supported":
      return "This browser can't recognise the chosen language. Pick another language and press Start again.";
    default:
      return `Live speech-to-text stopped (${code}). Press Start to try again.`;
  }
};
