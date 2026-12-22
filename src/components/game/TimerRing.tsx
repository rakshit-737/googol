"use client";

import React from "react";
import { Loader2, Infinity as InfinityIcon } from "lucide-react";

interface TimerRingProps {
  remainingSec: number;
  totalSec: number;
  paused: boolean;
  verifying: boolean;
}

export function TimerRing({
  remainingSec,
  totalSec,
  paused,
  verifying,
}: TimerRingProps) {
  if (totalSec <= 0) {
    return (
      <div className="flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">
        <InfinityIcon className="h-3.5 w-3.5" />
        <span>Zen</span>
      </div>
    );
  }

  const ratio = Math.max(0, Math.min(1, remainingSec / totalSec));
  const size = 48;
  const stroke = 3.5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - ratio);

  const urgent = !verifying && remainingSec <= 8;
  const color = verifying
    ? "#22d3ee"
    : urgent
      ? "#f43f5e"
      : remainingSec <= 15
        ? "#f59e0b"
        : "#22d3ee";

  return (
    <div className="flex items-center gap-2">
      <div className="relative flex h-12 w-12 items-center justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="rgba(148,163,184,0.18)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset,stroke] duration-150 ease-linear"
          />
        </svg>
        <span
          className={`absolute font-mono-num text-sm font-bold ${
            verifying
              ? "text-cyan-300"
              : urgent
                ? "text-rose-400"
                : "text-[var(--text)]"
          }`}
        >
          {verifying ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            Math.ceil(remainingSec)
          )}
        </span>
      </div>
      {verifying && (
        <span className="hidden text-xs font-medium text-cyan-300 sm:inline">
          Clock paused · Verifying
        </span>
      )}
      {!verifying && paused && remainingSec > 0 && (
        <span className="hidden text-xs font-medium text-[var(--text-soft)] sm:inline">
          Locked
        </span>
      )}
    </div>
  );
}
