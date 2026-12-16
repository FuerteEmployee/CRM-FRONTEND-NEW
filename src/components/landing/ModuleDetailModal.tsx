import React, { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, CheckCircle2, Sparkles, ArrowRight } from "lucide-react";
import { UI_COPY, type CrmModuleSpec, type Lang } from "@/data/crmModulesCatalog";
import { tr } from "@/lib/i18nText";

const TONE_DARK: Record<string, string> = {
  blue: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  green: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  amber: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  purple: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  red: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

const TONE_LIGHT: Record<string, string> = {
  blue: "bg-blue-50 text-blue-700 border-blue-200",
  green: "bg-emerald-50 text-emerald-700 border-emerald-200",
  amber: "bg-amber-50 text-amber-700 border-amber-200",
  purple: "bg-purple-50 text-purple-700 border-purple-200",
  red: "bg-red-50 text-red-700 border-red-200",
};

export function ModuleDetailModal({
  module,
  lang,
  isLight = true,
  accentClass,
  onClose,
}: {
  module: CrmModuleSpec | null;
  lang: Lang;
  isLight?: boolean;
  accentClass?: string;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!module) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [module, onClose]);

  const toneMap = isLight ? TONE_LIGHT : TONE_DARK;

  return (
    <AnimatePresence>
      {module && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className={`fixed inset-0 z-50 flex items-center justify-center backdrop-blur-md p-4 ${
            isLight ? "bg-[#1E1B4B]/40" : "bg-slate-950/80"
          }`}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={module.name[lang]}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className={`relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl border shadow-2xl p-6 md:p-8 space-y-6 ${
              isLight
                ? "border-purple-200 bg-white text-[#0F172A]"
                : "border-slate-700/70 bg-slate-900/95 text-slate-100"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
        <div className={`h-1.5 w-28 rounded-full bg-gradient-to-r ${accentClass || "from-blue-600 to-sky-500"}`} />

        <button
          type="button"
          onClick={onClose}
          aria-label={tr("Close")}
          className={`absolute top-5 right-5 rounded-full p-2 transition-colors ${
            isLight
              ? "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              : "text-slate-400 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <X className="h-5 w-5" />
        </button>

        {/* Title */}
        <div>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border mb-3 ${
              isLight
                ? "bg-blue-50 text-blue-700 border-blue-200"
                : "bg-blue-500/15 text-blue-300 border-blue-500/30"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {module.badge[lang]}
          </span>
          <h3 className={`text-2xl md:text-3xl font-bold tracking-tight ${isLight ? "text-slate-900" : "text-white"}`}>
            {module.name[lang]}
          </h3>
          <p className={`text-sm md:text-base mt-1.5 ${isLight ? "text-slate-600" : "text-slate-300"}`}>
            {module.tagline[lang]}
          </p>
        </div>

        {/* What It Does */}
        <div
          className={`rounded-2xl border p-4 md:p-5 ${
            isLight ? "border-slate-200 bg-slate-50" : "border-slate-800 bg-slate-950/60"
          }`}
        >
          <div className={`text-xs font-bold uppercase tracking-wider mb-1.5 ${isLight ? "text-blue-600" : "text-blue-400"}`}>
            {UI_COPY.whatItDoes[lang]}
          </div>
          <p className={`text-sm md:text-base leading-relaxed ${isLight ? "text-slate-700" : "text-slate-200"}`}>
            {module.whatItDoes[lang]}
          </p>
        </div>

        {/* How It Works (3 Steps) */}
        <div>
          <div className={`text-xs font-bold uppercase tracking-wider mb-3 ${isLight ? "text-emerald-600" : "text-emerald-400"}`}>
            {UI_COPY.howToUse[lang]}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {module.howItWorks.map((step, i) => (
              <div
                key={i}
                className={`rounded-2xl border p-4 flex flex-col gap-2 ${
                  isLight ? "border-slate-200 bg-white shadow-sm" : "border-slate-800 bg-slate-800/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold ${
                      isLight
                        ? "bg-blue-50 border-blue-200 text-blue-700"
                        : "bg-blue-600/30 border-blue-400/40 text-blue-200"
                    }`}
                  >
                    {i + 1}
                  </span>
                  {i < 2 && (
                    <ArrowRight className={`h-3.5 w-3.5 hidden md:block ${isLight ? "text-slate-300" : "text-slate-600"}`} />
                  )}
                </div>
                <p className={`text-xs md:text-sm leading-relaxed ${isLight ? "text-slate-700" : "text-slate-200"}`}>
                  {step[lang]}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* UI Mockup + Highlights */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div
            className={`rounded-2xl border p-4 space-y-3 ${
              isLight ? "border-slate-200 bg-slate-50" : "border-slate-800 bg-slate-950/70"
            }`}
          >
            <div className={`text-xs font-bold uppercase tracking-wider ${isLight ? "text-sky-600" : "text-cyan-400"}`}>
              {UI_COPY.livePreview[lang]} — {module.previewMock.title[lang]}
            </div>
            <div className="space-y-2.5">
              {module.previewMock.rows.map((row, idx) => (
                <div
                  key={idx}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                    isLight ? "bg-white border-slate-200" : "bg-slate-900/90 border-slate-800"
                  }`}
                >
                  <span className={`text-xs ${isLight ? "text-slate-700" : "text-slate-300"}`}>
                    {row.label[lang]}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border whitespace-nowrap ${
                      toneMap[row.tone || "blue"]
                    }`}
                  >
                    {row.value[lang]}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div
            className={`rounded-2xl border p-4 space-y-3 ${
              isLight ? "border-slate-200 bg-slate-50" : "border-slate-800 bg-slate-950/70"
            }`}
          >
            <div className={`text-xs font-bold uppercase tracking-wider ${isLight ? "text-amber-600" : "text-amber-400"}`}>
              {UI_COPY.keyHighlights[lang]}
            </div>
            <ul className="space-y-2.5">
              {module.highlights.map((item, idx) => (
                <li
                  key={idx}
                  className={`flex items-start gap-2 text-xs md:text-sm ${
                    isLight ? "text-slate-700" : "text-slate-200"
                  }`}
                >
                  <CheckCircle2 className={`h-4 w-4 shrink-0 mt-0.5 ${isLight ? "text-emerald-600" : "text-emerald-400"}`} />
                  <span>{item[lang]}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
