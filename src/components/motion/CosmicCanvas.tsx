"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from "react";
import { useTheme } from "@/components/ThemeProvider";
import { interpolateSkyStop, rgbCss } from "@/lib/fx-settings";

interface WarpContextValue {
  triggerWarp: (intensity?: number, color?: string) => void;
  triggerBurst: (color?: string, count?: number) => void;
  triggerSonicBoom: (color?: string) => void;
  triggerSmokePlume: (xRatio?: number, yRatio?: number, count?: number) => void;
  triggerConfetti: (count?: number, colors?: string[]) => void;
  triggerShake: (power?: number) => void;
  setAltitude: (exp0to100: number) => void;
}

const WarpContext = createContext<WarpContextValue>({
  triggerWarp: () => {},
  triggerBurst: () => {},
  triggerSonicBoom: () => {},
  triggerSmokePlume: () => {},
  triggerConfetti: () => {},
  triggerShake: () => {},
  setAltitude: () => {},
});

export function useWarp() {
  return useContext(WarpContext);
}

interface Star { x: number; y: number; z: number; pz: number; size: number }
interface Cloud { x: number; y: number; r: number; vx: number; alpha: number }
interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number; color: string; size: number;
  kind: "spark" | "smoke" | "confetti";
  rot?: number; vrot?: number;
}
interface Ring { r: number; maxR: number; alpha: number; color: string; lw: number }

const DEFAULT_CONFETTI = ["#f5b731", "#38bdf8", "#a78bfa", "#34d399", "#fb923c", "#f43f5e"];

export function CosmicCanvasProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shakeRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const stateRef = useRef({
    stars: [] as Star[],
    clouds: [] as Cloud[],
    particles: [] as Particle[],
    rings: [] as Ring[],
    warpBoost: 0,
    warpColor: "#f5b731",
    pointerX: 0,
    pointerY: 0,
    altitude: 0,
    targetAltitude: 0,
    shakePower: 0,
    reducedMotion: false,
  });

  const setAltitude = useCallback((exp0to100: number) => {
    stateRef.current.targetAltitude = Math.max(0, Math.min(100, exp0to100));
  }, []);

  const triggerShake = useCallback((power = 6) => {
    if (stateRef.current.reducedMotion) return;
    stateRef.current.shakePower = Math.max(stateRef.current.shakePower, power);
  }, []);

  const triggerSonicBoom = useCallback((color = "#e0f2fe") => {
    if (typeof window === "undefined") return;
    const maxR = Math.max(window.innerWidth, window.innerHeight) * 0.56;
    stateRef.current.rings.push({ r: 24, maxR, alpha: 0.72, color, lw: 4 });
    stateRef.current.rings.push({ r: 10, maxR: maxR * 0.78, alpha: 0.48, color: "#f5b731", lw: 2 });
  }, []);

  const triggerWarp = useCallback((intensity = 5, color = "#f5b731") => {
    stateRef.current.warpBoost = Math.max(stateRef.current.warpBoost, intensity);
    stateRef.current.warpColor = color;
    if (typeof window !== "undefined") {
      stateRef.current.rings.push({
        r: 32,
        maxR: Math.max(window.innerWidth, window.innerHeight) * 0.54,
        alpha: 0.45,
        color,
        lw: 2.8,
      });
    }
  }, []);

  const triggerBurst = useCallback((color = "#f5b731", count = 36) => {
    if (typeof window === "undefined") return;
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.44;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const speed = 2.6 + Math.random() * 7.2;
      stateRef.current.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.4,
        life: 1,
        maxLife: 0.7 + Math.random() * 0.65,
        color,
        size: 2 + Math.random() * 3.8,
        kind: "spark",
      });
    }
  }, []);

  const triggerSmokePlume = useCallback((xRatio = 0.5, yRatio = 0.84, count = 22) => {
    if (typeof window === "undefined" || stateRef.current.reducedMotion) return;
    const ox = window.innerWidth * xRatio;
    const oy = window.innerHeight * yRatio;
    for (let i = 0; i < count; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      stateRef.current.particles.push({
        x: ox + (Math.random() - 0.5) * 32,
        y: oy + (Math.random() - 0.5) * 14,
        vx: dir * (1.1 + Math.random() * 4.4),
        vy: -0.6 - Math.random() * 1.8,
        life: 1,
        maxLife: 0.9 + Math.random() * 0.85,
        color: i % 3 === 0 ? "#fde68a" : "#e2e8f0",
        size: 16 + Math.random() * 24,
        kind: "smoke",
      });
    }
  }, []);

  const triggerConfetti = useCallback((count = 48, colors = DEFAULT_CONFETTI) => {
    if (typeof window === "undefined" || stateRef.current.reducedMotion) return;
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.36;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const speed = 3 + Math.random() * 8.2;
      stateRef.current.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3.2,
        life: 1,
        maxLife: 1.15 + Math.random() * 0.9,
        color: colors[i % colors.length],
        size: 5 + Math.random() * 5,
        kind: "confetti",
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
      });
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    stateRef.current.reducedMotion = reducedMotion;

    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const initScene = () => {
      const count = Math.min(145, Math.floor((window.innerWidth * window.innerHeight) / 8800));
      stateRef.current.stars = Array.from({ length: count }, () => ({
        x: (Math.random() - 0.5) * 1600,
        y: (Math.random() - 0.5) * 1000,
        z: Math.random() * 900 + 100,
        pz: 900,
        size: Math.random() * 1.6 + 0.4,
      }));
      stateRef.current.clouds = Array.from({ length: 12 }, (_, i) => ({
        x: (i / 12) * window.innerWidth,
        y: window.innerHeight * (0.58 + (i % 4) * 0.1),
        r: 90 + (i % 3) * 55,
        vx: 0.12 + (i % 4) * 0.05,
        alpha: 0.18 + (i % 3) * 0.07,
      }));
    };

    const onMouseMove = (e: MouseEvent) => {
      stateRef.current.pointerX = (e.clientX / window.innerWidth - 0.5) * 26;
      stateRef.current.pointerY = (e.clientY / window.innerHeight - 0.5) * 18;
    };

    resize();
    initScene();
    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMouseMove);

    const frame = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const isLight = themeRef.current === "light";
      const st = stateRef.current;

      // Smoothly ease altitude sky gradient
      st.altitude += (st.targetAltitude - st.altitude) * (reducedMotion ? 1 : 0.045);
      const sky = interpolateSkyStop(st.altitude, isLight);

      // 1. Multi-layer altitude sky gradient
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, rgbCss(sky.top));
      grad.addColorStop(0.55, rgbCss(sky.mid));
      grad.addColorStop(1, rgbCss(sky.bot));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 2. Subtle atmospheric horizon / golden Googol glow
      if (sky.horizonGlow > 0.02) {
        const hg = ctx.createRadialGradient(w / 2, h * 1.04, 10, w / 2, h * 1.04, Math.max(w, h) * 0.65);
        if (st.altitude > 82) {
          hg.addColorStop(0, `rgba(245, 183, 49, ${(sky.horizonGlow * 0.34).toFixed(3)})`);
          hg.addColorStop(0.45, `rgba(251, 146, 60, ${(sky.horizonGlow * 0.14).toFixed(3)})`);
        } else {
          hg.addColorStop(0, isLight
            ? `rgba(255, 255, 255, ${(sky.horizonGlow * 0.55).toFixed(3)})`
            : `rgba(56, 189, 248, ${(sky.horizonGlow * 0.2).toFixed(3)})`);
          hg.addColorStop(0.55, isLight
            ? `rgba(254, 243, 199, ${(sky.horizonGlow * 0.25).toFixed(3)})`
            : `rgba(245, 158, 11, ${(sky.horizonGlow * 0.09).toFixed(3)})`);
        }
        hg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = hg;
        ctx.fillRect(0, 0, w, h);
      }

      // 3. Diagonal Milky Way / Nebula wash at deep altitudes
      if (sky.nebulaAlpha > 0.01) {
        ctx.save();
        ctx.translate(w / 2, h * 0.42);
        ctx.rotate(-0.32);
        const ng = ctx.createLinearGradient(0, -h * 0.28, 0, h * 0.28);
        ng.addColorStop(0, "rgba(0,0,0,0)");
        ng.addColorStop(0.5, `rgba(167, 139, 250, ${(sky.nebulaAlpha * 0.18).toFixed(3)})`);
        ng.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = ng;
        ctx.fillRect(-w, -h * 0.28, w * 2, h * 0.56);
        ctx.restore();
      }

      // 4. Curved Earth limb visible from Stratosphere -> LEO
      if (sky.earthAlpha > 0.02) {
        const er = Math.max(w, h) * 1.18;
        const ey = h + er - (72 - (st.altitude - 32) * 0.9);
        ctx.save();
        ctx.beginPath();
        ctx.arc(w / 2, ey, er, Math.PI * 1.15, Math.PI * 1.85);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(sky.earthAlpha * 0.55).toFixed(3)})`;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(w / 2, ey, er - 2, Math.PI * 1.15, Math.PI * 1.85);
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fillStyle = `rgba(14, 116, 144, ${(sky.earthAlpha * 0.16).toFixed(3)})`;
        ctx.fill();
        ctx.restore();
      }

      // 5. Drifting altitude clouds near Launch Pad / Troposphere
      if (sky.cloudAlpha > 0.01) {
        for (const c of st.clouds) {
          if (!reducedMotion) {
            c.x += c.vx * (1 + st.warpBoost * 0.9);
            if (c.x - c.r > w + 80) c.x = -c.r - 40;
          }
          const cg = ctx.createRadialGradient(c.x, c.y, c.r * 0.1, c.x, c.y, c.r);
          const col = isLight ? "255,255,255" : "186,230,253";
          cg.addColorStop(0, `rgba(${col}, ${(c.alpha * sky.cloudAlpha * (isLight ? 0.85 : 0.25)).toFixed(3)})`);
          cg.addColorStop(1, `rgba(${col}, 0)`);
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, c.r * 1.45, c.r * 0.48, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. Parallax Starfield + Warp Streaks
      const starMult = sky.starAlpha;
      if (starMult > 0.02) {
        if (reducedMotion) {
          ctx.fillStyle = isLight ? `rgba(15,23,42,${(0.28 * starMult).toFixed(2)})` : `rgba(224,231,255,${(0.55 * starMult).toFixed(2)})`;
          for (let i = 0; i < st.stars.length; i += 2) {
            const s = st.stars[i];
            ctx.beginPath();
            ctx.arc((s.x / s.z) * 440 + w / 2, (s.y / s.z) * 440 + h / 2, s.size, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          const speed = 1.15 + st.warpBoost * 19;
          st.warpBoost *= 0.935;
          if (st.warpBoost < 0.02) st.warpBoost = 0;
          const cx = w / 2 + st.pointerX;
          const cy = h / 2 + st.pointerY;

          for (const s of st.stars) {
            s.pz = s.z;
            s.z -= speed;
            if (s.z <= 2) {
              s.x = (Math.random() - 0.5) * 1600;
              s.y = (Math.random() - 0.5) * 1000;
              s.z = 980;
              s.pz = 980;
            }
            const sx = (s.x / s.z) * 520 + cx;
            const sy = (s.y / s.z) * 520 + cy;
            if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;
            const alpha = Math.max(0.08, Math.min(0.95, 1 - s.z / 980)) * starMult;

            if (st.warpBoost > 0.35) {
              ctx.strokeStyle = isLight ? "rgba(8,145,178,0.45)" : st.warpColor;
              ctx.globalAlpha = alpha * Math.min(1, st.warpBoost / 3.2);
              ctx.lineWidth = s.size * 1.6;
              ctx.beginPath();
              ctx.moveTo((s.x / s.pz) * 520 + cx, (s.y / s.pz) * 520 + cy);
              ctx.lineTo(sx, sy);
              ctx.stroke();
            }
            ctx.globalAlpha = alpha * (isLight ? 0.45 : 0.72);
            ctx.fillStyle = isLight ? "#0f172a" : "#e0e7ff";
            ctx.beginPath();
            ctx.arc(sx, sy, s.size * (0.65 + alpha * 0.75), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }

      // 7. Shockwave & Mach Sonic Boom Rings
      for (let i = st.rings.length - 1; i >= 0; i--) {
        const ring = st.rings[i];
        ring.r += (ring.maxR - ring.r) * 0.1 + 6;
        ring.alpha *= 0.91;
        if (ring.alpha < 0.02 || ring.r > ring.maxR) {
          st.rings.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = ring.alpha;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = ring.lw;
        ctx.beginPath();
        ctx.arc(w / 2, h * 0.46, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // 8. Exhaust Smoke, Sparks & Confetti
      for (let i = st.particles.length - 1; i >= 0; i--) {
        const p = st.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.kind === "smoke") {
          p.vx *= 0.96;
          p.vy -= 0.02;
          p.size += 0.45;
          p.life -= 0.014 / p.maxLife;
          if (p.life <= 0) { st.particles.splice(i, 1); continue; }
          ctx.globalAlpha = Math.max(0, p.life * 0.34);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === "confetti") {
          p.vy += 0.16;
          p.vx *= 0.985;
          p.rot = (p.rot || 0) + (p.vrot || 0);
          p.life -= 0.013 / p.maxLife;
          if (p.life <= 0) { st.particles.splice(i, 1); continue; }
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          ctx.restore();
        } else {
          p.vy += 0.14;
          p.vx *= 0.975;
          p.life -= 0.018 / p.maxLife;
          if (p.life <= 0) { st.particles.splice(i, 1); continue; }
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // 9. Damped micro screen-shake directly on wrapper DOM node (zero re-renders!)
      const wrap = shakeRef.current;
      if (wrap) {
        if (!reducedMotion && st.shakePower > 0.2) {
          const sx = (Math.random() - 0.5) * 2 * st.shakePower;
          const sy = (Math.random() - 0.5) * 2 * st.shakePower;
          wrap.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
          st.shakePower *= 0.84;
        } else if (st.shakePower > 0) {
          st.shakePower = 0;
          wrap.style.transform = "";
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
    };
  }, []);

  return (
    <WarpContext.Provider
      value={{
        triggerWarp,
        triggerBurst,
        triggerSonicBoom,
        triggerSmokePlume,
        triggerConfetti,
        triggerShake,
        setAltitude,
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full"
      />
      <div ref={shakeRef} className="relative z-10 flex min-h-dvh flex-col">
        {children}
      </div>
    </WarpContext.Provider>
  );
}
