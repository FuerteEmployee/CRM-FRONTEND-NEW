import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { RotateCcw } from "lucide-react";
import { LANDING_THEMES, CRM_PILLARS, UI_COPY, type CrmPillar, type Lang, type ThemeId } from "@/data/crmModulesCatalog";
import { tr } from "@/lib/i18nText";

type ProjectedLabel = {
  id: string;
  x: number;
  y: number;
  visible: boolean;
  scale: number;
};

export function CrmThreeUniverse({
  lang,
  themeId = "purple",
  activePillarId,
  onSelectPillar,
}: {
  lang: Lang;
  themeId?: ThemeId;
  activePillarId: string;
  onSelectPillar: (pillarId: string) => void;
}) {
  const theme = LANDING_THEMES[themeId];
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onSelectRef = useRef(onSelectPillar);
  onSelectRef.current = onSelectPillar;

  const [webglFailed, setWebglFailed] = useState(false);
  const cameraCtrlRef = useRef<{ reset: () => void } | null>(null);
  const focusPillarFnRef = useRef<((id: string) => void) | null>(null);
  const updateThemeFnRef = useRef<((id: ThemeId) => void) | null>(null);

  useEffect(() => {
    focusPillarFnRef.current?.(activePillarId);
  }, [activePillarId]);

  useEffect(() => {
    updateThemeFnRef.current?.(themeId);
  }, [themeId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 520;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);

    // Spherical orbit state (smoothly controlled by drag + GSAP focus)
    const orbit = { theta: 0.45, phi: 1.25, radius: 10.5 };
    const targetLook = new THREE.Vector3(0, 0, 0);

    const applyCamera = () => {
      const sinPhi = Math.sin(orbit.phi);
      camera.position.set(
        targetLook.x + orbit.radius * sinPhi * Math.cos(orbit.theta),
        targetLook.y + orbit.radius * Math.cos(orbit.phi),
        targetLook.z + orbit.radius * sinPhi * Math.sin(orbit.theta)
      );
      camera.lookAt(targetLook);
    };
    applyCamera();

    // Lighting
    const ambient = new THREE.AmbientLight(0xcbd5e1, 1.15);
    scene.add(ambient);
    const pointMain = new THREE.PointLight(0x818cf8, 28, 30);
    pointMain.position.set(0, 2, 0);
    scene.add(pointMain);
    const pointRim = new THREE.PointLight(0x22d3ee, 18, 30);
    pointRim.position.set(6, -3, 6);
    scene.add(pointRim);

    // Central CRM Core
    const coreGroup = new THREE.Group();
    scene.add(coreGroup);

    const innerGeo = new THREE.OctahedronGeometry(0.95, 0);
    const innerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(theme.coreHex),
      emissive: new THREE.Color(theme.coreHex),
      emissiveIntensity: 0.9,
      metalness: 0.55,
      roughness: 0.2,
    });
    const innerCore = new THREE.Mesh(innerGeo, innerMat);
    coreGroup.add(innerCore);

    const shellGeo = new THREE.IcosahedronGeometry(1.42, 1);
    const shellMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(theme.wireHex),
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    });
    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    coreGroup.add(shellMesh);

    // Dual orbital energy rings
    const ring1Mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.wireHex), transparent: true, opacity: 0.38 });
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.02, 12, 96), ring1Mat);
    ring1.rotation.x = Math.PI / 2.4;
    coreGroup.add(ring1);

    const ring2Mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.ringHex), transparent: true, opacity: 0.26 });
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.016, 10, 120), ring2Mat);
    ring2.rotation.x = Math.PI / 2.05;
    ring2.rotation.y = 0.24;
    coreGroup.add(ring2);

    updateThemeFnRef.current = (nextId: ThemeId) => {
      const next = LANDING_THEMES[nextId];
      innerMat.color.set(next.coreHex);
      innerMat.emissive.set(next.coreHex);
      shellMat.color.set(next.wireHex);
      ring1Mat.color.set(next.wireHex);
      ring2Mat.color.set(next.ringHex);
      pointMain.color.set(next.coreHex);
    };

    // Starfield / Particle Cloud
    const particleCount = width < 640 ? 220 : 420;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const r = 4.5 + Math.random() * 11;
      const t = Math.random() * Math.PI * 2;
      const p = Math.acos(2 * Math.random() - 1);
      pPositions[i * 3] = r * Math.sin(p) * Math.cos(t);
      pPositions[i * 3 + 1] = r * Math.cos(p) * 0.65;
      pPositions[i * 3 + 2] = r * Math.sin(p) * Math.sin(t);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: theme.isLight ? 0x3b82f6 : 0x93c5fd,
      size: 0.068,
      transparent: true,
      opacity: theme.isLight ? 0.55 : 0.65,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    // 6 Orbiting Pillar Nodes
    const universeGroup = new THREE.Group();
    scene.add(universeGroup);

    const clickableMeshes: THREE.Mesh[] = [];
    const pulseMaterials: THREE.MeshBasicMaterial[] = [];
    const beamMaterials: THREE.LineBasicMaterial[] = [];
    const nodeGroups: Array<{
      pillar: CrmPillar;
      group: THREE.Group;
      sphere: THREE.Mesh;
      halo: THREE.Mesh;
      pulse: THREE.Mesh;
    }> = [];

    for (const pillar of CRM_PILLARS) {
      const group = new THREE.Group();
      group.position.set(...pillar.orbitPos);
      universeGroup.add(group);

      const color = new THREE.Color(pillar.colorHex);
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 28, 28),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: theme.isLight ? 0.28 : 0.48,
          metalness: 0.35,
          roughness: 0.22,
        })
      );
      sphere.userData = { pillarId: pillar.id };
      group.add(sphere);
      clickableMeshes.push(sphere);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.022, 12, 48),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 })
      );
      halo.rotation.x = Math.PI / 2.2;
      group.add(halo);

      // Glowing beam from Core to Pillar Node
      const beamGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(...pillar.orbitPos),
      ]);
      const beamMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: theme.isLight ? 0.52 : 0.34 });
      beamMaterials.push(beamMat);
      universeGroup.add(new THREE.Line(beamGeo, beamMat));

      // Glowing data pulse orb traveling between Core and Node
      const pulseMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.pulseHex) });
      pulseMaterials.push(pulseMat);
      const pulse = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 12, 12),
        pulseMat
      );
      universeGroup.add(pulse);

      nodeGroups.push({ pillar, group, sphere, halo, pulse });
    }

    updateThemeFnRef.current = (nextId: ThemeId) => {
      const next = LANDING_THEMES[nextId];
      innerMat.color.set(next.coreHex);
      innerMat.emissive.set(next.coreHex);
      shellMat.color.set(next.wireHex);
      ring1Mat.color.set(next.wireHex);
      ring2Mat.color.set(next.ringHex);
      pointMain.color.set(next.coreHex);
      pMat.color.set(next.isLight ? 0x3b82f6 : 0x93c5fd);
      pMat.opacity = next.isLight ? 0.55 : 0.65;
      pulseMaterials.forEach((m) => m.color.set(next.pulseHex));
      beamMaterials.forEach((m) => { m.opacity = next.isLight ? 0.52 : 0.34; });
    };

    // GSAP Fly-To helper
    const focusPillar = (id: string) => {
      const entry = nodeGroups.find((n) => n.pillar.id === id);
      if (!entry) {
        gsap.to(orbit, { radius: 10.5, phi: 1.25, duration: 1.0, ease: "power3.out" });
        gsap.to(targetLook, { x: 0, y: 0, z: 0, duration: 1.0, ease: "power3.out" });
        return;
      }
      const worldPos = new THREE.Vector3();
      entry.group.getWorldPosition(worldPos);
      const angle = Math.atan2(worldPos.z, worldPos.x);
      gsap.to(orbit, { theta: angle, phi: 1.18, radius: 7.4, duration: 1.05, ease: "power3.out" });
      gsap.to(targetLook, {
        x: worldPos.x * 0.42,
        y: worldPos.y * 0.42,
        z: worldPos.z * 0.42,
        duration: 1.05,
        ease: "power3.out",
      });
    };
    focusPillarFnRef.current = focusPillar;
    cameraCtrlRef.current = {
      reset: () => {
        gsap.to(orbit, { theta: 0.45, phi: 1.25, radius: 10.5, duration: 0.9, ease: "power2.out" });
        gsap.to(targetLook, { x: 0, y: 0, z: 0, duration: 0.9, ease: "power2.out" });
      },
    };

    // Pointer Drag Orbit + Click Raycasting
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let draggedDist = 0;
    let prevX = 0;
    let prevY = 0;
    let hoveredId: string | null = null;

    const canvas = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      draggedDist = 0;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (isDragging) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        draggedDist += Math.abs(dx) + Math.abs(dy);
        prevX = e.clientX;
        prevY = e.clientY;
        orbit.theta -= dx * 0.007;
        orbit.phi = Math.max(0.45, Math.min(2.35, orbit.phi - dy * 0.006));
      } else {
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(clickableMeshes, false);
        hoveredId = hits[0]?.object?.userData?.pillarId || null;
        canvas.style.cursor = hoveredId ? "pointer" : "grab";
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (isDragging && draggedDist < 8) {
        const rect = canvas.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(clickableMeshes, false);
        const hitId = hits[0]?.object?.userData?.pillarId;
        if (hitId) {
          onSelectRef.current(hitId);
        }
      }
      isDragging = false;
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    const onResize = () => {
      if (!container || !renderer) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    // Animation loop + 2D HTML Label projection
    let rafId = 0;
    const clock = new THREE.Clock();
    const tmpVec = new THREE.Vector3();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      innerCore.rotation.y = t * 0.55;
      innerCore.rotation.x = t * 0.28;
      const coreScale = 1 + Math.sin(t * 2.2) * 0.06;
      innerCore.scale.set(coreScale, coreScale, coreScale);
      innerMat.emissiveIntensity = 0.75 + Math.sin(t * 2.2) * 0.25;
      shellMesh.rotation.y = -t * 0.3;
      shellMesh.rotation.z = t * 0.12;
      ring1.rotation.z = t * 0.42;
      ring2.rotation.z = -t * 0.26;
      particles.rotation.y = t * 0.04;

      if (!isDragging) {
        universeGroup.rotation.y += 0.0018;
        // Subtle mouse parallax tilt
        universeGroup.rotation.x += (pointer.y * 0.09 - universeGroup.rotation.x) * 0.04;
      }

      const w = container.clientWidth || 960;
      const h = container.clientHeight || 520;

      for (const node of nodeGroups) {
        const bob = Math.sin(t * 1.5 + node.pillar.orbitIndex) * 0.16;
        node.group.position.y = node.pillar.orbitPos[1] + bob;
        node.halo.rotation.z = t * 0.95;

        // Data pulse traveling back & forth from Core to Node
        const progress = (t * 0.55 + node.pillar.orbitIndex * 0.18) % 1;
        node.pulse.position.set(
          node.group.position.x * progress,
          node.group.position.y * progress,
          node.group.position.z * progress
        );

        const isActive = node.pillar.id === activePillarId || node.pillar.id === hoveredId;
        const targetScale = isActive ? 1.28 : 1.0;
        node.sphere.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.12);

        // Project 3D position to screen pixel for crisp HTML badge
        node.group.getWorldPosition(tmpVec);
        tmpVec.y += 0.72;
        tmpVec.project(camera);
        const btn = labelRefs.current[node.pillar.id];
        if (btn) {
          const sx = (tmpVec.x * 0.5 + 0.5) * w;
          const sy = (-tmpVec.y * 0.5 + 0.5) * h;
          const inFront = tmpVec.z < 1;
          btn.style.transform = `translate(-50%, -50%) translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
          btn.style.opacity = inFront ? "1" : "0";
          btn.style.pointerEvents = inFront ? "auto" : "none";
        }
      }

      applyCamera();
      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", onResize);
      gsap.killTweensOf(orbit);
      gsap.killTweensOf(targetLook);
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      renderer?.dispose();
      if (canvas.parentNode === container) container.removeChild(canvas);
    };
  }, []);

  if (webglFailed) {
    return (
      <div
        className={`relative h-[420px] md:h-[500px] w-full rounded-3xl border flex flex-col items-center justify-center p-6 overflow-hidden ${
          theme.isLight
            ? "border-slate-200 bg-gradient-to-br from-blue-50 via-white to-sky-50 shadow-sm"
            : "border-slate-800 bg-gradient-to-br from-slate-900 via-blue-950/60 to-slate-950"
        }`}
      >
        <div
          style={{ backgroundColor: theme.coreHex }}
          className="h-24 w-24 rounded-3xl flex items-center justify-center text-white font-extrabold text-xl shadow-2xl mb-6"
        >
          {tr("CRM 3D")}
        </div>
        <div className="flex flex-wrap justify-center gap-3 max-w-2xl">
          {CRM_PILLARS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPillar(p.id)}
              className={`px-4 py-2 rounded-full text-xs font-semibold border transition-all ${
                activePillarId === p.id
                  ? "bg-blue-600 text-white border-blue-600 shadow-lg"
                  : theme.isLight
                  ? "bg-white text-slate-800 border-slate-200 hover:border-blue-400"
                  : "bg-slate-900/80 text-slate-200 border-slate-700 hover:border-blue-400"
              }`}
            >
              {p.shortLabel[lang]}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        background: theme.isLight
          ? theme.id === "purple"
            ? "radial-gradient(circle at center, #EDE9FE 0%, #F7F5FF 55%, #FFFFFF 100%)"
            : "radial-gradient(circle at center, #dbeafe 0%, #eff6ff 52%, #f8fafc 100%)"
          : `radial-gradient(circle at center, ${theme.coreHex}33 0%, rgba(10, 15, 30, 0.94) 58%, rgba(3, 7, 18, 1) 100%)`,
      }}
      className={`relative h-[420px] md:h-[500px] w-full rounded-3xl border overflow-hidden transition-colors duration-500 ${
        theme.isLight ? "border-purple-200/80 shadow-[0_20px_60px_-15px_rgba(105,56,239,0.14)]" : "border-slate-800/80 shadow-2xl"
      }`}
    >
      <div ref={containerRef} className="absolute inset-0" />

      {/* Projected crisp HTML HUD Labels for each 3D Node */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {CRM_PILLARS.map((p) => {
          const isSelected = activePillarId === p.id;
          return (
            <button
              key={p.id}
              ref={(el) => {
                labelRefs.current[p.id] = el;
              }}
              type="button"
              onClick={() => onSelectPillar(p.id)}
              className={`absolute top-0 left-0 px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-md border transition-colors whitespace-nowrap ${
                isSelected
                  ? theme.isLight
                    ? "bg-blue-600 text-white border-blue-600 shadow-lg"
                    : "bg-white text-slate-950 border-white shadow-lg"
                  : theme.isLight
                  ? "bg-white/90 text-slate-800 border-slate-200 shadow-sm hover:border-blue-400"
                  : "bg-slate-950/75 text-slate-100 border-slate-700/80 hover:border-blue-400"
              }`}
            >
              <span
                className="inline-block h-2 w-2 rounded-full mr-1.5"
                style={{ backgroundColor: p.colorHex }}
              />
              {p.shortLabel[lang]}
            </button>
          );
        })}
      </div>

      {/* Bottom Controls Overlay */}
      <div className="pointer-events-none absolute bottom-4 inset-x-4 flex items-center justify-between gap-3">
        <span
          className={`px-3 py-1.5 rounded-full border text-[11px] backdrop-blur-md ${
            theme.isLight
              ? "bg-white/90 border-slate-200 text-slate-600 shadow-sm"
              : "bg-slate-950/75 border-slate-800 text-slate-300"
          }`}
        >
          {UI_COPY.dragHint[lang]}
        </span>
        <button
          type="button"
          onClick={() => {
            onSelectPillar("all");
            cameraCtrlRef.current?.reset();
          }}
          className={`pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors ${
            theme.isLight
              ? "bg-white/95 border-slate-200 text-slate-700 hover:bg-slate-100 shadow-sm"
              : "bg-slate-950/80 border-slate-700 text-slate-200 hover:bg-slate-800"
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {tr("Reset View")}
        </button>
      </div>
    </div>
  );
}
