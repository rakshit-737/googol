"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, X } from "lucide-react";
import { ViewportPortal, useWarp } from "@/components/motion/CosmicCanvas";
import { RocketSvg } from "@/components/motion/RocketSvg";
import { ScoreOdometer } from "@/components/motion/ScoreOdometer";
import { soundEngine } from "@/lib/audio";
import { TIERS } from "@/lib/engine/constants";
import { getCosmicZone, scoreToDistanceExponent } from "@/lib/engine/rarity";
import type { TierId } from "@/lib/types";

export interface ReplayStep {
  promptIndex: number;
  promptText: string;
  answerLabel: string;
  tier: TierId;
  points: number;
  isFirstDiscovery?: boolean;
}

interface FlightReplayModalProps {
  steps: ReplayStep[];
  finalScore: number;
  onClose: () => void;
}

/**
 * Shareable 6-second ascent montage flying a rocket from Launch Pad (10^0)
 * through every prompt milestone of a finished 7-round run.
 */
export function FlightReplayModal({
  steps,
  finalScore,
  onClose,
}: FlightReplayModalProps) {
  const {
    setAltitude,
    triggerWarp,
    triggerSonicBoom,
    triggerBurst,
    triggerConfetti,
    triggerSmokePlume,
    triggerShake,
    boostFlight,
  } = useWarp();

  const [idx, setIdx] = useState(-1); // -1 = ignition, 0..n-1 = prompts, n = finish
  const [runningScore, setRunningScore] = useState(0);

  useEffect(() => {
    const timers: number[] = [];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stepMs = reduced ? 320 : 820;

    setAltitude(0);
    soundEngine.setAltitude(0);
    soundEngine.setMusicMode("launch");
    soundEngine.playIgnitionStart();
    triggerSmokePlume(0.5, 0.85, 28);

    let acc = 0;
    steps.forEach((step, i) => {
      acc += step.points;
      const snapshot = acc;
      timers.push(
        window.setTimeout(() => {
          const exp = scoreToDistanceExponent(snapshot);
          setIdx(i);
          setRunningScore(snapshot);
          setAltitude(exp);
          soundEngine.setAltitude(exp);
          soundEngine.playTierReveal(step.tier);
          boostFlight(
            step.tier === "googol" ? 32 : step.tier === "nebula" ? 24 : step.tier === "comet" ? 16 : 8,
            TIERS[step.tier].color,
            step.tier === "stall" ? "stall" : step.tier === "decoy" ? "decoy" : step.tier === "googol" ? "googol" : "normal",
          );
          if (step.tier === "googol" || step.tier === "nebula") {
            triggerSonicBoom(TIERS[step.tier].color);
            triggerWarp(step.tier === "googol" ? 10 : 6.5, TIERS[step.tier].color);
            triggerBurst(TIERS[step.tier].color, step.tier === "googol" ? 56 : 32);
            triggerShake(step.tier === "googol" ? 7 : 4);
          } else if (step.tier === "comet") {
            triggerWarp(4.2, TIERS[step.tier].color);
          }
        }, 480 + i * stepMs),
      );
    });

    timers.push(
      window.setTimeout(() => {
        setIdx(steps.length);
        setRunningScore(finalScore);
        const endExp = scoreToDistanceExponent(finalScore);
        setAltitude(endExp);
        soundEngine.setAltitude(endExp);
        soundEngine.setMusicMode("victory");
        soundEngine.playVictory();
        triggerConfetti(72);
        triggerWarp(8, "#f5b731");
      }, 480 + steps.length * stepMs + 220),
    );

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === " ") {
        e.preventDefault();
        soundEngine.setMusicMode("ambient");
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("keydown", onKey);
      soundEngine.setMusicMode("ambient");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = idx >= 0 && idx < steps.length ? steps[idx] : null;
  const finished = idx >= steps.length;
  const exp = scoreToDistanceExponent(runningScore);
  const zone = getCosmicZone(runningScore);
  const activeColor = current ? TIERS[current.tier].color : "#f5b731";

  return (
    <ViewportPortal>
    <div
      data-testid="flight-replay-modal"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Flight Log Launch Replay"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close launch replay"
        className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-400/50 hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
        Close
      </button>

      {/* Altitude & Score Header */}
      <div className="mb-6 flex items-baseline gap-4 text-center">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Altitude
          </div>
          <div className="font-mono-num text-3xl font-extrabold text-cyan-300">
            10<sup>{exp}</sup>
          </div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Score
          </div>
          <ScoreOdometer
            value={runningScore}
            duration={0.45}
            className="text-4xl font-extrabold text-amber-300"
          />
        </div>
      </div>

      {/* Ascending Rocket */}
      <motion.div
        animate={{
          y: finished ? -16 : idx === -1 ? 18 : -10,
          scale: finished ? 1.1 : 1,
        }}
        transition={{ type: "spring", stiffness: 160, damping: 18 }}
        className="mb-6"
      >
        <RocketSvg
          size={92}
          accentColor="#38bdf8"
          flameColor={activeColor}
          thrust={finished ? 0.55 : idx === -1 ? 0.45 : current?.tier === "stall" ? 0.15 : 0.95}
          stageDetached={exp >= 55}
          machActive={Boolean(current && (current.tier === "comet" || current.tier === "nebula" || current.tier === "googol"))}
        />
      </motion.div>

      {/* Milestone Card */}
      <div className="min-h-[140px] w-full max-w-md text-center">
        <AnimatePresence mode="wait">
          {finished ? (
            <motion.div
              key="done"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-panel rounded-3xl border border-amber-400/40 p-6"
            >
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-0.5 text-xs font-bold text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                {zone.label}
              </div>
              <div className="font-display mt-2 text-3xl font-bold">
                {finalScore} / 700 pts
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Peak horizon: 10<sup>{exp}</sup> · Press Close or Esc anytime
              </p>
              <button
                type="button"
                onClick={onClose}
                className="gold-btn mt-4 rounded-xl px-5 py-2 text-xs font-bold"
              >
                Back to Flight Log
              </button>
            </motion.div>
          ) : current ? (
            <motion.div
              key={current.promptIndex}
              initial={{ opacity: 0, y: 16, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ duration: 0.25 }}
              className="glass-panel rounded-3xl p-5"
              style={{ borderColor: `${activeColor}88` }}
            >
              <span
                className="inline-block rounded-full px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-950"
                style={{ backgroundColor: activeColor }}
              >
                Q{current.promptIndex + 1} ·{" "}
                {current.isFirstDiscovery ? "FIRST DISCOVERY" : TIERS[current.tier].label} · +{current.points}
              </span>
              <div className="mt-2 text-xs text-[var(--text-muted)]">
                {current.promptText}
              </div>
              <div className="font-display mt-1 text-2xl font-bold">
                {current.answerLabel}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="ignite"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="font-mono-num text-sm font-bold uppercase tracking-[0.25em] text-amber-300"
            >
              T-0 · Main Engine Start
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Progress dots */}
      <div className="mt-6 flex items-center gap-2">
        {steps.map((s, i) => (
          <span
            key={s.promptIndex}
            className={`h-2 rounded-full transition-all ${
              i === idx ? "w-6" : i < idx ? "w-3" : "w-2 opacity-30"
            }`}
            style={{ backgroundColor: TIERS[s.tier].color }}
          />
        ))}
      </div>
    </div>
    </ViewportPortal>
  );
}
