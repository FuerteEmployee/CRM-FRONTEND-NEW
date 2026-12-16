import i18n from "@/i18n/config";
import { languageCodeFromSetupKey } from "./languages";

// Languages offered by the language menus (top bar profile menu, customer
// login) — the ones with translation files in public/locales.
export const APP_LANGUAGES = [
  { code: "ar", name: "Arabic" },
  { code: "bg", name: "Bulgarian" },
  { code: "ca", name: "Catalan" },
  { code: "zh-CN", name: "Chinese" },
  { code: "cs", name: "Czech" },
  { code: "en", name: "English" },
  { code: "fi", name: "Finnish" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "el", name: "Greek" },
  { code: "gu", name: "Gujarati" },
  { code: "hi", name: "Hindi" },
  { code: "id", name: "Indonesia" },
  { code: "it", name: "Italian" },
  { code: "ja", name: "Japanese" },
  { code: "fa", name: "Persian" },
  { code: "pt-PT", name: "Portuguese" },
  { code: "pt-BR", name: "Portuguese (BR)" },
  { code: "ro", name: "Romanian" },
  { code: "ru", name: "Russian" },
  { code: "es", name: "Spanish" },
  { code: "uk", name: "Ukrainian" },
];

// Set once a person picks a language themselves; until then the company's
// Default Language (Setup > Settings > Localization) is used.
const USER_PICKED_KEY = "crm_language_user_set";

const CODE_ALIASES: Record<string, string> = { zh: "zh-CN", "zh-tw": "zh-TW", pt: "pt-PT", "pt-br": "pt-BR", "fr-ca": "fr" };

/** Localization "Default Language" value -> code used by the language menus (fallback "en"). */
export const appLanguageFromSetting = (setting?: string | null): string => {
  const code = languageCodeFromSetupKey(setting);
  if (!code) return "en";
  return CODE_ALIASES[code] || code;
};

// Offered by the first-time language popup and the Profile page.
export const MAIN_LANGUAGES = [
  { code: "en", name: "English", native: "English" },
  { code: "gu", name: "Gujarati", native: "ગુજરાતી" },
  { code: "hi", name: "Hindi", native: "हिंदी" },
];

export const currentAppLanguage = (): string => i18n.resolvedLanguage || i18n.language || "en";

/**
 * Saves the picked language on the logged-in person's record (staff), so it
 * follows them after logout and on other devices. Also updates the cached
 * user so a reload doesn't ask again. Silent when nobody is logged in.
 */
export const saveLanguagePreference = async (code: string) => {
  let hasToken = false;
  try {
    hasToken = !!localStorage.getItem("crm_token");
    const cached = JSON.parse(localStorage.getItem("crm_user") || "null");
    if (cached && typeof cached === "object") {
      localStorage.setItem("crm_user", JSON.stringify({ ...cached, preferred_language: code }));
    }
  } catch {
    /* storage blocked */
  }
  if (!hasToken) return;
  const { apiClient } = await import("@/api/client");
  await apiClient.put("/auth/language", { language: code });
};

/**
 * Switches the screen language. `userPicked` marks it as the person's own
 * choice (the company Default Language no longer overrides it) and, unless
 * `persist` is false, saves it on their record too.
 */
export const applyAppLanguage = (code: string, { userPicked = false, persist = userPicked } = {}) => {
  if (i18n.language !== code) i18n.changeLanguage(code);
  try {
    localStorage.setItem("crm_language", code);
    if (userPicked) localStorage.setItem(USER_PICKED_KEY, "1");
  } catch {
    /* storage blocked */
  }
  document.cookie = `crm_lang=${code}; domain=${window.location.hostname}; path=/; max-age=31536000`;
  if (persist) {
    saveLanguagePreference(code).catch(() => {
      /* offline / old server: the browser still remembers it */
    });
  }
};

/**
 * Applies the company's language settings: with "Disable Languages" = Yes
 * everyone uses the Default Language; otherwise people who never picked a
 * language themselves get the Default Language.
 */
export const applyCompanyLanguage = (defaultLanguageSetting: any, languagesDisabled: boolean) => {
  if (!defaultLanguageSetting) return;
  let picked = false;
  try {
    picked = localStorage.getItem(USER_PICKED_KEY) === "1";
  } catch {
    /* storage blocked */
  }
  if (languagesDisabled || !picked) {
    const code = appLanguageFromSetting(defaultLanguageSetting);
    if (currentAppLanguage() !== code) applyAppLanguage(code);
  }
};
