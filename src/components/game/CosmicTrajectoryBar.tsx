"use client";

import React from "react";
import { TIERS } from "@/lib/engine/constants";
import { getCosmicZone, scoreToDistanceExponent } from "@/lib/engine/rarity";
import type { TierId } from "@/lib/types";

interface CosmicTrajectoryBarProps {
  totalScore: number;
  promptCount: number;
  currentIndex: number;
  steps: Array<{ tier: TierId; points: number }>;
}

export function CosmicTrajectoryBar({
  totalScore,
  promptCount,
  currentIndex,
  steps,
}: CosmicTrajectoryBarProps) {
  const exp = scoreToDistanceExponent(totalScore);
  const zone = getCosmicZone(totalScore);

  return (
    <div className="glass-panel rounded-2xl px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-mono-num font-bold text-amber-300">
            {totalScore} pts
          </span>
          <span className="text-[var(--text-soft)]">·</span>
          <span className="font-mono-num text-cyan-300">
            10<sup>{exp}</sup>
          </span>
          <span className="hidden text-[var(--text-soft)] sm:inline">·</span>
          <span className="hidden text-[var(--text-muted)] sm:inline">
            {zone.label}
          </span>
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
              <span
                key={idx}
                title={
                  done
                    ? `Q${idx + 1}: ${TIERS[done.tier].label} (+${done.points})`
                    : `Q${idx + 1}`
                }
                className={`h-2.5 rounded-full transition-all duration-300 ${
                  isActive ? "w-6 animate-pulse" : done ? "w-3.5" : "w-2.5"
                }`}
                style={{ backgroundColor: bg }}
              />
            );
          })}
        </div>
      </div>

      {/* Continuous progress bar */}
      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-700/35">
        <div
          className="h-full rounded-full bg-gradient-to-r from-blue-400 via-violet-400 to-amber-400 transition-all duration-500 ease-out"
          style={{ width: `${Math.max(2, exp)}%` }}
        />
      </div>
    </div>
  );
}
