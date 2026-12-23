"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Crown,
  Flame,
  Lock,
  Orbit,
  Satellite,
  Sparkles,
  Telescope,
  Trophy,
} from "lucide-react";
import type { ProbeDef } from "@/lib/types";

interface StatsResponse {
  stats: {
    currentStreak: number;
    maxStreak: number;
    totalRuns: number;
    bestRunScore: number;
    totalScoreAllTime: number;
    totalDiscoveries: number;
    unlockedProbes: string[];
  };
  probes: ProbeDef[];
  recentRuns: Array<{
    id: string;
    mode: string;
    dateUtc: string | null;
    dayNumber: number | null;
    totalScore: number;
    unassisted: boolean;
    exponent: number;
    cosmicZone: string;
  }>;
}

const PROBE_ICONS = {
  satellite: Satellite,
  sparkles: Sparkles,
  orbit: Orbit,
  telescope: Telescope,
  flame: Flame,
  crown: Crown,
};

export default function StatsPage() {
  const [data, setData] = useState<StatsResponse | null>(null);

  useEffect(() => {
    fetch("/api/stats", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setData(d as StatsResponse))
      .catch(() => {});
  }, []);

  if (!data) {
    return (
      <div className="flex flex-1 items-center justify-center py-20 text-sm text-[var(--text-muted)]">
        Loading telemetry…
      </div>
    );
  }

  const unlockedSet = new Set(data.stats.unlockedProbes);

  return (
    <div className="flex flex-col gap-6 py-4">
      <div>
        <div className="coord-label text-[var(--accent-gold)]">
          Anonymous Session Progress
        </div>
        <h1 className="font-display mt-1 text-3xl font-bold sm:text-4xl">
          Flight Telemetry &amp; Probes
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          No account required. Streaks, discoveries, and unlocked probes stay
          bound to your signed browser session.
        </p>
      </div>

      {/* Open-Canvas Telemetry Strip */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-5 border-y border-[var(--hairline)] py-6 sm:grid-cols-4 sm:divide-x sm:divide-[var(--hairline)]">
        <div className="sm:pr-4">
          <div className="coord-label flex items-center gap-1.5">
            <Flame className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            Current Streak
          </div>
          <div className="mt-1 font-mono-num text-3xl font-bold text-[var(--text)]">
            {data.stats.currentStreak}d
          </div>
          <div className="text-[11px] text-[var(--text-soft)]">
            Best: {data.stats.maxStreak}d
          </div>
        </div>
        <div className="sm:px-6">
          <div className="coord-label flex items-center gap-1.5">
            <Trophy className="h-3.5 w-3.5 text-[var(--accent-cyan)]" />
            Best Run
          </div>
          <div className="mt-1 font-mono-num text-3xl font-bold text-[var(--accent-cyan)]">
            {data.stats.bestRunScore}
          </div>
          <div className="text-[11px] text-[var(--text-soft)]">out of 700</div>
        </div>
        <div className="sm:px-6">
          <div className="coord-label">Runs Completed</div>
          <div className="mt-1 font-mono-num text-3xl font-bold text-[var(--text)]">
            {data.stats.totalRuns}
          </div>
          <div className="text-[11px] text-[var(--text-soft)]">
            {data.stats.totalScoreAllTime.toLocaleString()} total pts
          </div>
        </div>
        <div className="sm:pl-6">
          <div className="coord-label flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            First Discoveries
          </div>
          <div className="mt-1 font-mono-num text-3xl font-bold text-[var(--accent-gold)]">
            {data.stats.totalDiscoveries}
          </div>
          <div className="text-[11px] text-[var(--text-soft)]">
            Added to the Atlas
          </div>
        </div>
      </div>

      {/* Unlocked Cosmic Probes */}
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold">Cosmic Probe Hangar</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.probes.map((probe) => {
            const unlocked = unlockedSet.has(probe.id);
            const Icon = PROBE_ICONS[probe.icon];
            return (
              <div
                key={probe.id}
                className={`glass-panel rounded-2xl p-4 transition ${
                  unlocked ? "opacity-100" : "opacity-55"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-xl border"
                    style={{
                      borderColor: unlocked ? `${probe.accent}66` : "var(--border)",
                      backgroundColor: unlocked ? `${probe.accent}22` : "transparent",
                      color: unlocked ? probe.accent : "var(--text-soft)",
                    }}
                  >
                    {unlocked ? (
                      <Icon className="h-5 w-5" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                  </span>
                  <span className="text-[11px] font-semibold">
                    {unlocked ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Unlocked
                      </span>
                    ) : (
                      <span className="text-[var(--text-soft)]">Locked</span>
                    )}
                  </span>
                </div>
                <h3 className="font-display mt-3 text-base font-bold">
                  {probe.name}
                </h3>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {probe.tagline}
                </p>
                <p className="mt-2 text-[11px] text-[var(--text-soft)]">
                  {probe.requirement}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Run History */}
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold">Recent Flights</h2>
        {data.recentRuns.length === 0 ? (
          <div className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-muted)]">
            No completed runs yet.{" "}
            <Link href="/" className="text-amber-400 hover:underline">
              Launch your first Daily →
            </Link>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[var(--border)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] bg-[var(--bg-input)] text-[10px] uppercase tracking-wider text-[var(--text-soft)]">
                <tr>
                  <th className="px-4 py-2.5">Flight</th>
                  <th className="px-3 py-2.5">Zone</th>
                  <th className="px-3 py-2.5 text-right">Score</th>
                  <th className="px-4 py-2.5 text-right">Log</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.recentRuns.map((r) => (
                  <tr key={r.id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3 font-medium">
                      {r.mode === "daily" && r.dayNumber
                        ? `Daily #${r.dayNumber}`
                        : r.mode.toUpperCase()}
                      {r.unassisted && (
                        <span className="ml-2 text-[10px] text-emerald-400">
                          ✓ Unassisted
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-[var(--text-muted)]">
                      {r.cosmicZone} (10^{r.exponent})
                    </td>
                    <td className="px-3 py-3 text-right font-mono-num font-bold text-[var(--accent-gold)]">
                      {r.totalScore}/700
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/results/${r.id}`}
                        className="text-[var(--accent-cyan)] hover:underline"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
