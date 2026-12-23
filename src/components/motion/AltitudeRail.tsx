"use client";

import React from "react";
import { motion } from "framer-motion";
import { ViewportPortal } from "@/components/motion/CosmicCanvas";
import { RocketSvg } from "@/components/motion/RocketSvg";
import { getCosmicZone, scoreToDistanceExponent } from "@/lib/engine/rarity";

const LANDMARKS = [
  { exp: 100, label: "10¹⁰⁰" },
  { exp: 84, label: "Galaxy" },
  { exp: 68, label: "Saturn" },
  { exp: 50, label: "Belt" },
  { exp: 34, label: "Moon" },
  { exp: 16, label: "LEO" },
  { exp: 0, label: "Pad" },
];

/**
 * Sleek vertical deep-space altitude rail docked on wide screens (xl+).
 * Moves smoothly upward like a flight telemetry gauge as the player answers.
 */
export function AltitudeRail({ totalScore }: { totalScore: number }) {
  const exp = scoreToDistanceExponent(totalScore);
  const zone = getCosmicZone(totalScore);

  return (
    <ViewportPortal>
    <aside
      aria-label="Cosmic altitude tracker"
      className="pointer-events-none fixed right-5 top-1/2 z-20 hidden -translate-y-1/2 flex-col items-center gap-4 xl:flex"
    >
      <div className="rounded-xl border border-white/10 bg-[var(--bg-elevated)]/85 px-2.5 py-1.5 text-center backdrop-blur-md">
        <div className="text-[9px] font-bold uppercase tracking-widest text-[var(--text-soft)]">
          Alt
        </div>
        <div className="font-mono-num text-sm font-extrabold text-cyan-300">
          10<sup>{exp}</sup>
        </div>
      </div>

      <div className="relative flex h-64 w-16 justify-center">
        {/* Track */}
        <div className="relative h-full w-1.5 overflow-hidden rounded-full bg-white/10">
          <motion.div
            initial={false}
            animate={{ height: `${Math.max(4, exp)}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 18 }}
            className="absolute inset-x-0 bottom-0 rounded-full bg-gradient-to-t from-sky-400 via-violet-400 to-amber-300"
          />
        </div>

        {/* Landmark Ticks */}
        {LANDMARKS.map((lm) => {
          const reached = exp >= lm.exp;
          return (
            <div
              key={lm.label}
              className="absolute right-10 flex -translate-y-1/2 items-center gap-1"
              style={{ bottom: `${lm.exp}%` }}
            >
              <span
                className={`font-mono-num text-[9px] font-semibold whitespace-nowrap ${
                  reached ? "text-amber-300" : "text-[var(--text-soft)]"
                }`}
              >
                {lm.label}
              </span>
              <span
                className={`h-px w-2 ${
                  reached ? "bg-amber-300" : "bg-white/20"
                }`}
              />
            </div>
          );
        })}

        {/* Live Ascending Rocket Marker */}
        <motion.div
          initial={false}
          animate={{ bottom: `${Math.max(2, Math.min(96, exp))}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 18 }}
          className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 drop-shadow-[0_0_12px_rgba(245,183,49,0.75)]"
        >
          <RocketSvg
            size={20}
            accentColor={exp >= 75 ? "#f5b731" : "#38bdf8"}
            flameColor={exp >= 75 ? "#f5b731" : "#fb923c"}
            thrust={exp > 0 ? 0.78 : 0.28}
            stageDetached={exp >= 60}
          />
        </motion.div>
      </div>

      <div className="max-w-[92px] truncate text-center font-mono-num text-[9px] font-semibold uppercase tracking-wider text-amber-300/80">
        {zone.label}
      </div>
    </aside>
    </ViewportPortal>
  );
}
