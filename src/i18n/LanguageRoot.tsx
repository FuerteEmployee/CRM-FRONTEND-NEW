import { Fragment, useEffect, useState, type ReactNode } from "react";
import i18n from "./config";

/**
 * Re-mounts the screens when the language changes (or its translations finish
 * loading), so every tr("…") — also those outside components, like column
 * lists — shows the new language. Data stays cached (React Query), so this
 * only redraws.
 */
export function LanguageRoot({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState(() => i18n.language || "en");
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    const onChange = (l: string) => setLang(l);
    // First load of a language's files after start-up (not for English: the
    // English text is already on screen).
    const onLoaded = () => {
      if (!String(i18n.language || "en").startsWith("en")) setLoads((n) => n + 1);
    };
    i18n.on("languageChanged", onChange);
    i18n.on("loaded", onLoaded);
    return () => {
      i18n.off("languageChanged", onChange);
      i18n.off("loaded", onLoaded);
    };
  }, []);

  return <Fragment key={`${lang}:${loads}`}>{children}</Fragment>;
}
