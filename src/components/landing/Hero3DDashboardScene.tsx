import React, { Component, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Float, Html, RoundedBox, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { ShieldCheck, TrendingUp, UserCheck, Sparkles as SparkleIcon } from "lucide-react";
import { LANDING_THEMES, type Lang, type ThemeId } from "@/data/crmModulesCatalog";
import { tr } from "@/lib/i18nText";

class WebGLErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function usePrefersReducedMotion() {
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

function DashboardStageMesh({
  lang,
  themeId,
  isMobile,
  reducedMotion,
}: {
  lang: Lang;
  themeId: ThemeId;
  isMobile: boolean;
  reducedMotion: boolean;
}) {
  const theme = LANDING_THEMES[themeId];
  const rootGroup = useRef<THREE.Group>(null);
  const geoMeshRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const barsRef = useRef<Array<THREE.Mesh | null>>([]);

  const barHeights = [0.75, 1.15, 0.95, 1.55, 1.85];
  const barColors = [theme.ringHex, theme.wireHex, theme.coreHex, theme.wireHex, theme.coreHex];

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    if (!reducedMotion && rootGroup.current) {
      const targetY = state.pointer.x * 0.24;
      const targetX = -state.pointer.y * 0.14;
      rootGroup.current.rotation.y = THREE.MathUtils.lerp(rootGroup.current.rotation.y, targetY, 0.06);
      rootGroup.current.rotation.x = THREE.MathUtils.lerp(rootGroup.current.rotation.x, targetX, 0.06);
    }

    if (!reducedMotion && geoMeshRef.current) {
      geoMeshRef.current.rotation.x += delta * 0.35;
      geoMeshRef.current.rotation.y += delta * 0.5;
    }

    if (!reducedMotion && ringRef.current) {
      ringRef.current.rotation.z += delta * 0.25;
    }

    barsRef.current.forEach((bar, i) => {
      if (!bar) return;
      const scaleY = reducedMotion ? 1 : 0.88 + Math.sin(t * 1.8 + i * 0.65) * 0.14;
      bar.scale.y = scaleY;
    });
  });

  const panelColor = theme.isLight ? "#ffffff" : "#0f172a";
  const subPanelColor = theme.isLight ? "#F7F5FF" : "#1e1b4b";

  return (
    <group ref={rootGroup} position={[0, 0.15, 0]}>
      {/* Main Floating 3D CRM Dashboard */}
      <Float speed={reducedMotion ? 0 : 1.5} rotationIntensity={0.08} floatIntensity={0.28}>
        <group>
          {/* Outer Glass Chassis */}
          <RoundedBox args={[4.8, 2.9, 0.14]} radius={0.14} smoothness={4} castShadow receiveShadow>
            <meshPhysicalMaterial
              color={panelColor}
              roughness={0.18}
              metalness={0.05}
              clearcoat={0.6}
              clearcoatRoughness={0.15}
            />
          </RoundedBox>

          {/* Header Bar */}
          <RoundedBox args={[4.52, 0.36, 0.06]} radius={0.07} position={[0, 1.15, 0.08]}>
            <meshStandardMaterial color={theme.coreHex} roughness={0.3} metalness={0.2} />
          </RoundedBox>

          {/* Left Sidebar Strip */}
          <RoundedBox args={[0.92, 2.1, 0.05]} radius={0.08} position={[-1.78, -0.18, 0.08]}>
            <meshStandardMaterial color={subPanelColor} roughness={0.4} />
          </RoundedBox>

          {/* Chart Stage Base */}
          <RoundedBox args={[3.28, 1.32, 0.05]} radius={0.08} position={[0.5, -0.52, 0.08]}>
            <meshStandardMaterial color={subPanelColor} roughness={0.45} />
          </RoundedBox>

          {/* Extruded 3D Analytics Bar Chart */}
          <group position={[-0.45, -1.02, 0.22]}>
            {barHeights.map((h, i) => (
              <mesh
                key={i}
                ref={(el) => {
                  barsRef.current[i] = el;
                }}
                position={[i * 0.48, h / 2, 0]}
                castShadow
              >
                <boxGeometry args={[0.28, h, 0.22]} />
                <meshStandardMaterial
                  color={barColors[i]}
                  emissive={barColors[i]}
                  emissiveIntensity={0.18}
                  roughness={0.25}
                  metalness={0.15}
                />
              </mesh>
            ))}
          </group>

          {/* Floating 3D Stat Card (Top Left) */}
          <Float speed={reducedMotion ? 0 : 2.1} floatIntensity={0.22}>
            <group position={[-2.25, 0.72, 0.55]}>
              <RoundedBox args={[1.45, 0.76, 0.09]} radius={0.09} castShadow>
                <meshStandardMaterial color={panelColor} roughness={0.2} />
              </RoundedBox>
              <Html transform distanceFactor={5.2} position={[0, 0, 0.06]} className="pointer-events-none select-none">
                <div
                  className={`w-44 rounded-2xl border px-3.5 py-2.5 shadow-lg backdrop-blur-md ${
                    theme.isLight
                      ? "bg-white/95 border-purple-200 text-slate-900"
                      : "bg-slate-900/95 border-purple-500/40 text-white"
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold text-[#6938EF]">
                    <span>{lang === "gu" ? "માસિક ગ્રોથ" : "Monthly Revenue"}</span>
                    <TrendingUp className="h-3.5 w-3.5" />
                  </div>
                  <div className="text-base font-extrabold mt-0.5">+38.4%</div>
                  <div className="text-[10px] text-emerald-600 font-semibold">{tr("₹16.8L · Live")}</div>
                </div>
              </Html>
            </group>
          </Float>

          {/* Floating Customer Profile Card (Right) */}
          <Float speed={reducedMotion ? 0 : 1.9} floatIntensity={0.25}>
            <group position={[2.28, 0.45, 0.62]}>
              <RoundedBox args={[1.55, 0.85, 0.09]} radius={0.09} castShadow>
                <meshStandardMaterial color={panelColor} roughness={0.2} />
              </RoundedBox>
              <Html transform distanceFactor={5.2} position={[0, 0, 0.06]} className="pointer-events-none select-none">
                <div
                  className={`w-48 rounded-2xl border px-3.5 py-2.5 shadow-lg backdrop-blur-md ${
                    theme.isLight
                      ? "bg-white/95 border-purple-200 text-slate-900"
                      : "bg-slate-900/95 border-purple-500/40 text-white"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-full bg-gradient-to-br from-[#6938EF] to-[#8B5CF6] text-white flex items-center justify-center text-[11px] font-bold">
                      {tr("AK")}
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-tight">
                        {lang === "gu" ? "અરવિંદ કોર્પ" : "Arvind Corp"}
                      </div>
                      <div className="text-[10px] text-slate-500">{tr("Enterprise · Paid")}</div>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                    <UserCheck className="h-3 w-3" />
                    <span>{lang === "gu" ? "લીડ કન્વર્ટ થઈ" : "Converted Lead"}</span>
                  </div>
                </div>
              </Html>
            </group>
          </Float>

          {/* Floating Vault 2FA Stat Card (Bottom Left) */}
          <Float speed={reducedMotion ? 0 : 2.3} floatIntensity={0.2}>
            <group position={[-1.95, -1.08, 0.58]}>
              <RoundedBox args={[1.38, 0.68, 0.08]} radius={0.08} castShadow>
                <meshStandardMaterial color={panelColor} roughness={0.2} />
              </RoundedBox>
              <Html transform distanceFactor={5.2} position={[0, 0, 0.05]} className="pointer-events-none select-none">
                <div
                  className={`w-44 rounded-2xl border px-3 py-2 shadow-lg backdrop-blur-md ${
                    theme.isLight
                      ? "bg-[#F7F5FF]/95 border-purple-200 text-slate-900"
                      : "bg-slate-900/95 border-purple-500/40 text-white"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#6938EF]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{lang === "gu" ? "વોલ્ટ 2FA લાઇવ" : "Vault 2FA Active"}</span>
                  </div>
                  <div className="text-xs font-mono font-extrabold tracking-widest mt-0.5">
                    {tr("482 910 · AES-256")}
                  </div>
                </div>
              </Html>
            </group>
          </Float>
        </group>
      </Float>

      {/* Purple Floating Spheres */}
      <Float speed={reducedMotion ? 0 : 2.2} floatIntensity={0.45}>
        <mesh position={[-3.35, 1.35, -0.6]} castShadow>
          <sphereGeometry args={[0.34, 32, 32]} />
          <meshStandardMaterial color={theme.coreHex} roughness={0.18} metalness={0.35} />
        </mesh>
      </Float>
      <Float speed={reducedMotion ? 0 : 1.7} floatIntensity={0.5}>
        <mesh position={[3.35, -0.85, -0.4]} castShadow>
          <sphereGeometry args={[0.42, 32, 32]} />
          <meshStandardMaterial color={theme.wireHex} roughness={0.22} metalness={0.3} />
        </mesh>
      </Float>
      <Float speed={reducedMotion ? 0 : 2.5} floatIntensity={0.38}>
        <mesh position={[2.65, 1.55, -0.9]} castShadow>
          <sphereGeometry args={[0.2, 24, 24]} />
          <meshStandardMaterial color={theme.ringHex} roughness={0.2} metalness={0.4} />
        </mesh>
      </Float>

      {/* Animated Geometric Accent Objects */}
      <mesh ref={geoMeshRef} position={[-3.25, -0.75, -0.3]} castShadow>
        <icosahedronGeometry args={[0.36, 0]} />
        <meshStandardMaterial color={theme.wireHex} wireframe />
      </mesh>
      <mesh ref={ringRef} position={[0, 0.1, -0.9]} rotation={[0.45, 0.2, 0]}>
        <torusGeometry args={[2.95, 0.025, 14, 96]} />
        <meshStandardMaterial color={theme.ringHex} transparent opacity={0.45} />
      </mesh>

      {/* Lightweight Sparkles (reduced on mobile) */}
      {!reducedMotion && (
        <Sparkles
          count={isMobile ? 20 : 45}
          scale={[8.5, 4.5, 3]}
          size={2.2}
          speed={0.35}
          color={theme.wireHex}
        />
      )}
    </group>
  );
}

export default function Hero3DDashboardScene({
  lang,
  themeId = "purple",
}: {
  lang: Lang;
  themeId?: ThemeId;
}) {
  const theme = LANDING_THEMES[themeId];
  const reducedMotion = usePrefersReducedMotion();
  const [isMobile, setIsMobile] = useState(false);

  const webglSupported = useMemo(() => {
    if (typeof window === "undefined" || typeof WebGLRenderingContext === "undefined") return false;
    try {
      const c = document.createElement("canvas");
      return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const fallbackUi = (
    <div
      className={`relative h-[380px] md:h-[460px] w-full rounded-3xl border flex flex-col items-center justify-center p-6 text-center gap-4 ${
        theme.isLight
          ? "border-purple-200 bg-gradient-to-br from-[#F7F5FF] via-white to-purple-50 shadow-xl shadow-purple-500/10"
          : "border-purple-500/30 bg-gradient-to-br from-slate-900 via-[#1E1B4B] to-slate-950"
      }`}
    >
      <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-[#6938EF] to-[#8B5CF6] text-white flex items-center justify-center shadow-lg shadow-purple-500/30">
        <SparkleIcon className="h-7 w-7" />
      </div>
      <div className="max-w-md space-y-1.5">
        <div className={`text-lg font-bold ${theme.isLight ? "text-[#1E1B4B]" : "text-white"}`}>
          {lang === "gu" ? "ઇન્ટરેક્ટિવ 3D CRM ડેશબોર્ડ" : "Interactive 3D CRM Dashboard"}
        </div>
        <p className={`text-xs ${theme.isLight ? "text-slate-600" : "text-slate-300"}`}>
          {lang === "gu"
            ? "Leads, Sales Analytics, Customer Profiles અને Credentials 2FA એક જ વર્કસ્પેસમાં."
            : "Live Analytics, Customer Profiles, Leads & Encrypted 2FA Vault unified in one workspace."}
        </p>
      </div>
    </div>
  );

  if (!webglSupported) {
    return fallbackUi;
  }

  return (
    <WebGLErrorBoundary fallback={fallbackUi}>
      <div
        className={`relative h-[400px] sm:h-[460px] md:h-[520px] w-full rounded-3xl border overflow-hidden transition-colors duration-300 ${
          theme.isLight
            ? "border-purple-200/80 bg-gradient-to-br from-[#F7F5FF] via-white to-purple-100/60 shadow-[0_25px_70px_-15px_rgba(105,56,239,0.18)]"
            : "border-purple-500/30 bg-gradient-to-br from-slate-950 via-[#1E1B4B]/70 to-slate-900 shadow-2xl"
        }`}
      >
        <Canvas
          shadows
          dpr={[1, isMobile ? 1.5 : 2]}
          camera={{ position: [0, 0.35, isMobile ? 8.6 : 6.8], fov: 42 }}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        >
          <ambientLight intensity={theme.isLight ? 1.05 : 0.75} />
          <directionalLight
            position={[4, 6, 5]}
            intensity={1.35}
            castShadow
            shadow-mapSize={[512, 512]}
          />
          <pointLight position={[-4, 2, 4]} intensity={12} color={theme.coreHex} />
          <pointLight position={[4, -2, 3]} intensity={9} color={theme.wireHex} />

          <DashboardStageMesh
            lang={lang}
            themeId={themeId}
            isMobile={isMobile}
            reducedMotion={reducedMotion}
          />

          <ContactShadows
            position={[0, -1.75, 0]}
            opacity={theme.isLight ? 0.28 : 0.45}
            scale={10}
            blur={2.4}
            far={4}
            color="#6938EF"
          />
        </Canvas>

        {/* Bottom Subtle Parallax Hint */}
        <div className="pointer-events-none absolute bottom-3.5 left-1/2 -translate-x-1/2">
          <span
            className={`px-3.5 py-1 rounded-full border text-[11px] font-medium backdrop-blur-md whitespace-nowrap ${
              theme.isLight
                ? "bg-white/85 border-purple-200 text-[#1E1B4B] shadow-sm"
                : "bg-slate-950/75 border-purple-500/30 text-purple-200"
            }`}
          >
            {lang === "gu"
              ? "માઉસ ફેરવો — 3D ડેશબોર્ડ લાઇવ પેરાલેક્સ જુઓ"
              : "Move cursor to tilt 3D CRM Dashboard"}
          </span>
        </div>
      </div>
    </WebGLErrorBoundary>
  );
}
