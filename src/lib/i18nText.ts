import i18n from "@/i18n/config";

// Screen text translation where the English text itself is the key:
//   tr("Save")  ->  "સેવ કરો" (gu) / "सेव करें" (hi) / "Save" (en or missing)
// Translations live in public/locales/<lang>/ui.json (flat: "English": "…"),
// filled by scripts/i18n-translate.mjs. A missing entry shows the English
// text, so nothing ever breaks. Variables: tr("{{n}} tasks", { n: 3 }).
// Works outside components too (column lists, toasts): the app re-mounts when
// the language changes (see i18n/LanguageRoot.tsx).
const OPTS = { ns: "ui", keySeparator: false, nsSeparator: false } as const;

// English text with {{name}} filled in — used when i18n isn't ready.
const fill = (text: string, vars?: Record<string, unknown>) =>
  vars ? text.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (k in vars ? String(vars[k] ?? "") : m)) : text;

export const tr = (text: string, vars?: Record<string, unknown>): string => {
  if (!text) return text;
  try {
    if (!i18n.isInitialized) return fill(text, vars);
    const out = i18n.t(text, { ...OPTS, defaultValue: text, ...(vars || {}) });
    return typeof out === "string" && out ? out : fill(text, vars);
  } catch {
    return fill(text, vars);
  }
};
