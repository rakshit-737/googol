"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTheme } from "@/components/ThemeProvider";
import { interpolateSkyStop, rgbCss } from "@/lib/fx-settings";

export type FlightKind = "normal" | "decoy" | "stall" | "googol";

interface WarpContextValue {
  triggerWarp: (intensity?: number, color?: string) => void;
  triggerBurst: (color?: string, count?: number) => void;
  triggerSonicBoom: (color?: string) => void;
  triggerSmokePlume: (xRatio?: number, yRatio?: number, count?: number) => void;
  triggerConfetti: (count?: number, colors?: string[]) => void;
  triggerShake: (power?: number) => void;
  setAltitude: (exp0to100: number) => void;
  boostFlight: (velocity?: number, color?: string, kind?: FlightKind) => void;
}

const WarpContext = createContext<WarpContextValue>({
  triggerWarp: () => {},
  triggerBurst: () => {},
  triggerSonicBoom: () => {},
  triggerSmokePlume: () => {},
  triggerConfetti: () => {},
  triggerShake: () => {},
  setAltitude: () => {},
  boostFlight: () => {},
});

export function useWarp() {
  return useContext(WarpContext);
}

interface Star { x: number; y: number; z: number; pz: number; size: number; tint: string; phase: number }
interface Cloud { x: number; y: number; r: number; vx: number; alpha: number }
interface Asteroid { x: number; y: number; r: number; rot: number; vrot: number; speed: number; pts: Array<[number, number]> }
interface Comet { x: number; y: number; vx: number; vy: number; len: number; alpha: number }
interface Meteor { x: number; y: number; vx: number; vy: number; life: number; len: number }
interface DustMote { x: number; y: number; r: number; vx: number; vy: number; alpha: number }
interface NebulaLobe { xRatio: number; yRatio: number; rRatio: number; color: string; drift: number; phase: number }
interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number; color: string; size: number;
  kind: "spark" | "smoke" | "confetti";
  rot?: number; vrot?: number;
}
interface Ring { r: number; maxR: number; alpha: number; color: string; lw: number }
interface SpeedLine { x: number; y: number; len: number; speed: number; alpha: number }

const DEFAULT_CONFETTI = ["#f5b731", "#38bdf8", "#a78bfa", "#34d399", "#fb923c", "#f43f5e"];
const STAR_TINTS = ["#e0e7ff", "#fef3c7", "#bae6fd", "#f5d0fe", "#ffffff"];

function makeAsteroidPts(sides = 8): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < sides; i++) {
    const a = (Math.PI * 2 * i) / sides;
    const rad = 0.68 + Math.random() * 0.42;
    pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
  }
  return pts;
}

export function CosmicCanvasProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flightRef = useRef<HTMLDivElement>(null);
  const flightTimerRef = useRef<number | null>(null);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const stateRef = useRef({
    stars: [] as Star[],
    clouds: [] as Cloud[],
    asteroids: [] as Asteroid[],
    comets: [] as Comet[],
    meteors: [] as Meteor[],
    dust: [] as DustMote[],
    nebulae: [
      { xRatio: 0.24, yRatio: 0.34, rRatio: 0.42, color: "56, 189, 248", drift: 0.14, phase: 0.4 },
      { xRatio: 0.72, yRatio: 0.46, rRatio: 0.46, color: "139, 92, 246", drift: -0.11, phase: 1.8 },
      { xRatio: 0.52, yRatio: 0.22, rRatio: 0.36, color: "245, 183, 49", drift: 0.08, phase: 3.1 },
    ] as NebulaLobe[],
    speedLines: [] as SpeedLine[],
    particles: [] as Particle[],
    rings: [] as Ring[],
    warpBoost: 0,
    warpColor: "#f5b731",
    pointerX: 0,
    pointerY: 0,
    scrollY: 0,
    altitude: 0,
    targetAltitude: 0,
    shakePower: 0,
    // Whole-website rocket propulsion physics
    flightVel: 0,       // vertical cosmos rush velocity (px/frame downward)
    thrustGlow: 0,      // bottom-edge afterburner glow 0..1
    thrustColor: "#f5b731",
    pageOffsetY: 0,     // spring-driven whole-page recoil / ascent surge
    pageVelY: 0,
    phaseTime: 0,
    reducedMotion: false,
  });

  const setAltitude = useCallback((exp0to100: number) => {
    const st = stateRef.current;
    const clamped = Math.max(0, Math.min(100, exp0to100));
    const delta = clamped - st.targetAltitude;
    st.targetAltitude = clamped;
    // Gently propel cosmos downward whenever altitude climbs
    if (delta > 0.5 && !st.reducedMotion) {
      st.flightVel = Math.max(st.flightVel, Math.min(28, delta * 0.9 + 5));
      st.thrustGlow = Math.max(st.thrustGlow, Math.min(0.85, delta * 0.04 + 0.25));
    }
  }, []);

  const boostFlight = useCallback(
    (velocity = 22, color = "#f5b731", kind: FlightKind = "normal") => {
      const st = stateRef.current;
      if (st.reducedMotion) return;
      if (flightTimerRef.current !== null) {
        window.clearTimeout(flightTimerRef.current);
        flightTimerRef.current = null;
      }
      st.thrustColor = color;
      if (kind === "stall") {
        st.pageVelY += 3.2;
        st.flightVel = Math.max(st.flightVel, 2.5);
        st.thrustGlow = Math.max(st.thrustGlow, 0.22);
        return;
      }
      if (kind === "decoy") {
        // Slam up -> hard downward rebound!
        st.pageVelY = -11;
        st.flightVel = Math.max(st.flightVel, 14);
        st.thrustGlow = 0.85;
        st.shakePower = Math.max(st.shakePower, 9);
        flightTimerRef.current = window.setTimeout(() => {
          flightTimerRef.current = null;
          stateRef.current.pageVelY = 14;
        }, 170);
        return;
      }
      // Ignition recoil downward followed by soaring upward surge!
      st.flightVel = Math.max(st.flightVel, velocity);
      st.thrustGlow = Math.max(st.thrustGlow, kind === "googol" ? 1 : 0.72);
      st.warpBoost = Math.max(st.warpBoost, kind === "googol" ? 10 : Math.min(7, velocity * 0.26));
      st.warpColor = color;
      st.pageVelY = 4.6; // brief T-0 compression squash
      flightTimerRef.current = window.setTimeout(() => {
        flightTimerRef.current = null;
        stateRef.current.pageVelY = kind === "googol" ? -11 : -7;
      }, 95);
    },
    [],
  );

  const triggerShake = useCallback((power = 6) => {
    if (stateRef.current.reducedMotion) return;
    stateRef.current.shakePower = Math.max(stateRef.current.shakePower, power);
  }, []);

  const triggerSonicBoom = useCallback((color = "#e0f2fe") => {
    if (typeof window === "undefined") return;
    const maxR = Math.max(window.innerWidth, window.innerHeight) * 0.58;
    stateRef.current.rings.push({ r: 22, maxR, alpha: 0.78, color, lw: 4.5 });
    stateRef.current.rings.push({ r: 8, maxR: maxR * 0.76, alpha: 0.52, color: "#f5b731", lw: 2.2 });
  }, []);

  const triggerWarp = useCallback((intensity = 5, color = "#f5b731") => {
    stateRef.current.warpBoost = Math.max(stateRef.current.warpBoost, intensity);
    stateRef.current.warpColor = color;
    stateRef.current.thrustColor = color;
    stateRef.current.thrustGlow = Math.max(stateRef.current.thrustGlow, Math.min(0.85, intensity * 0.1));
    if (typeof window !== "undefined") {
      stateRef.current.rings.push({
        r: 30,
        maxR: Math.max(window.innerWidth, window.innerHeight) * 0.55,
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

  const triggerSmokePlume = useCallback((xRatio = 0.5, yRatio = 0.88, count = 24) => {
    if (typeof window === "undefined" || stateRef.current.reducedMotion) return;
    const ox = window.innerWidth * xRatio;
    const oy = window.innerHeight * yRatio;
    for (let i = 0; i < count; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      stateRef.current.particles.push({
        x: ox + (Math.random() - 0.5) * 44,
        y: oy + (Math.random() - 0.5) * 16,
        vx: dir * (1.2 + Math.random() * 4.8),
        vy: -0.5 - Math.random() * 1.9,
        life: 1,
        maxLife: 0.95 + Math.random() * 0.9,
        color: i % 3 === 0 ? "#fde68a" : "#e2e8f0",
        size: 18 + Math.random() * 26,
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
      const speed = 3 + Math.random() * 8.4;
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
      const mobile = window.innerWidth < 768;
      const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    let lastW = window.innerWidth;
    let lastH = window.innerHeight;

    const initScene = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      lastW = w;
      lastH = h;
      const starCount = Math.min(200, Math.floor((w * h) / 6400));
      stateRef.current.stars = Array.from({ length: starCount }, (_, i) => ({
        x: (Math.random() - 0.5) * 1800,
        y: (Math.random() - 0.5) * 1100,
        z: Math.random() * 920 + 80,
        pz: 920,
        size: Math.random() * 1.7 + 0.4,
        tint: STAR_TINTS[i % STAR_TINTS.length],
        phase: Math.random() * Math.PI * 2,
      }));
      stateRef.current.clouds = Array.from({ length: 14 }, (_, i) => ({
        x: (i / 14) * w,
        y: h * (0.48 + (i % 5) * 0.11),
        r: 95 + (i % 3) * 60,
        vx: 0.14 + (i % 4) * 0.05,
        alpha: 0.2 + (i % 3) * 0.07,
      }));
      stateRef.current.asteroids = Array.from({ length: 10 }, (_, i) => ({
        x: ((i + 0.5) / 10) * w + (Math.random() - 0.5) * 80,
        y: Math.random() * h,
        r: 10 + (i % 4) * 9,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.018,
        speed: 0.35 + (i % 3) * 0.25,
        pts: makeAsteroidPts(7 + (i % 3)),
      }));
      stateRef.current.comets = Array.from({ length: 3 }, (_, i) => ({
        x: Math.random() * w,
        y: h * (0.1 + i * 0.28),
        vx: 1.4 + i * 0.45,
        vy: 0.45 + i * 0.12,
        len: 70 + i * 35,
        alpha: 0.55 - i * 0.1,
      }));
      stateRef.current.speedLines = Array.from({ length: 30 }, (_, i) => ({
        x: i % 2 === 0 ? Math.random() * w * 0.2 : w - Math.random() * w * 0.2,
        y: Math.random() * h,
        len: 42 + Math.random() * 96,
        speed: 14 + Math.random() * 16,
        alpha: 0.24 + Math.random() * 0.4,
      }));
      const dustCount = w < 768 ? 14 : 26;
      stateRef.current.dust = Array.from({ length: dustCount }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.9 + Math.random() * 1.9,
        vx: (Math.random() - 0.5) * 0.24,
        vy: -0.08 - Math.random() * 0.22,
        alpha: 0.08 + Math.random() * 0.16,
      }));
    };

    const onResize = () => {
      resize();
      const nw = window.innerWidth;
      const nh = window.innerHeight;
      if (Math.abs(nw - lastW) > 120 || Math.abs(nh - lastH) > 120) {
        initScene();
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      stateRef.current.pointerX = (e.clientX / window.innerWidth - 0.5) * 26;
      stateRef.current.pointerY = (e.clientY / window.innerHeight - 0.5) * 18;
    };

    const onScroll = () => {
      stateRef.current.scrollY = window.scrollY || 0;
    };

    resize();
    initScene();
    onScroll();
    window.addEventListener("resize", onResize);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("scroll", onScroll, { passive: true });

    const drawGantry = (w: number, h: number, alt: number, isLight: boolean) => {
      // Keep narrow mobile viewports free of lattice clutter behind body copy
      if (alt >= 22 || w < 960) return;
      const drop = alt * 18;
      const alpha = Math.max(0, 1 - alt / 22) * (isLight ? 0.16 : 0.34);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = isLight ? "#334155" : "#94a3b8";
      ctx.fillStyle = isLight ? "#1e293b" : "#0b1120";
      ctx.lineWidth = 1.6;

      // Left launch umbilical tower silhouette
      const tx = w * 0.08;
      const topY = h * 0.56 + drop;
      const botY = h + 10 + drop;
      ctx.beginPath();
      ctx.moveTo(tx, botY);
      ctx.lineTo(tx + 4, topY);
      ctx.lineTo(tx + 26, topY);
      ctx.lineTo(tx + 30, botY);
      ctx.stroke();
      for (let y = topY; y < botY; y += 22) {
        ctx.beginPath();
        ctx.moveTo(tx + 2, y);
        ctx.lineTo(tx + 28, y + 18);
        ctx.moveTo(tx + 28, y);
        ctx.lineTo(tx + 2, y + 18);
        ctx.stroke();
      }
      // Beacon at tower top
      ctx.fillStyle = "#f43f5e";
      ctx.beginPath();
      ctx.arc(tx + 15, topY - 4, 2.5 + Math.sin(stateRef.current.phaseTime * 4) * 1.1, 0, Math.PI * 2);
      ctx.fill();

      // Right distant pad floodlight tower
      const rx = w * 0.9;
      ctx.beginPath();
      ctx.moveTo(rx, botY);
      ctx.lineTo(rx + 2, topY + 26);
      ctx.lineTo(rx + 18, topY + 26);
      ctx.lineTo(rx + 20, botY);
      ctx.stroke();
      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.arc(rx + 10, topY + 22, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawMoon = (w: number, h: number, alt: number, isLight: boolean) => {
      if (alt < 32 || alt > 82) return;
      const vis = alt < 44 ? (alt - 32) / 12 : alt > 68 ? (82 - alt) / 14 : 1;
      const mx = w * 0.84;
      const my = h * 0.28 + (alt - 50) * 11;
      const r = Math.min(w, h) * 0.1;
      ctx.save();
      ctx.globalAlpha = vis * (isLight ? 0.55 : 0.72);
      const mg = ctx.createRadialGradient(mx - r * 0.25, my - r * 0.25, r * 0.1, mx, my, r);
      mg.addColorStop(0, "#f1f5f9");
      mg.addColorStop(0.7, "#94a3b8");
      mg.addColorStop(1, "#334155");
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
      // Craters
      ctx.fillStyle = "rgba(30,41,59,0.28)";
      for (const [cx, cy, cr] of [
        [-0.25, -0.1, 0.16],
        [0.18, 0.22, 0.2],
        [-0.08, 0.32, 0.1],
        [0.24, -0.26, 0.12],
      ]) {
        ctx.beginPath();
        ctx.arc(mx + cx * r, my + cy * r, cr * r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawGasGiant = (w: number, h: number, alt: number) => {
      if (alt < 56 || alt > 96) return;
      const vis = alt < 68 ? (alt - 56) / 12 : alt > 86 ? (96 - alt) / 10 : 1;
      const gx = w * 0.18;
      const gy = h * 0.34 + (alt - 72) * 9;
      const r = Math.min(w, h) * 0.095;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(-0.26);
      ctx.globalAlpha = vis * 0.7;

      // Back ring arc
      ctx.strokeStyle = "rgba(253,230,138,0.48)";
      ctx.lineWidth = r * 0.22;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 2.05, r * 0.42, 0, Math.PI, Math.PI * 2);
      ctx.stroke();

      // Planet sphere
      const pg = ctx.createLinearGradient(0, -r, 0, r);
      pg.addColorStop(0, "#6366f1");
      pg.addColorStop(0.35, "#38bdf8");
      pg.addColorStop(0.65, "#a78bfa");
      pg.addColorStop(1, "#1e1b4b");
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Front ring arc
      ctx.strokeStyle = "rgba(254,240,138,0.68)";
      ctx.lineWidth = r * 0.14;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 2.05, r * 0.42, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    };

    const drawHorizonPortal = (w: number, h: number, alt: number) => {
      if (alt < 78) return;
      const vis = Math.min(1, (alt - 78) / 20);
      const hx = w / 2;
      const hy = h * 0.22;
      const r = Math.min(w, h) * 0.13;
      ctx.save();
      ctx.globalAlpha = vis * 0.85;
      // Radiant halo
      const hg = ctx.createRadialGradient(hx, hy, r * 0.2, hx, hy, r * 3.1);
      hg.addColorStop(0, "rgba(254,240,138,0.7)");
      hg.addColorStop(0.28, "rgba(245,158,11,0.34)");
      hg.addColorStop(0.6, "rgba(167,139,250,0.14)");
      hg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(hx, hy, r * 3.1, 0, Math.PI * 2);
      ctx.fill();
      // Tilted golden accretion disk
      ctx.translate(hx, hy);
      ctx.rotate(stateRef.current.phaseTime * 0.08);
      ctx.strokeStyle = "rgba(253,224,71,0.6)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.9, r * 0.36, -0.18, 0, Math.PI * 2);
      ctx.stroke();
      // Dark singularity core
      ctx.fillStyle = "#03050c";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    };

    const frame = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const isLight = themeRef.current === "light";
      const st = stateRef.current;
      st.phaseTime += 0.016;

      // Smoothly ease altitude sky gradient
      st.altitude += (st.targetAltitude - st.altitude) * (reducedMotion ? 1 : 0.05);
      const sky = interpolateSkyStop(st.altitude, isLight);
      const rush = reducedMotion ? 0 : st.flightVel;
      st.flightVel *= 0.94;
      if (st.flightVel < 0.05) st.flightVel = 0;
      st.thrustGlow *= 0.955;
      if (st.thrustGlow < 0.01) st.thrustGlow = 0;

      // 1. Multi-layer altitude sky gradient
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, rgbCss(sky.top));
      grad.addColorStop(0.55, rgbCss(sky.mid));
      grad.addColorStop(1, rgbCss(sky.bot));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 2. Atmospheric horizon glow
      if (sky.horizonGlow > 0.02) {
        const hg = ctx.createRadialGradient(w / 2, h * 1.04, 10, w / 2, h * 1.04, Math.max(w, h) * 0.65);
        if (st.altitude > 82) {
          hg.addColorStop(0, `rgba(245, 183, 49, ${(sky.horizonGlow * 0.36).toFixed(3)})`);
          hg.addColorStop(0.45, `rgba(251, 146, 60, ${(sky.horizonGlow * 0.14).toFixed(3)})`);
        } else {
          hg.addColorStop(0, isLight
            ? `rgba(255, 255, 255, ${(sky.horizonGlow * 0.52).toFixed(3)})`
            : `rgba(56, 189, 248, ${(sky.horizonGlow * 0.19).toFixed(3)})`);
          hg.addColorStop(0.55, isLight
            ? `rgba(254, 243, 199, ${(sky.horizonGlow * 0.24).toFixed(3)})`
            : `rgba(245, 158, 11, ${(sky.horizonGlow * 0.08).toFixed(3)})`);
        }
        hg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = hg;
        ctx.fillRect(0, 0, w, h);
      }

      // 3. Evolving Volumetric Multi-Lobe Nebulae + Milky Way Band
      const scrollParallax = Math.min(180, st.scrollY * 0.12);
      const nebBase = Math.max(0.08, sky.nebulaAlpha);
      ctx.save();
      for (const lobe of st.nebulae) {
        const lx = w * lobe.xRatio + Math.sin(st.phaseTime * lobe.drift + lobe.phase) * w * 0.045 - st.pointerX * 0.6;
        const ly = h * lobe.yRatio + Math.cos(st.phaseTime * lobe.drift * 0.8 + lobe.phase) * h * 0.03 - scrollParallax * 0.35;
        const lr = Math.max(w, h) * lobe.rRatio;
        const lg = ctx.createRadialGradient(lx, ly, lr * 0.06, lx, ly, lr);
        const lobeAlpha = isLight ? nebBase * 0.08 : nebBase * 0.24;
        lg.addColorStop(0, `rgba(${lobe.color}, ${lobeAlpha.toFixed(3)})`);
        lg.addColorStop(0.5, `rgba(${lobe.color}, ${(lobeAlpha * 0.35).toFixed(3)})`);
        lg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = lg;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();

      if (sky.nebulaAlpha > 0.01) {
        ctx.save();
        ctx.translate(w / 2, h * 0.42 - scrollParallax * 0.2);
        ctx.rotate(-0.32);
        const ng = ctx.createLinearGradient(0, -h * 0.3, 0, h * 0.3);
        ng.addColorStop(0, "rgba(0,0,0,0)");
        ng.addColorStop(0.35, `rgba(56, 189, 248, ${(sky.nebulaAlpha * 0.11).toFixed(3)})`);
        ng.addColorStop(0.55, `rgba(167, 139, 250, ${(sky.nebulaAlpha * 0.19).toFixed(3)})`);
        ng.addColorStop(0.75, `rgba(244, 114, 182, ${(sky.nebulaAlpha * 0.08).toFixed(3)})`);
        ng.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = ng;
        ctx.fillRect(-w, -h * 0.3, w * 2, h * 0.6);
        ctx.restore();
      }

      // 3b. Subtle Atmospheric Aurora Ribbon (upper stratosphere 18..44)
      if (!reducedMotion && !isLight && st.altitude >= 16 && st.altitude <= 46) {
        const av = st.altitude < 24 ? (st.altitude - 16) / 8 : st.altitude > 38 ? (46 - st.altitude) / 8 : 1;
        ctx.save();
        ctx.globalAlpha = av * 0.16;
        ctx.beginPath();
        const ay = h * 0.26;
        ctx.moveTo(0, ay);
        for (let x = 0; x <= w; x += 60) {
          ctx.lineTo(x, ay + Math.sin(x * 0.008 + st.phaseTime * 0.6) * 26);
        }
        ctx.strokeStyle = "#34d399";
        ctx.lineWidth = 28;
        ctx.stroke();
        ctx.restore();
      }

      // 3c. Observatory Peripheral Coordinate Hairlines (wide screens only, ultra-restrained)
      if (w >= 1120) {
        ctx.save();
        ctx.strokeStyle = isLight ? "rgba(15,23,42,0.065)" : "rgba(255,255,255,0.045)";
        ctx.lineWidth = 1;
        for (let i = 1; i <= 5; i++) {
          const ty = (h / 6) * i - (scrollParallax * 0.08);
          ctx.beginPath();
          ctx.moveTo(12, ty);
          ctx.lineTo(22, ty);
          ctx.moveTo(w - 12, ty);
          ctx.lineTo(w - 22, ty);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Deep-space landmarks (Gantry -> Earth limb -> Moon -> Gas Giant -> Googol Portal)
      drawGantry(w, h, st.altitude, isLight);
      if (sky.earthAlpha > 0.02) {
        const er = Math.max(w, h) * 1.18;
        const ey = h + er - (76 - (st.altitude - 32) * 1.4);
        ctx.save();
        ctx.beginPath();
        ctx.arc(w / 2, ey, er, Math.PI * 1.12, Math.PI * 1.88);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(sky.earthAlpha * 0.65).toFixed(3)})`;
        ctx.lineWidth = 4.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(w / 2, ey, er - 2, Math.PI * 1.12, Math.PI * 1.88);
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fillStyle = `rgba(14, 116, 144, ${(sky.earthAlpha * 0.18).toFixed(3)})`;
        ctx.fill();
        ctx.restore();

        // Tiny drifting LEO satellite silhouette
        if (!reducedMotion && st.altitude >= 28 && st.altitude <= 62) {
          const sx = ((st.phaseTime * 18) % (w + 160)) - 80;
          const sy = h * 0.24 + Math.sin(st.phaseTime * 0.8) * 10;
          ctx.save();
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = "#38bdf8";
          ctx.fillRect(sx - 14, sy - 3, 9, 6);
          ctx.fillRect(sx + 5, sy - 3, 9, 6);
          ctx.fillStyle = "#e2e8f0";
          ctx.fillRect(sx - 3, sy - 4, 6, 8);
          ctx.restore();
        }
      }
      drawMoon(w, h, st.altitude, isLight);
      drawGasGiant(w, h, st.altitude);
      drawHorizonPortal(w, h, st.altitude);

      // 5. Drifting + rushing altitude clouds near Launch Pad / Troposphere
      if (sky.cloudAlpha > 0.01) {
        for (const c of st.clouds) {
          if (!reducedMotion) {
            c.x += c.vx * (1 + st.warpBoost * 0.8);
            c.y += rush * (0.45 + (c.r / 200));
            if (c.x - c.r > w + 80) c.x = -c.r - 40;
            if (c.y - c.r > h + 60) c.y = -c.r - 30;
          }
          const cg = ctx.createRadialGradient(c.x, c.y, c.r * 0.1, c.x, c.y, c.r);
          const col = isLight ? "255,255,255" : "186,230,253";
          cg.addColorStop(0, `rgba(${col}, ${(c.alpha * sky.cloudAlpha * (isLight ? 0.88 : 0.24)).toFixed(3)})`);
          cg.addColorStop(1, `rgba(${col}, 0)`);
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, c.r * 1.45, c.r * 0.46, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. Parallax Starfield + Downward Velocity Shift + Warp Streaks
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
            // Rocket upward motion shifts stars visually downward!
            s.y += rush * (1.8 + (1 - s.z / 980) * 6);
            if (s.z <= 2 || s.y > 680) {
              s.x = (Math.random() - 0.5) * 1800;
              s.y = rush > 2 ? -520 - Math.random() * 460 : (Math.random() - 0.5) * 1000;
              s.z = 980;
              s.pz = 980;
            }
            const sx = (s.x / s.z) * 520 + cx;
            const sy = (s.y / s.z) * 520 + cy;
            if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;
            const alpha = Math.max(0.08, Math.min(0.95, 1 - s.z / 980)) * starMult;

            if (st.warpBoost > 0.35 || rush > 4) {
              ctx.strokeStyle = isLight ? "rgba(8,145,178,0.45)" : st.warpColor;
              ctx.globalAlpha = alpha * Math.min(1, Math.max(st.warpBoost / 3.2, rush / 24));
              ctx.lineWidth = s.size * 1.5;
              ctx.beginPath();
              if (rush > 4 && st.warpBoost <= 0.35) {
                ctx.moveTo(sx, sy - Math.min(48, rush * 1.8));
              } else {
                ctx.moveTo((s.x / s.pz) * 520 + cx, (s.y / s.pz) * 520 + cy);
              }
              ctx.lineTo(sx, sy);
              ctx.stroke();
            }
            const twinkle = 0.72 + 0.28 * Math.sin(st.phaseTime * 2.2 + s.phase);
            ctx.globalAlpha = alpha * twinkle * (isLight ? 0.45 : 0.85);
            ctx.fillStyle = isLight ? "#0f172a" : s.tint;
            ctx.beginPath();
            ctx.arc(sx, sy, s.size * (0.65 + alpha * 0.75), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }

      // 7. Tumbling Asteroid Belt Silhouettes (altitude 40..78)
      if (!reducedMotion && st.altitude >= 36 && st.altitude <= 80) {
        const av = st.altitude < 48 ? (st.altitude - 36) / 12 : st.altitude > 68 ? (80 - st.altitude) / 12 : 1;
        ctx.save();
        ctx.globalAlpha = av * (isLight ? 0.25 : 0.48);
        for (const a of st.asteroids) {
          a.y += a.speed + rush * 0.75;
          a.rot += a.vrot;
          if (a.y - a.r > h + 30) {
            a.y = -a.r - 20;
            a.x = Math.random() * w;
          }
          ctx.save();
          ctx.translate(a.x, a.y);
          ctx.rotate(a.rot);
          ctx.fillStyle = isLight ? "#475569" : "#1e293b";
          ctx.strokeStyle = isLight ? "#0f172a" : "#64748b";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          a.pts.forEach(([px, py], idx) => {
            if (idx === 0) ctx.moveTo(px * a.r, py * a.r);
            else ctx.lineTo(px * a.r, py * a.r);
          });
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

      // 8. Icy Diagonal Comets in High Orbit / Kuiper Rim
      if (!reducedMotion && st.altitude >= 48) {
        ctx.save();
        for (const cm of st.comets) {
          cm.x += cm.vx;
          cm.y += cm.vy + rush * 0.5;
          if (cm.x > w + cm.len || cm.y > h + cm.len) {
            cm.x = -cm.len;
            cm.y = Math.random() * h * 0.6;
          }
          const cg = ctx.createLinearGradient(cm.x, cm.y, cm.x - cm.len, cm.y - cm.len * 0.28);
          cg.addColorStop(0, `rgba(186,230,253,${cm.alpha})`);
          cg.addColorStop(1, "rgba(186,230,253,0)");
          ctx.strokeStyle = cg;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cm.x, cm.y);
          ctx.lineTo(cm.x - cm.len, cm.y - cm.len * 0.28);
          ctx.stroke();
          ctx.fillStyle = "#e0f2fe";
          ctx.beginPath();
          ctx.arc(cm.x, cm.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 8b. Periodic shooting stars / meteors in stratosphere & deep space
      if (!reducedMotion && st.altitude >= 12) {
        if (Math.random() < 0.012 && st.meteors.length < 2) {
          st.meteors.push({
            x: Math.random() * w * 0.75,
            y: Math.random() * h * 0.35,
            vx: 9 + Math.random() * 7,
            vy: 4 + Math.random() * 3.5,
            life: 1,
            len: 95 + Math.random() * 75,
          });
        }
        ctx.save();
        for (let i = st.meteors.length - 1; i >= 0; i--) {
          const m = st.meteors[i];
          m.x += m.vx;
          m.y += m.vy + rush * 0.4;
          m.life -= 0.028;
          if (m.life <= 0) {
            st.meteors.splice(i, 1);
            continue;
          }
          const mg = ctx.createLinearGradient(m.x, m.y, m.x - m.len, m.y - m.len * 0.42);
          mg.addColorStop(0, `rgba(255,255,255,${(m.life * 0.9).toFixed(3)})`);
          mg.addColorStop(0.35, `rgba(186,230,253,${(m.life * 0.55).toFixed(3)})`);
          mg.addColorStop(1, "rgba(186,230,253,0)");
          ctx.strokeStyle = mg;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(m.x - m.len, m.y - m.len * 0.42);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 8c. Subtle foreground cosmic dust motes drifting lazily
      if (!reducedMotion && !isLight) {
        ctx.save();
        ctx.fillStyle = "#e0f2fe";
        for (const dm of st.dust) {
          dm.x += dm.vx;
          dm.y += dm.vy + rush * 0.25;
          if (dm.x < -10) dm.x = w + 10;
          if (dm.x > w + 10) dm.x = -10;
          if (dm.y < -10) dm.y = h + 10;
          if (dm.y > h + 10) dm.y = -10;
          ctx.globalAlpha = dm.alpha;
          ctx.beginPath();
          ctx.arc(dm.x, dm.y, dm.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 9. Edge Plasma Speed-Lines during rocket surge
      if (!reducedMotion && rush > 3) {
        const lineAlpha = Math.min(0.85, (rush - 3) / 18);
        ctx.save();
        ctx.strokeStyle = st.thrustColor;
        ctx.lineWidth = 1.6;
        for (const ln of st.speedLines) {
          ln.y += ln.speed + rush * 1.4;
          if (ln.y > h + ln.len) ln.y = -ln.len;
          ctx.globalAlpha = ln.alpha * lineAlpha;
          ctx.beginPath();
          ctx.moveTo(ln.x, ln.y);
          ctx.lineTo(ln.x, ln.y + ln.len);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 10. Bottom-Edge Thruster Afterburner Glow + Shock-Diamond Core during liftoff / climb
      if (st.thrustGlow > 0.02) {
        ctx.save();
        const tg = ctx.createRadialGradient(w / 2, h + 40, 20, w / 2, h + 40, Math.max(w * 0.52, 340));
        tg.addColorStop(0, st.thrustColor);
        tg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = st.thrustGlow * 0.4;
        ctx.fillStyle = tg;
        ctx.fillRect(0, h * 0.45, w, h * 0.55);

        // Incandescent white-hot inner nozzle core
        const cg = ctx.createRadialGradient(w / 2, h + 12, 4, w / 2, h + 12, Math.min(w * 0.28, 220));
        cg.addColorStop(0, "rgba(254,249,195,0.9)");
        cg.addColorStop(0.45, st.thrustColor);
        cg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = st.thrustGlow * 0.45;
        ctx.fillStyle = cg;
        ctx.fillRect(0, h * 0.72, w, h * 0.28);
        ctx.restore();
      }

      // 11. Shockwave & Mach Sonic Boom Rings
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

      // 12. Exhaust Smoke, Sparks & Confetti
      for (let i = st.particles.length - 1; i >= 0; i--) {
        const p = st.particles[i];
        p.x += p.vx;
        p.y += p.vy + (p.kind === "smoke" ? rush * 0.28 : 0);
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

      // 13. Whole-Website Spring Propulsion + Micro-Shake (zero React re-renders!)
      const wrap = flightRef.current;
      if (wrap) {
        if (!reducedMotion) {
          // Spring returning pageOffsetY -> 0
          st.pageVelY += -st.pageOffsetY * 0.12;
          st.pageVelY *= 0.78;
          st.pageOffsetY += st.pageVelY;
          if (Math.abs(st.pageOffsetY) < 0.08 && Math.abs(st.pageVelY) < 0.08) {
            st.pageOffsetY = 0;
            st.pageVelY = 0;
          }
          let sx = 0;
          let sy = st.pageOffsetY;
          if (st.shakePower > 0.2) {
            const maxX = w < 640 ? Math.min(st.shakePower, 5) : st.shakePower;
            sx = (Math.random() - 0.5) * 2 * maxX;
            sy += (Math.random() - 0.5) * 2 * st.shakePower;
            st.shakePower *= 0.84;
          } else {
            st.shakePower = 0;
          }
          if (sx === 0 && sy === 0) {
            if (wrap.style.transform) {
              wrap.style.transform = "";
              wrap.style.willChange = "";
            }
          } else {
            wrap.style.willChange = "transform";
            wrap.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
          }
        } else if (wrap.style.transform) {
          wrap.style.transform = "";
          wrap.style.willChange = "";
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      if (flightTimerRef.current !== null) {
        window.clearTimeout(flightTimerRef.current);
        flightTimerRef.current = null;
      }
      window.removeEventListener("resize", onResize);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("scroll", onScroll);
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
        boostFlight,
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full"
      />
      <div
        ref={flightRef}
        className="relative z-10 flex min-h-dvh flex-col"
      >
        {children}
      </div>
    </WarpContext.Provider>
  );
}

/**
 * Portals viewport-locked overlays/rails to document.body so whole-page
 * flight transforms on CosmicCanvasProvider never shift fixed positioning.
 */
export function ViewportPortal({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  if (!mounted || typeof document === "undefined") return null;
  return createPortal(children, document.body);
}
