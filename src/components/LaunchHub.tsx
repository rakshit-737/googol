"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Compass,
  Flame,
  Infinity as InfinityIcon,
  Rocket,
  ShieldCheck,
  Sparkles,
  Timer,
  Globe2,
  Scale,
  ArrowRight,
  Zap,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useWarp } from "@/components/motion/CosmicCanvas";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { soundEngine } from "@/lib/audio";

interface LaunchHubProps {
  dayNumber: number;
  dateUtc: string;
  promptCount: number;
  answerCount: number;
  packCount: number;
  currentStreak: number;
  bestRunScore: number;
  totalDiscoveries: number;
  todayDailyDone: boolean;
  todayDailyRunId: string | null;
}

export function LaunchHub({
  dayNumber,
  dateUtc,
  promptCount,
  answerCount,
  packCount,
  currentStreak,
  bestRunScore,
  totalDiscoveries,
  todayDailyDone,
  todayDailyRunId,
}: LaunchHubProps) {
  const router = useRouter();
  const { triggerWarp, triggerBurst } = useWarp();
  const [loadingMode, setLoadingMode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function startRun(
    mode: "daily" | "unlimited" | "practice",
    hardcore = false,
  ) {
    setError(null);
    const key = hardcore ? `${mode}-hc` : mode;
    setLoadingMode(key);
    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, hardcore }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not launch run.");
        setLoadingMode(null);
        return;
      }
      if (data.run?.completedAt) {
        router.push(`/results/${data.run.id}`);
      } else {
        router.push(`/play/${data.run.id}`);
      }
    } catch {
      setError("Network error while launching. Please try again.");
      setLoadingMode(null);
    }
  }

  return (
    <div className="flex flex-col gap-10 py-4 sm:py-8">
      {/* Hero */}
      <section className="mx-auto flex max-w-3xl flex-col items-center text-center">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3.5 py-1 text-xs font-medium text-cyan-300">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Daily #{dayNumber}</span>
          <span className="text-cyan-400/50">·</span>
          <span className="font-mono-num">{dateUtc} UTC</span>
        </div>

        <h1 className="font-display text-4xl font-bold tracking-tight sm:text-6xl">
          Go deeper than the crowd.{" "}
          <span className="bg-gradient-to-r from-amber-300 via-amber-400 to-cyan-300 bg-clip-text text-transparent">
            Actually get credited for it.
          </span>
        </h1>

        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-muted)] sm:text-lg">
          7 open-ended prompts. One shot to name the rarest valid answer. Built
          with <strong className="text-[var(--text)]">real Wikidata verification</strong>,{" "}
          <strong className="text-[var(--text)]">transparent hybrid rarity</strong>,{" "}
          <strong className="text-[var(--text)]">forgiving typo recovery</strong>, and{" "}
          <strong className="text-[var(--text)]">zero ads or paywalls</strong>.
        </p>

        {/* Primary Launch Controls */}
        <div className="mt-8 flex w-full max-w-xl flex-col gap-3 sm:flex-row sm:justify-center">
          {todayDailyDone && todayDailyRunId ? (
            <Link
              href={`/results/${todayDailyRunId}`}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400"
            >
              <CheckCircle2 className="h-4 w-4" />
              View Daily #{dayNumber} Log
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => startRun("daily")}
              disabled={loadingMode !== null}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-amber-500 px-7 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/25 transition hover:bg-amber-400 disabled:opacity-60"
            >
              <Rocket className="h-4 w-4" />
              {loadingMode === "daily"
                ? "Launching..."
                : `Launch Daily #${dayNumber}`}
            </button>
          )}

          <button
            type="button"
            onClick={() => startRun("unlimited")}
            disabled={loadingMode !== null}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-6 text-sm font-semibold text-[var(--text)] transition hover:border-cyan-400/50 hover:text-cyan-300 disabled:opacity-60"
          >
            <InfinityIcon className="h-4 w-4 text-cyan-400" />
            {loadingMode === "unlimited"
              ? "Shuffling..."
              : "Free Unlimited"}
          </button>

          <Link
            href="/multiplayer"
            onClick={() => soundEngine.playClick()}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-violet-400/40 bg-violet-500/15 px-6 text-sm font-semibold text-violet-200 transition hover:bg-violet-500/25"
          >
            <Users className="h-4 w-4 text-violet-300" />
            Supernova Rooms
          </Link>
        </div>

        {/* Secondary Modes */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => startRun("practice")}
            disabled={loadingMode !== null}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 py-1.5 text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
          >
            <Timer className="h-3.5 w-3.5 text-emerald-400" />
            {loadingMode === "practice" ? "Starting..." : "Zen Practice (Untimed)"}
          </button>
          <button
            type="button"
            onClick={() => startRun("unlimited", true)}
            disabled={loadingMode !== null}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 py-1.5 text-[var(--text-muted)] transition hover:border-rose-400/40 hover:text-rose-300"
          >
            <Zap className="h-3.5 w-3.5 text-rose-400" />
            {loadingMode === "unlimited-hc" ? "Starting..." : "Hardcore (20s)"}
          </button>
          <Link
            href="/packs"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 py-1.5 text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
          >
            <Compass className="h-3.5 w-3.5 text-violet-400" />
            Browse {packCount} Free Packs
          </Link>
        </div>

        {error && (
          <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}

        {/* Quick Stats Strip */}
        <div className="mt-8 grid w-full max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="glass-panel rounded-2xl p-3.5 text-left">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--text-soft)]">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              Streak
            </div>
            <div className="mt-1 font-mono-num text-xl font-bold">
              {currentStreak}d
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-3.5 text-left">
            <div className="text-[11px] uppercase tracking-wider text-[var(--text-soft)]">
              Best Run
            </div>
            <div className="mt-1 font-mono-num text-xl font-bold text-cyan-300">
              {bestRunScore}
              <span className="text-xs font-normal text-[var(--text-soft)]">
                /700
              </span>
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-3.5 text-left">
            <div className="text-[11px] uppercase tracking-wider text-[var(--text-soft)]">
              Discoveries
            </div>
            <div className="mt-1 font-mono-num text-xl font-bold text-amber-300">
              {totalDiscoveries}
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-3.5 text-left">
            <div className="text-[11px] uppercase tracking-wider text-[var(--text-soft)]">
              Verified Atlas
            </div>
            <div className="mt-1 font-mono-num text-xl font-bold">
              {answerCount.toLocaleString()}
              <span className="ml-1 text-[10px] font-normal text-[var(--text-soft)]">
                / {promptCount}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Why Googol beats Krillion */}
      <section className="grid gap-4 sm:grid-cols-3">
        <SpotlightCard className="rounded-2xl p-5">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <h2 className="font-display mt-3 text-base font-semibold">
            No &ldquo;Expertise Curse&rdquo;
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            Obscure answers check live against Wikidata when missing from the
            seed list — and your clock pauses while verifying. Still missed?
            Challenge it with a source URL for retroactive points.
          </p>
        </SpotlightCard>

        <SpotlightCard className="rounded-2xl p-5">
          <Scale className="h-5 w-5 text-amber-400" />
          <h2 className="font-display mt-3 text-base font-semibold">
            Transparent Rarity Math
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            No arbitrary AI vibes or single handpicked winner. Scores blend
            Wikipedia pageviews, global Wikidata sitelinks, and live crowd
            picks with full post-game Atlas breakdowns.
          </p>
        </SpotlightCard>

        <SpotlightCard className="rounded-2xl p-5">
          <Globe2 className="h-5 w-5 text-cyan-400" />
          <h2 className="font-display mt-3 text-base font-semibold">
            Global-First &amp; Ad-Free
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            Multi-language sitelinks curb US bias. Explicit category contracts
            remove ambiguity. Unlimited mode, packs, and the sortable Atlas are
            100% free with zero ad clutter.
          </p>
        </SpotlightCard>
      </section>

      {/* Cosmic Tier Legend */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold">
              Cosmic Scale Tiers
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Rarer valid answers propel your probe farther toward the Googol
              Horizon (10¹⁰⁰).
            </p>
          </div>
          <Link
            href="/how-it-works"
            className="text-xs font-medium text-cyan-400 hover:underline"
          >
            Inspect exact scoring formula →
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-6">
          {[
            { label: "Echo", tier: "echo" as const, warp: 1.4, color: "#60a5fa", pts: 10, desc: "Obvious pick", cls: "border-blue-500/30 bg-blue-500/10 text-blue-300" },
            { label: "Decoy", tier: "decoy" as const, warp: 2.0, color: "#f43f5e", pts: 20, desc: "Clever trap", cls: "border-rose-500/30 bg-rose-500/10 text-rose-300" },
            { label: "Drifter", tier: "drifter" as const, warp: 2.6, color: "#34d399", pts: 35, desc: "Uncommon", cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" },
            { label: "Comet", tier: "comet" as const, warp: 4.0, color: "#a78bfa", pts: 60, desc: "Rare cut", cls: "border-violet-500/30 bg-violet-500/10 text-violet-300" },
            { label: "Nebula", tier: "nebula" as const, warp: 6.0, color: "#fb923c", pts: 85, desc: "Deep cut", cls: "border-orange-500/30 bg-orange-500/10 text-orange-300" },
            { label: "Googol", tier: "googol" as const, warp: 9.5, color: "#f59e0b", pts: 100, desc: "Ultra-rare / 1st", cls: "border-amber-400/50 bg-amber-500/15 text-amber-300" },
          ].map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => {
                triggerWarp(t.warp, t.color);
                if (t.pts >= 60) triggerBurst(t.color, t.pts === 100 ? 52 : 28);
                soundEngine.playTierReveal(t.tier);
              }}
              className={`cursor-pointer rounded-xl border px-3 py-2.5 text-left transition hover:-translate-y-0.5 hover:brightness-110 active:scale-95 ${t.cls}`}
            >
              <div className="font-mono-num text-sm font-bold">
                {t.pts} pts
              </div>
              <div className="text-xs font-semibold">{t.label}</div>
              <div className="text-[11px] opacity-75">{t.desc}</div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
