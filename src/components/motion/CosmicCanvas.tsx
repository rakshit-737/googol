"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from "react";
import { useTheme } from "@/components/ThemeProvider";

interface WarpContextValue {
  triggerWarp: (intensity?: number, color?: string) => void;
  triggerBurst: (color?: string, count?: number) => void;
}

const WarpContext = createContext<WarpContextValue>({
  triggerWarp: () => {},
  triggerBurst: () => {},
});

export function useWarp() {
  return useContext(WarpContext);
}

interface Star {
  x: number;
  y: number;
  z: number;
  pz: number;
  size: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export function CosmicCanvasProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const stateRef = useRef({
    stars: [] as Star[],
    particles: [] as Particle[],
    warpBoost: 0,
    warpColor: "#f59e0b",
    shockwave: 0,
    pointerX: 0,
    pointerY: 0,
  });

  const triggerWarp = useCallback((intensity = 5, color = "#f59e0b") => {
    stateRef.current.warpBoost = Math.max(stateRef.current.warpBoost, intensity);
    stateRef.current.warpColor = color;
    stateRef.current.shockwave = 1;
  }, []);

  const triggerBurst = useCallback((color = "#f59e0b", count = 36) => {
    if (typeof window === "undefined") return;
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.44;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const speed = 2.4 + Math.random() * 6.8;
      stateRef.current.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.2,
        life: 1,
        maxLife: 0.7 + Math.random() * 0.6,
        color,
        size: 2 + Math.random() * 3.5,
      });
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const initStars = () => {
      const count = Math.min(
        130,
        Math.floor((window.innerWidth * window.innerHeight) / 9500),
      );
      stateRef.current.stars = Array.from({ length: count }, () => ({
        x: (Math.random() - 0.5) * 1600,
        y: (Math.random() - 0.5) * 1000,
        z: Math.random() * 900 + 100,
        pz: 900,
        size: Math.random() * 1.5 + 0.4,
      }));
    };

    const onMouseMove = (e: MouseEvent) => {
      stateRef.current.pointerX = (e.clientX / window.innerWidth - 0.5) * 26;
      stateRef.current.pointerY = (e.clientY / window.innerHeight - 0.5) * 18;
    };

    resize();
    initStars();
    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMouseMove);

    const frame = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const isLight = themeRef.current === "light";
      const st = stateRef.current;

      ctx.clearRect(0, 0, w, h);

      if (reducedMotion) {
        ctx.fillStyle = isLight
          ? "rgba(15,23,42,0.12)"
          : "rgba(224,231,255,0.28)";
        for (let i = 0; i < st.stars.length; i += 2) {
          const s = st.stars[i];
          const sx = (s.x / s.z) * 420 + w / 2;
          const sy = (s.y / s.z) * 420 + h / 2;
          ctx.beginPath();
          ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }

      const speed = 1.4 + st.warpBoost * 18;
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
        const px = (s.x / s.pz) * 520 + cx;
        const py = (s.y / s.pz) * 520 + cy;
        if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;

        const alpha = Math.max(0.1, Math.min(0.92, 1 - s.z / 980));
        if (st.warpBoost > 0.35) {
          ctx.strokeStyle = isLight ? "rgba(8,145,178,0.35)" : st.warpColor;
          ctx.globalAlpha = alpha * Math.min(1, st.warpBoost / 3.2);
          ctx.lineWidth = s.size * 1.45;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(sx, sy);
          ctx.stroke();
        }
        ctx.globalAlpha = isLight ? alpha * 0.2 : alpha * 0.65;
        ctx.fillStyle = isLight ? "#0f172a" : "#e0e7ff";
        ctx.beginPath();
        ctx.arc(sx, sy, s.size * (0.6 + alpha * 0.8), 0, Math.PI * 2);
        ctx.fill();
      }

      // Shockwave ring
      if (st.shockwave > 0.02) {
        ctx.globalAlpha = st.shockwave * 0.42;
        ctx.strokeStyle = st.warpColor;
        ctx.lineWidth = 2.6 * st.shockwave;
        const radius = (1 - st.shockwave) * Math.max(w, h) * 0.52 + 36;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, radius, 0, Math.PI * 2);
        ctx.stroke();
        st.shockwave *= 0.91;
      }

      // Burst particles
      for (let i = st.particles.length - 1; i >= 0; i--) {
        const p = st.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.14;
        p.vx *= 0.975;
        p.life -= 0.018 / p.maxLife;
        if (p.life <= 0) {
          st.particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
    };
  }, []);

  return (
    <WarpContext.Provider value={{ triggerWarp, triggerBurst }}>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full"
      />
      {children}
    </WarpContext.Provider>
  );
}
