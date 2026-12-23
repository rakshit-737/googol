"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Sparkles, Zap } from "lucide-react";
import { ViewportPortal, useWarp } from "@/components/motion/CosmicCanvas";
import { RocketSvg } from "@/components/motion/RocketSvg";
import { soundEngine } from "@/lib/audio";
import { TIERS } from "@/lib/engine/constants";
import { formatPct, getCosmicZone, scoreToDistanceExponent } from "@/lib/engine/rarity";
import { getDurationMultiplier, getFxSettings } from "@/lib/fx-settings";
import type { SubmitResult } from "@/lib/types";

interface RocketLaunchSequenceProps {
  result: SubmitResult;
  startScore: number;
  endScore: number;
  probeAccent?: string;
  onComplete: () => void;
}

const BASE_MS: Record<string, number> = {
  stall: 680,
  echo: 740,
  decoy: 1200,
  drifter: 980,
  comet: 1280,
  nebula: 1520,
  googol: 1880,
};

/**
 * Full-screen sky-to-horizon rocket launch overlay fired on prompt lock-in.
 * - Tier-scaled choreography (Stall fizzle, Decoy barrier crash, Mach sonic boom,
 *   booster separation, Googol hit-stop supernova).
 * - Always skippable via click, Space, or Enter.
 * - Respects Turbo / Minimal FX settings and prefers-reduced-motion.
 */
export function RocketLaunchSequence({
  result,
  startScore,
  endScore,
  probeAccent = "#38bdf8",
  onComplete,
}: RocketLaunchSequenceProps) {
  const {
    triggerWarp,
    triggerBurst,
    triggerSonicBoom,
    triggerSmokePlume,
    triggerConfetti,
    triggerShake,
    setAltitude,
    boostFlight,
  } = useWarp();

  const meta = TIERS[result.tier];
  const isDecoy = result.tier === "decoy";
  const isStall = result.tier === "stall";
  const isMach =
    result.tier === "comet" ||
    result.tier === "nebula" ||
    result.tier === "googol";
  const isStageSep = result.tier === "nebula" || result.tier === "googol";
  const isGoogol = result.tier === "googol";

  const [stageDetached, setStageDetached] = useState(false);
  const [machActive, setMachActive] = useState(false);
  const [showBarrier, setShowBarrier] = useState(false);
  const [cracked, setCracked] = useState(false);
  const [flashColor, setFlashColor] = useState<string | null>(null);
  const [altExp, setAltExp] = useState(() => scoreToDistanceExponent(startScore));
  const [needlePct, setNeedlePct] = useState(100);
  const [callLabel, setCallLabel] = useState(() =>
    isStall ? "IGNITION..." : "LIFTOFF!",
  );
  const [turboMode, setTurboMode] = useState(false);

  const doneRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onCompleteRef.current();
  };

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fx = getFxSettings();
    const mult = getDurationMultiplier(fx.launchSpeed, reduced);
    const endExp = scoreToDistanceExponent(endScore);

    if (mult === 0) {
      setAltitude(endExp);
      soundEngine.setAltitude(endExp);
      soundEngine.playTierReveal(result.tier);
      finish();
      return;
    }

    setTurboMode(mult < 1);
    const totalMs = Math.max(300, Math.round((BASE_MS[result.tier] ?? 950) * mult));
    const timers: number[] = [];
    const schedule = (ms: number, fn: () => void) => {
      timers.push(window.setTimeout(fn, ms));
    };

    soundEngine.setMusicMode("launch");
    soundEngine.playRocketLaunch(result.tier);
    triggerSmokePlume(0.5, 0.88, isGoogol ? 34 : 20);
    // Blast the ENTIRE website downward through deep space!
    boostFlight(
      isGoogol ? 34 : isStageSep ? 26 : isMach ? 20 : result.tier === "drifter" ? 13 : 7,
      meta.color,
      isStall ? "stall" : isDecoy ? "decoy" : isGoogol ? "googol" : "normal",
    );
    if (!isStall) triggerShake(isGoogol ? 8 : isMach ? 5 : 3);

    // Animate altitude HUD smoothly
    const startExp = scoreToDistanceExponent(startScore);
    const targetFreqPct = Math.min(100, Math.max(0.1, (result.effectiveFreq ?? 0.5) * 100));
    const tickStart = performance.now();
    let raf = 0;
    let lastTickIdx = -1;

    const tickHud = (now: number) => {
      if (doneRef.current) return;
      const p = Math.min(1, (now - tickStart) / (totalMs * 0.86));
      const eased = 1 - Math.pow(1 - p, 3);
      const curExp = Math.round(startExp + (endExp - startExp) * eased);
      setAltExp(curExp);
      setAltitude(curExp);
      soundEngine.setAltitude(curExp);

      const curNeedle = 100 - (100 - targetFreqPct) * eased;
      setNeedlePct(curNeedle);

      const tickIdx = Math.floor(p * 6);
      if (tickIdx > lastTickIdx && !isStall && p < 0.95) {
        lastTickIdx = tickIdx;
        soundEngine.playRarityTick(p);
      }
      if (p < 1) raf = requestAnimationFrame(tickHud);
    };
    raf = requestAnimationFrame(tickHud);

    if (isStall) {
      schedule(totalMs * 0.3, () => {
        setCallLabel("LAUNCH ABORT");
        setCracked(true);
      });
    } else if (isDecoy) {
      schedule(totalMs * 0.34, () => {
        setShowBarrier(true);
        setCracked(true);
        setCallLabel("CROWD SPIKE!");
        setFlashColor("rgba(244,63,94,0.34)");
        triggerShake(10);
        triggerBurst("#f43f5e", 42);
        soundEngine.playDecoyImpact();
        schedule(180, () => setFlashColor(null));
      });
    } else if (isMach) {
      schedule(totalMs * 0.32, () => {
        setMachActive(true);
        setCallLabel("MACH 1 BREAK!");
        triggerSonicBoom(meta.color);
        triggerWarp(isGoogol ? 11 : isMach ? 6.5 : 4, meta.color);
        triggerShake(isGoogol ? 9 : 6);
      });
    }

    if (isStageSep) {
      schedule(totalMs * 0.54, () => {
        setStageDetached(true);
        setCallLabel(result.isFirstDiscovery ? "FIRST DISCOVERY!" : getCosmicZone(endScore).label.toUpperCase());
        triggerSmokePlume(0.5, 0.55, 18);
      });
    }

    if (isGoogol) {
      schedule(totalMs * 0.62, () => {
        setFlashColor("rgba(253,224,71,0.32)");
        triggerConfetti(72, ["#f5b731", "#fef08a", "#38bdf8", "#a78bfa", "#ffffff"]);
        triggerBurst("#f5b731", 70);
        soundEngine.playTierReveal("googol");
        schedule(160, () => setFlashColor(null));
      });
    } else {
      schedule(totalMs * 0.58, () => {
        soundEngine.playTierReveal(result.tier);
        if (result.tier === "comet" || result.tier === "nebula") {
          triggerBurst(meta.color, 36);
        }
      });
    }

    schedule(totalMs, () => {
      soundEngine.setMusicMode("ambient");
      finish();
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter" || e.key === "Escape") {
        e.preventDefault();
        soundEngine.setMusicMode("ambient");
        finish();
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flightSec = turboMode ? 0.34 : (BASE_MS[result.tier] ?? 950) / 1000;
  const rocketYFrames = isStall
    ? ["22vh", "6vh", "14vh"]
    : isDecoy
      ? ["34vh", "-6vh", "12vh"]
      : result.tier === "echo"
        ? ["36vh", "4vh"]
        : ["42vh", "-62vh"];

  const needleDeg = -90 + (1 - Math.min(100, needlePct) / 100) * 180;

  return (
    <ViewportPortal>
    <div
      data-testid="rocket-launch-overlay"
      onClick={() => {
        soundEngine.setMusicMode("ambient");
        finish();
      }}
      className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center overflow-hidden bg-slate-950/35 backdrop-blur-[2px]"
      role="status"
      aria-live="polite"
    >
      {/* Hit-stop / Impact Flash */}
      {flashColor && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-150"
          style={{ backgroundColor: flashColor }}
        />
      )}

      {/* One in a Googol radiant golden lens burst */}
      {isGoogol && flashColor && (
        <div
          aria-hidden="true"
          className="googol-ray-burst pointer-events-none absolute h-[520px] w-[520px] rounded-full"
          style={{
            background:
              "repeating-conic-gradient(from 0deg, rgba(254,240,138,0.42) 0deg 6deg, transparent 6deg 30deg)",
            maskImage: "radial-gradient(circle, rgba(0,0,0,1) 0%, rgba(0,0,0,0) 68%)",
            WebkitMaskImage: "radial-gradient(circle, rgba(0,0,0,1) 0%, rgba(0,0,0,0) 68%)",
          }}
        />
      )}

      {/* Decoy Red Crowd-Spike Barrier */}
      {showBarrier && (
        <div
          aria-hidden="true"
          className="barrier-flash pointer-events-none absolute inset-x-0 top-[36%] z-20 flex flex-col items-center"
        >
          <div className="h-1.5 w-full bg-gradient-to-r from-transparent via-rose-500 to-transparent shadow-[0_0_28px_rgba(244,63,94,0.9)]" />
          <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-rose-300/70 bg-rose-600 px-3 py-1 text-xs font-extrabold tracking-widest text-white shadow-lg">
            <Zap className="h-3.5 w-3.5" />
            CROWD SPIKE BARRIER
          </span>
        </div>
      )}

      {/* Left HUD Altimeter */}
      <div className="pointer-events-none absolute left-4 top-1/2 hidden -translate-y-1/2 flex-col items-start gap-2 rounded-2xl border border-white/15 bg-slate-950/70 px-4 py-3 backdrop-blur-md sm:flex">
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
          Altitude
        </span>
        <span className="font-mono-num text-3xl font-extrabold text-cyan-300">
          10<sup>{altExp}</sup>
        </span>
        <div className="flex h-28 w-2 flex-col justify-end overflow-hidden rounded-full bg-white/10">
          <div
            className="w-full rounded-full bg-gradient-to-t from-sky-400 via-violet-400 to-amber-300 transition-[height] duration-100"
            style={{ height: `${Math.max(4, altExp)}%` }}
          />
        </div>
        <span className="font-mono-num text-[10px] font-semibold text-amber-300">
          {callLabel}
        </span>
      </div>

      {/* Right HUD Rarity Gauge Needle */}
      {!isStall && (
        <div className="pointer-events-none absolute right-4 top-1/2 hidden -translate-y-1/2 flex-col items-center gap-1.5 rounded-2xl border border-white/15 bg-slate-950/70 px-4 py-3 backdrop-blur-md sm:flex">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Rarity Sweep
          </span>
          <svg viewBox="0 0 120 72" width="112" height="66" aria-hidden="true">
            <path
              d="M12 62 A48 48 0 0 1 108 62"
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <path
              d="M12 62 A48 48 0 0 1 108 62"
              fill="none"
              stroke={meta.color}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray="151"
              strokeDashoffset="35"
            />
            <g transform={`translate(60, 62) rotate(${needleDeg.toFixed(1)})`}>
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="-40"
                stroke="#f8fafc"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <circle cx="0" cy="0" r="5" fill={meta.color} />
            </g>
          </svg>
          <span className="font-mono-num text-sm font-bold" style={{ color: meta.color }}>
            {formatPct(result.effectiveFreq)}
          </span>
        </div>
      )}

      {/* Center Ascending Rocket */}
      <motion.div
        initial={{ y: "42vh", scale: 0.92, rotate: 0 }}
        animate={{
          y: rocketYFrames,
          scale: isGoogol ? [0.95, 1.18, 1.05] : [0.95, 1.06],
          rotate: isStall ? [0, -5, -18] : isDecoy ? [0, 0, -10] : 0,
        }}
        transition={{
          duration: flightSec,
          ease: isDecoy ? [0.22, 1, 0.36, 1] : [0.35, 0, 0.25, 1],
        }}
        className="relative z-10 flex flex-col items-center"
      >
        <RocketSvg
          size={isGoogol ? 118 : 96}
          accentColor={probeAccent}
          flameColor={meta.color}
          thrust={isStall ? 0.2 : isGoogol ? 1 : isMach ? 0.88 : 0.65}
          stageDetached={stageDetached}
          machActive={machActive}
          cracked={cracked}
        />
      </motion.div>

      {/* Center Impact Banner + Floating +Points */}
      <motion.div
        initial={{ opacity: 0, scale: 0.72, y: 26 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{
          delay: flightSec * 0.2,
          type: "spring",
          stiffness: 320,
          damping: 20,
        }}
        className="pointer-events-none absolute inset-x-0 bottom-[8%] z-20 flex flex-col items-center gap-1.5 px-4 text-center"
      >
        <div className="flex flex-col items-center gap-1 rounded-3xl border border-white/15 bg-slate-950/70 px-6 py-3.5 shadow-2xl backdrop-blur-md">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-black/20 px-4 py-1 text-xs font-extrabold uppercase tracking-[0.2em] text-slate-950 shadow-lg"
            style={{ backgroundColor: meta.color }}
          >
            {result.isFirstDiscovery && <Sparkles className="h-3.5 w-3.5" />}
            {result.isFirstDiscovery ? "FIRST DISCOVERY!" : result.tierLabel}
          </span>
          <div
            className="font-mono-num text-5xl font-extrabold drop-shadow-[0_4px_24px_rgba(0,0,0,0.8)] sm:text-6xl"
            style={{ color: meta.color }}
          >
            +{result.points}
          </div>
          <div className="text-xs font-medium text-slate-200/90">
            {callLabel} · Tap or press Space to skip
          </div>
        </div>
      </motion.div>
    </div>
    </ViewportPortal>
  );
}
