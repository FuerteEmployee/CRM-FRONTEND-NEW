import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion, useInView } from "framer-motion";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  Target, IndianRupee, FolderKanban, Users, ShieldCheck, Server,
  Sparkles, FileCheck2, Receipt, TrendingUp, PhoneCall, Building2,
  FileText, ShoppingBag, Video, ScanFace, Wallet, KeyRound,
  LifeBuoy, SlidersHorizontal, ArrowRight, Globe, Layers, Lock,
  Palette, Search, BarChart3,
} from "lucide-react";
import {
  LANDING_THEMES,
  CRM_PILLARS,
  CRM_MODULES,
  BUSINESS_FLOW_STEPS,
  HERO_COUNTERS,
  ANALYTICS_REVENUE_SERIES,
  ANALYTICS_MODULE_ADOPTION,
  UI_COPY,
  type CrmModuleSpec,
  type Lang,
  type ThemeId,
} from "@/data/crmModulesCatalog";
import { ModuleDetailModal } from "@/components/landing/ModuleDetailModal";
import { tr } from "@/lib/i18nText";

gsap.registerPlugin(ScrollTrigger);

// Lazy-load 3D WebGL scenes for optimal initial load performance
const Hero3DDashboardScene = lazy(() => import("@/components/landing/Hero3DDashboardScene"));
const CrmThreeUniverse = lazy(() =>
  import("@/components/landing/CrmThreeUniverse").then((m) => ({ default: m.CrmThreeUniverse }))
);

const ICON_MAP: Record<string, React.ElementType> = {
  Target,
  IndianRupee,
  FolderKanban,
  Users,
  ShieldCheck,
  Server,
  Sparkles,
  FileCheck2,
  Receipt,
  TrendingUp,
  PhoneCall,
  Building2,
  FileText,
  ShoppingBag,
  Video,
  ScanFace,
  Wallet,
  KeyRound,
  LifeBuoy,
  SlidersHorizontal,
};

function useReducedMotionFlag() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return reduced;
}

function AnimatedCounter({
  target,
  suffix,
  reducedMotion,
}: {
  target: number;
  suffix: string;
  reducedMotion: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const [val, setVal] = useState(reducedMotion ? target : 0);

  useEffect(() => {
    if (reducedMotion) {
      setVal(target);
      return;
    }
    if (!inView) return;
    let raf = 0;
    const start = performance.now();
    const duration = 950;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [inView, target, reducedMotion]);

  return (
    <span ref={ref}>
      {val}
      {suffix}
    </span>
  );
}

function TiltModuleCard({
  mod,
  lang,
  isLight,
  accentClass,
  hoverBorderClass,
  linkTextClass,
  reducedMotion,
  onInspect,
}: {
  mod: CrmModuleSpec;
  lang: Lang;
  isLight: boolean;
  accentClass: string;
  hoverBorderClass: string;
  linkTextClass: string;
  reducedMotion: boolean;
  onInspect: () => void;
}) {
  const Icon = ICON_MAP[mod.iconName] || Layers;

  return (
    <motion.div
      layout
      whileHover={reducedMotion ? undefined : { y: -6, scale: 1.01 }}
      transition={{ type: "spring", stiffness: 320, damping: 24 }}
      onClick={onInspect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onInspect();
        }
      }}
      className={`module-card group cursor-pointer rounded-3xl border p-6 transition-all flex flex-col justify-between gap-5 ${
        isLight
          ? `border-purple-100/90 bg-white/80 backdrop-blur-xl hover:bg-white ${hoverBorderClass} shadow-[0_14px_40px_-14px_rgba(105,56,239,0.12)] hover:shadow-[0_22px_55px_-14px_rgba(105,56,239,0.22)]`
          : `border-slate-800/90 bg-slate-900/75 hover:bg-slate-900 ${hoverBorderClass} shadow-xl shadow-black/40`
      }`}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className={`p-3 rounded-2xl bg-gradient-to-br ${accentClass} text-white shadow-md transition-transform duration-300 group-hover:scale-110`}>
            <Icon className="h-5 w-5" />
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
              isLight
                ? "bg-[#F7F5FF] text-[#6938EF] border-purple-200"
                : "bg-slate-800/90 text-slate-300 border-slate-700"
            }`}
          >
            {mod.badge[lang]}
          </span>
        </div>

        <div>
          <h3 className={`text-lg font-bold transition-colors ${isLight ? "text-[#0F172A]" : "text-white"}`}>
            {mod.name[lang]}
          </h3>
          <p className={`text-xs font-semibold mt-1 ${linkTextClass}`}>{mod.tagline[lang]}</p>
          <p className={`text-sm leading-relaxed mt-2.5 ${isLight ? "text-slate-600" : "text-slate-300/90"}`}>
            {mod.whatItDoes[lang]}
          </p>
        </div>

        <div
          className={`rounded-2xl border p-3 space-y-1.5 ${
            isLight ? "bg-[#F7F5FF]/85 border-purple-100" : "bg-slate-950/65 border-slate-800/80"
          }`}
        >
          {mod.howItWorks.map((step, i) => (
            <div key={i} className={`flex items-start gap-2 text-xs ${isLight ? "text-slate-700" : "text-slate-300"}`}>
              <span
                className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full font-bold text-[10px] mt-0.5 ${
                  isLight ? "bg-purple-100 text-[#6938EF]" : "bg-slate-800 text-slate-200"
                }`}
              >
                {i + 1}
              </span>
              <span className="line-clamp-2">{step[lang]}</span>
            </div>
          ))}
        </div>
      </div>

      <div
        className={`pt-2 border-t flex items-center justify-between text-xs font-semibold ${
          isLight ? "border-purple-100" : "border-slate-800/80"
        } ${linkTextClass}`}
      >
        <span>{UI_COPY.inspectBtn[lang]}</span>
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1.5" />
      </div>
    </motion.div>
  );
}

export interface Modules3DLandingProps {
  brandName?: string;
  loginUrl?: string;
  signupUrl?: string;
}

export default function Modules3DLanding({
  brandName = "Fuerte CRM",
  loginUrl = "/admin/login",
  signupUrl = "/welcome",
}: Modules3DLandingProps) {
  const reducedMotion = useReducedMotionFlag();
  const [lang, setLang] = useState<Lang>(() => {
    try {
      return localStorage.getItem("crm_modules_lang") === "gu" ? "gu" : "en";
    } catch {
      return "en";
    }
  });
  const [themeId, setThemeId] = useState<ThemeId>(() => {
    try {
      const t = localStorage.getItem("crm_modules_theme_v3");
      return t === "crm" || t === "crmDark" ? t : "purple";
    } catch {
      return "purple";
    }
  });
  const [activePillarId, setActivePillarId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedModule, setSelectedModule] = useState<CrmModuleSpec | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const theme = LANDING_THEMES[themeId];
  const isLight = theme.isLight;

  useEffect(() => {
    try {
      localStorage.setItem("crm_modules_lang", lang);
    } catch {
      /* ignore */
    }
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem("crm_modules_theme_v3", themeId);
    } catch {
      /* ignore */
    }
  }, [themeId]);

  useEffect(() => {
    if (reducedMotion) return;
    const ctx = gsap.context(() => {
      gsap.to(".scroll-progress-bar", {
        scaleX: 1,
        ease: "none",
        scrollTrigger: {
          trigger: rootRef.current,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.25,
        },
      });

      gsap.from(".hero-stagger", {
        y: 26,
        opacity: 0,
        duration: 0.72,
        stagger: 0.09,
        ease: "power3.out",
        clearProps: "transform",
      });

      gsap.to(".aurora-orb-a", {
        x: 50,
        y: -35,
        scale: 1.1,
        duration: 7,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
      gsap.to(".aurora-orb-b", {
        x: -45,
        y: 30,
        scale: 1.12,
        duration: 8.2,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });

      gsap.utils.toArray<HTMLElement>(".reveal-heading").forEach((heading) => {
        gsap.from(heading, {
          y: 24,
          opacity: 0,
          duration: 0.65,
          ease: "power3.out",
          clearProps: "transform",
          scrollTrigger: { trigger: heading, start: "top 85%", once: true },
        });
      });

      gsap.from(".flow-step-card", {
        scrollTrigger: { trigger: ".flow-section", start: "top 80%", once: true },
        y: 34,
        opacity: 0,
        duration: 0.65,
        stagger: 0.1,
        ease: "power3.out",
        clearProps: "transform",
      });

      gsap.fromTo(
        ".flow-connector-fill",
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: "power2.out",
          duration: 1.0,
          scrollTrigger: { trigger: ".flow-section", start: "top 75%", once: true },
        }
      );

      gsap.from(".analytics-card", {
        scrollTrigger: { trigger: ".analytics-section", start: "top 82%", once: true },
        y: 28,
        opacity: 0,
        duration: 0.65,
        stagger: 0.14,
        ease: "power3.out",
        clearProps: "transform",
      });

      gsap.from(".spotlight-card", {
        scrollTrigger: { trigger: ".spotlight-section", start: "top 82%", once: true },
        y: 28,
        opacity: 0,
        duration: 0.65,
        stagger: 0.15,
        ease: "power3.out",
        clearProps: "transform",
      });
    }, rootRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  const pillarMap = useMemo(() => new Map(CRM_PILLARS.map((p) => [p.id, p])), []);

  const visibleModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CRM_MODULES.filter((m) => {
      if (activePillarId !== "all" && m.pillarId !== activePillarId) return false;
      if (!q) return true;
      return (
        m.name.en.toLowerCase().includes(q) ||
        m.name.gu.toLowerCase().includes(q) ||
        m.tagline.en.toLowerCase().includes(q) ||
        m.whatItDoes.en.toLowerCase().includes(q) ||
        m.badge.en.toLowerCase().includes(q)
      );
    });
  }, [activePillarId, searchQuery]);

  const activePillar = activePillarId !== "all" ? pillarMap.get(activePillarId) : null;
  const isInternalRoute = (url: string) => url.startsWith("/");

  const stageFallback = (
    <div
      className={`h-[420px] md:h-[500px] w-full rounded-3xl border flex items-center justify-center text-sm ${
        isLight ? "border-purple-200 bg-[#F7F5FF] text-[#6938EF]" : "border-slate-800 bg-slate-900 text-purple-300"
      }`}
    >
      {tr("Loading 3D Experience...")}
    </div>
  );

  return (
    <div
      ref={rootRef}
      style={{ fontFamily: "'Nirmala UI', 'Shruti', 'Inter', system-ui, sans-serif" }}
      className={`relative min-h-screen overflow-x-hidden transition-colors duration-300 ${
        isLight
          ? "bg-gradient-to-b from-white via-[#F7F5FF]/75 to-white text-[#0F172A] selection:bg-purple-100 selection:text-[#1E1B4B]"
          : "bg-[#05070e] text-slate-100 selection:bg-purple-500/30 selection:text-white"
      }`}
    >
      {/* Top Scroll Progress Bar */}
      <div className="fixed top-0 left-0 right-0 z-50 h-1 bg-transparent pointer-events-none">
        <div className={`scroll-progress-bar h-full w-full origin-left scale-x-0 bg-gradient-to-r ${theme.gradientTitle}`} />
      </div>

      {/* Soft Lavender / Purple Ambient Orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className={`aurora-orb-a absolute -top-24 -right-24 h-[420px] w-[420px] rounded-full blur-3xl transition-colors duration-700 ${theme.orbA}`} />
        <div className={`aurora-orb-b absolute top-1/3 -left-32 h-[460px] w-[460px] rounded-full blur-3xl transition-colors duration-700 ${theme.orbB}`} />
      </div>

      {/* Top Glass Header */}
      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-xl transition-colors ${
          isLight ? "border-purple-100/80 bg-white/80" : "border-slate-800/80 bg-[#05070e]/85"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-2 md:gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <div
              style={{ backgroundColor: theme.coreHex }}
              className="h-9 w-9 rounded-xl flex items-center justify-center font-extrabold text-white shadow-md shadow-purple-500/20 transition-colors duration-500"
            >
              {brandName.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className={`font-bold text-sm md:text-base tracking-tight ${isLight ? "text-[#0F172A]" : "text-white"}`}>
                {brandName}
              </div>
              <div className={`text-[10px] uppercase tracking-widest font-semibold ${theme.primaryText}`}>
                {UI_COPY.navModules[lang]}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            {/* 3-Theme Switcher */}
            <div
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${
                isLight ? "border-purple-100 bg-[#F7F5FF]" : "border-slate-700/80 bg-slate-900/90"
              }`}
              title={tr("Color Theme")}
            >
              <Palette className="h-3.5 w-3.5 text-slate-400" />
              {(Object.keys(LANDING_THEMES) as ThemeId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-label={`Theme ${LANDING_THEMES[id].label.en}`}
                  onClick={() => setThemeId(id)}
                  style={{
                    backgroundColor: id === "crmDark" ? "#1e1b4b" : LANDING_THEMES[id].coreHex,
                  }}
                  className={`h-4 w-4 rounded-full border border-white/70 transition-transform ${
                    themeId === id
                      ? isLight
                        ? "ring-2 ring-[#6938EF] scale-110"
                        : "ring-2 ring-white scale-110"
                      : "opacity-65 hover:opacity-100"
                  }`}
                />
              ))}
            </div>

            {/* Bilingual Language Toggle */}
            <div
              className={`inline-flex items-center rounded-full border p-0.5 ${
                isLight ? "border-purple-100 bg-[#F7F5FF]" : "border-slate-700 bg-slate-900"
              }`}
              role="group"
              aria-label={tr("Language toggle")}
            >
              <button
                type="button"
                onClick={() => setLang("en")}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  lang === "en"
                    ? `${theme.primaryBg} text-white shadow`
                    : isLight
                    ? "text-slate-600 hover:text-[#0F172A]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tr("EN")}
              </button>
              <button
                type="button"
                onClick={() => setLang("gu")}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  lang === "gu"
                    ? `${theme.primaryBg} text-white shadow`
                    : isLight
                    ? "text-slate-600 hover:text-[#0F172A]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                ગુજરાતી
              </button>
            </div>

            {isInternalRoute(signupUrl) ? (
              <Link
                to={signupUrl}
                className={`hidden md:inline-flex items-center px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  isLight ? "text-slate-600 hover:text-[#6938EF] hover:bg-[#F7F5FF]" : "text-slate-300 hover:text-white hover:bg-slate-800"
                }`}
              >
                {UI_COPY.navPlans[lang]}
              </Link>
            ) : (
              <a
                href={signupUrl}
                className={`hidden md:inline-flex items-center px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  isLight ? "text-slate-600 hover:text-[#6938EF] hover:bg-[#F7F5FF]" : "text-slate-300 hover:text-white hover:bg-slate-800"
                }`}
              >
                {UI_COPY.navPlans[lang]}
              </a>
            )}

            {isInternalRoute(loginUrl) ? (
              <Link
                to={loginUrl}
                className={`inline-flex items-center px-4 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  isLight ? "bg-[#0F172A] text-white hover:bg-[#1E1B4B]" : "bg-white text-slate-950 hover:bg-slate-200"
                }`}
              >
                {UI_COPY.navLogin[lang]}
              </Link>
            ) : (
              <a
                href={loginUrl}
                className={`inline-flex items-center px-4 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  isLight ? "bg-[#0F172A] text-white hover:bg-[#1E1B4B]" : "bg-white text-slate-950 hover:bg-slate-200"
                }`}
              >
                {UI_COPY.navLogin[lang]}
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section with Interactive 3D CRM Dashboard (React Three Fiber + Drei) */}
      <section className="relative z-10 pt-10 pb-16 px-4 md:px-6 max-w-7xl mx-auto">
        <div className="text-center max-w-3xl mx-auto space-y-4 mb-8">
          <div className={`hero-stagger inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-semibold ${theme.pillBg}`}>
            <Globe className="h-3.5 w-3.5" />
            {UI_COPY.heroPill[lang]}
          </div>
          <h1 className="hero-stagger text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-tight">
            <span className={isLight ? "text-[#0F172A]" : "text-white"}>{UI_COPY.heroTitleA[lang]} </span>
            <span className={`bg-gradient-to-r ${theme.gradientTitle} bg-clip-text text-transparent`}>
              {UI_COPY.heroTitleB[lang]}
            </span>
          </h1>
          <p className={`hero-stagger text-sm md:text-lg leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}`}>
            {UI_COPY.heroSub[lang]}
          </p>

          {/* Animated Number Counter Pills */}
          <div className="hero-stagger flex flex-wrap justify-center gap-3 pt-2">
            {HERO_COUNTERS.map((cnt) => (
              <motion.div
                key={cnt.id}
                whileHover={reducedMotion ? undefined : { y: -4 }}
                className={`rounded-2xl border backdrop-blur-xl px-5 py-2.5 text-left ${
                  isLight
                    ? "border-purple-100 bg-white/85 shadow-[0_10px_30px_-10px_rgba(105,56,239,0.14)]"
                    : "border-slate-800 bg-slate-900/80 shadow-lg"
                }`}
              >
                <div className={`text-lg font-extrabold tracking-tight ${theme.primaryText}`}>
                  <AnimatedCounter target={cnt.target} suffix={cnt.suffix} reducedMotion={reducedMotion} />
                </div>
                <div className={`text-[11px] font-medium ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                  {cnt.label[lang]}
                </div>
              </motion.div>
            ))}
          </div>

          <div className="hero-stagger flex flex-wrap justify-center gap-3 pt-3">
            <a
              href="#module-explorer"
              className={`inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-bold text-white ${theme.primaryBg} ${theme.primaryHover} shadow-lg shadow-purple-600/25 transition-all`}
            >
              {UI_COPY.exploreCta[lang]}
              <ArrowRight className="h-4 w-4" />
            </a>
            {isInternalRoute(signupUrl) ? (
              <Link
                to={signupUrl}
                className={`inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-semibold border transition-all ${
                  isLight
                    ? "border-purple-200 bg-white/90 hover:bg-[#F7F5FF] text-[#1E1B4B]"
                    : "border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-100"
                }`}
              >
                {UI_COPY.trialCta[lang]}
              </Link>
            ) : (
              <a
                href={signupUrl}
                className={`inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-semibold border transition-all ${
                  isLight
                    ? "border-purple-200 bg-white/90 hover:bg-[#F7F5FF] text-[#1E1B4B]"
                    : "border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-100"
                }`}
              >
                {UI_COPY.trialCta[lang]}
              </a>
            )}
          </div>
        </div>

        {/* Lazy-loaded Interactive 3D CRM Dashboard (React Three Fiber + Drei) */}
        <div className="hero-stagger">
          <Suspense fallback={stageFallback}>
            <Hero3DDashboardScene lang={lang} themeId={themeId} />
          </Suspense>
        </div>
      </section>

      {/* End-to-End Business Flow (GSAP ScrollTrigger + Connector) */}
      <section
        className={`flow-section relative z-10 py-16 px-4 md:px-6 border-y ${
          isLight ? "border-purple-100 bg-[#F7F5FF]/70" : "border-slate-800/70 bg-slate-900/35"
        }`}
      >
        <div className="max-w-7xl mx-auto">
          <div className="reveal-heading text-center max-w-2xl mx-auto mb-10">
            <h2 className={`text-2xl md:text-4xl font-bold tracking-tight ${isLight ? "text-[#0F172A]" : "text-white"}`}>
              {UI_COPY.flowTitle[lang]}
            </h2>
            <p className={`text-sm md:text-base mt-2 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
              {UI_COPY.flowSub[lang]}
            </p>
          </div>

          <div className="relative">
            <div className={`hidden lg:block absolute top-8 left-8 right-8 h-0.5 overflow-hidden ${isLight ? "bg-purple-200" : "bg-slate-800"}`}>
              <div className={`flow-connector-fill h-full w-full origin-left bg-gradient-to-r ${theme.gradientTitle}`} />
            </div>

            <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {BUSINESS_FLOW_STEPS.map((s) => {
                const Icon = ICON_MAP[s.iconName] || Sparkles;
                return (
                  <motion.div
                    key={s.step}
                    whileHover={reducedMotion ? undefined : { y: -4 }}
                    className={`flow-step-card rounded-3xl border p-5 flex flex-col gap-3 backdrop-blur-xl ${
                      isLight
                        ? "border-purple-100 bg-white/90 shadow-[0_12px_32px_-12px_rgba(105,56,239,0.12)]"
                        : "border-slate-800 bg-slate-950/90 shadow-lg"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className={`p-2.5 rounded-xl border ${s.color}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-mono font-bold text-slate-400">{tr("STEP")} {s.step}</span>
                    </div>
                    <h3 className={`text-base font-bold ${isLight ? "text-[#0F172A]" : "text-white"}`}>{s.title[lang]}</h3>
                    <p className={`text-xs leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}`}>{s.desc[lang]}</p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Live Analytics Visualization Section (Recharts) */}
      <section className="analytics-section relative z-10 py-16 px-4 md:px-6 max-w-7xl mx-auto">
        <div className="reveal-heading text-center max-w-2xl mx-auto mb-10">
          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold mb-3 ${theme.pillBg}`}>
            <BarChart3 className="h-3.5 w-3.5" />
            {lang === "gu" ? "રીઅલ-ટાઇમ CRM એનાલિટિક્સ" : "Real-Time CRM Analytics"}
          </div>
          <h2 className={`text-2xl md:text-4xl font-bold tracking-tight ${isLight ? "text-[#0F172A]" : "text-white"}`}>
            {lang === "gu" ? "રેવન્યુ, લીડ્સ અને મોડ્યુલ ગ્રોથ જુઓ" : "Track Revenue, Leads & Team Velocity"}
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div
            className={`analytics-card rounded-3xl border p-6 backdrop-blur-xl ${
              isLight
                ? "border-purple-100 bg-white/85 shadow-[0_18px_45px_-15px_rgba(105,56,239,0.12)]"
                : "border-slate-800 bg-slate-900/80"
            }`}
          >
            <h3 className={`text-sm font-bold mb-4 ${isLight ? "text-[#1E1B4B]" : "text-white"}`}>
              {lang === "gu" ? "માસિક લીડ્સ અને કન્વર્ઝન ગ્રોથ" : "Monthly Lead & Conversion Growth"}
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={ANALYTICS_REVENUE_SERIES}>
                  <defs>
                    <linearGradient id="purpleFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={theme.coreHex} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={theme.coreHex} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={isLight ? "#EDE9FE" : "#1e293b"} />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="leads"
                    stroke={theme.coreHex}
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#purpleFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="converted"
                    stroke={theme.wireHex}
                    strokeWidth={2.5}
                    fillOpacity={0.12}
                    fill={theme.wireHex}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div
            className={`analytics-card rounded-3xl border p-6 backdrop-blur-xl ${
              isLight
                ? "border-purple-100 bg-white/85 shadow-[0_18px_45px_-15px_rgba(105,56,239,0.12)]"
                : "border-slate-800 bg-slate-900/80"
            }`}
          >
            <h3 className={`text-sm font-bold mb-4 ${isLight ? "text-[#1E1B4B]" : "text-white"}`}>
              {lang === "gu" ? "મોડ્યુલ મુજબ ટીમ એડોપ્શન (%)" : "Module Adoption & Efficiency (%)"}
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ANALYTICS_MODULE_ADOPTION}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isLight ? "#EDE9FE" : "#1e293b"} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="score" fill={theme.coreHex} radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 3D Orbiting CRM Pillars */}
      <section className="relative z-10 py-10 px-4 md:px-6 max-w-7xl mx-auto">
        <div className="reveal-heading text-center max-w-2xl mx-auto mb-6">
          <h2 className={`text-2xl md:text-3xl font-bold tracking-tight ${isLight ? "text-[#0F172A]" : "text-white"}`}>
            {lang === "gu" ? "3D મોડ્યુલ યુનિવર્સ — ક્લિક કરીને એક્સપ્લોર કરો" : "Interactive 3D CRM Universe"}
          </h2>
          <p className={`text-xs md:text-sm mt-1.5 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
            {UI_COPY.dragHint[lang]}
          </p>
        </div>
        <Suspense fallback={stageFallback}>
          <CrmThreeUniverse
            lang={lang}
            themeId={themeId}
            activePillarId={activePillarId}
            onSelectPillar={(id) => {
              setActivePillarId(id);
              if (id !== "all") {
                document.getElementById("module-explorer")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }
            }}
          />
        </Suspense>
      </section>

      {/* Interactive Module Explorer */}
      <section id="module-explorer" className="relative z-10 py-16 px-4 md:px-6 max-w-7xl mx-auto">
        <div className="reveal-heading text-center max-w-2xl mx-auto mb-8">
          <h2 className={`text-2xl md:text-4xl font-bold tracking-tight ${isLight ? "text-[#0F172A]" : "text-white"}`}>
            {UI_COPY.explorerTitle[lang]}
          </h2>
          <p className={`text-sm md:text-base mt-2 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
            {UI_COPY.explorerSub[lang]}
          </p>
        </div>

        {/* Search + Pillar Filter Tabs */}
        <div className="flex flex-col items-center gap-4 mb-8">
          <div className="relative w-full max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={UI_COPY.searchPlaceholder[lang]}
              className={`w-full pl-10 pr-4 py-2.5 rounded-full border text-xs md:text-sm focus:outline-none ${
                isLight
                  ? "bg-white border-purple-200 text-[#0F172A] placeholder:text-slate-400 focus:border-[#6938EF] shadow-sm"
                  : "bg-slate-900/90 border-slate-700 text-white placeholder:text-slate-500 focus:border-purple-400"
              }`}
            />
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => setActivePillarId("all")}
              className={`px-4 py-2 rounded-full text-xs font-semibold border transition-all ${
                activePillarId === "all"
                  ? isLight
                    ? "bg-[#0F172A] text-white border-[#0F172A] shadow-md"
                    : "bg-white text-slate-950 border-white shadow-lg"
                  : isLight
                  ? "bg-white text-slate-700 border-purple-200 hover:border-[#6938EF]"
                  : "bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500"
              }`}
            >
              {UI_COPY.allPillars[lang]} ({CRM_MODULES.length})
            </button>
            {CRM_PILLARS.map((p) => {
              const Icon = ICON_MAP[p.iconName] || Layers;
              const active = activePillarId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActivePillarId(p.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border transition-all ${
                    active
                      ? `${theme.primaryBg} text-white border-transparent shadow-md`
                      : isLight
                      ? "bg-white text-slate-700 border-purple-200 hover:border-[#6938EF]"
                      : "bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {p.shortLabel[lang]}
                </button>
              );
            })}
          </div>
        </div>

        {activePillar && (
          <div
            className={`mb-8 rounded-2xl border ${theme.borderAccent} p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
              isLight ? "bg-[#F7F5FF]" : "bg-slate-900/60"
            }`}
          >
            <div>
              <h3 className={`text-base md:text-lg font-bold ${isLight ? "text-[#0F172A]" : "text-white"}`}>
                {activePillar.title[lang]}
              </h3>
              <p className={`text-xs md:text-sm mt-0.5 ${isLight ? "text-slate-600" : "text-slate-300"}`}>
                {activePillar.summary[lang]}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePillarId("all")}
              className={`text-xs font-semibold ${theme.primaryText} hover:underline self-start md:self-auto`}
            >
              {UI_COPY.allPillars[lang]} →
            </button>
          </div>
        )}

        {/* Module Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleModules.map((mod) => {
            const pillar = pillarMap.get(mod.pillarId);
            return (
              <TiltModuleCard
                key={mod.id}
                mod={mod}
                lang={lang}
                isLight={isLight}
                accentClass={pillar?.accentClass || "from-[#6938EF] to-[#8B5CF6]"}
                hoverBorderClass={theme.hoverBorder}
                linkTextClass={theme.primaryText}
                reducedMotion={reducedMotion}
                onInspect={() => setSelectedModule(mod)}
              />
            );
          })}
        </div>
      </section>

      {/* Spotlight: Credentials Vault & Multi-Server Control */}
      <section className="spotlight-section relative z-10 py-12 px-4 md:px-6 max-w-7xl mx-auto">
        <h2 className={`reveal-heading text-xl md:text-3xl font-bold text-center mb-8 ${isLight ? "text-[#0F172A]" : "text-white"}`}>
          {UI_COPY.spotlightTitle[lang]}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <motion.div
            whileHover={reducedMotion ? undefined : { y: -4 }}
            className={`spotlight-card rounded-3xl border p-6 md:p-8 space-y-3 backdrop-blur-xl ${
              isLight
                ? "border-purple-200 bg-gradient-to-br from-white to-[#F7F5FF] shadow-[0_14px_40px_-14px_rgba(105,56,239,0.12)]"
                : "border-purple-500/30 bg-gradient-to-br from-slate-900 to-purple-950/30"
            }`}
          >
            <div className={`inline-flex p-2.5 rounded-xl border ${theme.pillBg}`}>
              <Lock className="h-5 w-5" />
            </div>
            <h3 className={`text-xl font-bold ${isLight ? "text-[#0F172A]" : "text-white"}`}>
              {lang === "gu" ? "🔐 Credentials, 2FA અને Card Vault" : "🔐 Credentials, 2FA & Card Vault"}
            </h3>
            <p className={`text-sm leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}`}>
              {lang === "gu"
                ? "Passwords, Debit/Credit Cards, 30s auto-hide view, બિલ્ટ-ઇન 6-આંકડાનો Live 2FA કોડ, encrypted ફાઇલો અને છેલ્લા 10 જૂના passwords ની રિકવરી — બધું AES-256-GCM સુરક્ષા સાથે."
                : "Store passwords, debit/credit cards with 30s auto-hide reveal, built-in 6-digit Live 2FA authenticator codes, encrypted key files, and last 10 old password recovery under AES-256-GCM encryption."}
            </p>
          </motion.div>

          <motion.div
            whileHover={reducedMotion ? undefined : { y: -4 }}
            className={`spotlight-card rounded-3xl border ${theme.borderAccent} p-6 md:p-8 space-y-3 backdrop-blur-xl ${
              isLight
                ? "bg-gradient-to-br from-white to-[#F7F5FF] shadow-[0_14px_40px_-14px_rgba(105,56,239,0.12)]"
                : "bg-gradient-to-br from-slate-900 to-indigo-950/30"
            }`}
          >
            <div className={`inline-flex p-2.5 rounded-xl border ${theme.pillBg}`}>
              <Server className="h-5 w-5" />
            </div>
            <h3 className={`text-xl font-bold ${isLight ? "text-[#0F172A]" : "text-white"}`}>
              {lang === "gu" ? "🌐 Multi-Server Super Admin Console" : "🌐 Multi-Server Super Admin Console"}
            </h3>
            <p className={`text-sm leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}`}>
              {lang === "gu"
                ? "અલગ-અલગ ક્લાયન્ટ સર્વર્સ પર ચાલતા બધા CRM માંથી Leads, Tasks, Staff, Clients, Projects અને Finance નો લાઇવ ડેટા એક જ Super Admin ડેશબોર્ડમાં જુઓ અને CSV export કરો."
                : "Manage multiple dedicated client CRM servers from a single master Super Admin dashboard — aggregating Leads, Tasks, Staff, Clients, Finance & Projects with read-only drill-down and CSV exports."}
            </p>
          </motion.div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="relative z-10 py-16 px-4 md:px-6 max-w-5xl mx-auto">
        <div
          className={`rounded-3xl border ${theme.borderAccent} p-8 md:p-12 text-center space-y-5 shadow-2xl ${
            isLight
              ? "bg-gradient-to-r from-[#6938EF] via-[#7C3AED] to-[#8B5CF6] text-white"
              : "bg-gradient-to-r from-slate-900 via-[#1E1B4B] to-slate-900 text-white"
          }`}
        >
          <h2 className="text-2xl md:text-4xl font-extrabold">{UI_COPY.bottomTitle[lang]}</h2>
          <p className={`text-sm md:text-base max-w-2xl mx-auto ${isLight ? "text-purple-100" : "text-slate-300"}`}>
            {UI_COPY.bottomSub[lang]}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {isInternalRoute(signupUrl) ? (
              <Link
                to={signupUrl}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-bold bg-white text-[#6938EF] hover:bg-[#F7F5FF] transition-colors shadow-md"
              >
                {UI_COPY.trialCta[lang]}
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <a
                href={signupUrl}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-bold bg-white text-[#6938EF] hover:bg-[#F7F5FF] transition-colors shadow-md"
              >
                {UI_COPY.trialCta[lang]}
                <ArrowRight className="h-4 w-4" />
              </a>
            )}
            {isInternalRoute(loginUrl) ? (
              <Link
                to={loginUrl}
                className="inline-flex items-center px-6 py-3 rounded-2xl text-sm font-semibold border border-white/40 text-white hover:bg-white/10 transition-colors"
              >
                {UI_COPY.navLogin[lang]}
              </Link>
            ) : (
              <a
                href={loginUrl}
                className="inline-flex items-center px-6 py-3 rounded-2xl text-sm font-semibold border border-white/40 text-white hover:bg-white/10 transition-colors"
              >
                {UI_COPY.navLogin[lang]}
              </a>
            )}
          </div>
        </div>
      </section>

      <ModuleDetailModal
        module={selectedModule}
        lang={lang}
        isLight={isLight}
        accentClass={selectedModule ? pillarMap.get(selectedModule.pillarId)?.accentClass : undefined}
        onClose={() => setSelectedModule(null)}
      />
    </div>
  );
}
