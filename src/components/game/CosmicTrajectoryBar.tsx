"use client";

import React from "react";
import { motion } from "framer-motion";
import { Flame, Rocket } from "lucide-react";
import { TIERS } from "@/lib/engine/constants";
import { getCosmicZone, scoreToDistanceExponent } from "@/lib/engine/rarity";
import { ScoreOdometer } from "@/components/motion/ScoreOdometer";
import type { TierId } from "@/lib/types";

interface CosmicTrajectoryBarProps {
  totalScore: number;
  promptCount: number;
  currentIndex: number;
  steps: Array<{ tier: TierId; points: number }>;
  rareStreak?: number;
}

const MILESTONES = [
  { pct: 0, label: "10⁰" },
  { pct: 25, label: "Belt" },
  { pct: 50, label: "Kuiper" },
  { pct: 75, label: "Milky Way" },
  { pct: 100, label: "10¹⁰⁰" },
];

export function CosmicTrajectoryBar({
  totalScore,
  promptCount,
  currentIndex,
  steps,
  rareStreak = 0,
}: CosmicTrajectoryBarProps) {
  const exp = scoreToDistanceExponent(totalScore);
  const zone = getCosmicZone(totalScore);

  return (
    <div className="glass-panel rounded-2xl px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <ScoreOdometer
            value={totalScore}
            suffix=" pts"
            className="text-sm font-bold text-amber-300"
          />
          <span className="text-[var(--text-soft)]">·</span>
          <span className="font-mono-num text-cyan-300">
            10<sup>{exp}</sup>
          </span>
          <span className="hidden text-[var(--text-soft)] sm:inline">·</span>
          <span className="hidden text-[var(--text-muted)] sm:inline">
            {zone.label}
          </span>
          {rareStreak >= 2 && (
            <motion.span
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="inline-flex items-center gap-1 rounded-full border border-orange-400/50 bg-orange-500/20 px-2 py-0.5 text-[10px] font-bold text-orange-300"
            >
              <Flame className="h-3 w-3" />
              HOT ×{rareStreak}
            </motion.span>
          )}
        </div>

        {/* 7 Prompt Pips */}
        <div className="flex items-center gap-1.5">
          {Array.from({ length: promptCount }).map((_, idx) => {
            const done = steps[idx];
            const isActive = idx === currentIndex && !done;
            const bg = done
              ? TIERS[done.tier].color
              : isActive
                ? "#22d3ee"
                : "rgba(148,163,184,0.22)";
            return (
              <motion.span
                key={idx}
                layout
                title={
                  done
                    ? `Q${idx + 1}: ${TIERS[done.tier].label} (+${done.points})`
                    : `Q${idx + 1}`
                }
                className={`h-2.5 rounded-full transition-colors ${
                  isActive ? "w-6 animate-pulse" : done ? "w-3.5" : "w-2.5"
                }`}
                style={{ backgroundColor: bg }}
              />
            );
          })}
        </div>
      </div>

      {/* Living Orbital Trajectory Track with Rocket Probe */}
      <div className="relative mt-4 pb-3">
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-700/35">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-blue-400 via-violet-400 via-orange-400 to-amber-300"
            initial={false}
            animate={{ width: `${Math.max(3, exp)}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 20 }}
          />
        </div>
        <motion.span
          aria-hidden="true"
          className="absolute top-[-7px] flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full border border-amber-300 bg-slate-950 text-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.75)]"
          initial={false}
          animate={{ left: `${Math.max(3, Math.min(97, exp))}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 20 }}
        >
          <Rocket className="h-3.5 w-3.5 rotate-45" />
        </motion.span>
        <div className="mt-2 flex justify-between font-mono-num text-[9px] uppercase tracking-wider text-[var(--text-soft)]">
          {MILESTONES.map((m) => (
            <span key={m.label}>{m.label}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
