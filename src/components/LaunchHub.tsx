"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Flame,
  Globe2,
  Infinity as InfinityIcon,
  Rocket,
  Scale,
  ShieldCheck,
  Sparkles,
  Timer,
  Users,
  Zap,
} from "lucide-react";
import { useWarp } from "@/components/motion/CosmicCanvas";
import { RocketSvg } from "@/components/motion/RocketSvg";
import { ScoreOdometer } from "@/components/motion/ScoreOdometer";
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

const SAMPLE_PICKS = [
  {
    id: "pizza",
    label: "Pizza",
    meta: "168 sitelinks · Q177",
    tier: "Echo",
    pts: 10,
    color: "#60a5fa",
    warp: 1.4,
    note: "First dish everyone names — stays in Low Orbit.",
  },
  {
    id: "shakshuka",
    label: "Shakshuka",
    meta: "Crowd spike · Q1413283",
    tier: "Decoy",
    pts: 20,
    color: "#f43f5e",
    warp: 2.0,
    note: "Clever-feeling pick that everyone rushes to.",
  },
  {
    id: "khachapuri",
    label: "Khachapuri",
    meta: "Rare cut · Q1145689",
    tier: "Comet",
    pts: 60,
    color: "#a78bfa",
    warp: 4.0,
    note: "Georgian cheese bread well outside mainstream recall.",
  },
  {
    id: "egusi",
    label: "Egusi",
    meta: "11 sitelinks · Q5348573",
    tier: "One in a Googol",
    pts: 100,
    color: "#f5b731",
    warp: 9.0,
    note: "West African melon-seed soup — verified deep cut!",
  },
];

const TIER_STRIP = [
  { label: "Echo", tier: "echo" as const, warp: 1.4, color: "#60a5fa", pts: 10, desc: "Surface pick" },
  { label: "Decoy", tier: "decoy" as const, warp: 2.0, color: "#f43f5e", pts: 20, desc: "Crowd trap" },
  { label: "Drifter", tier: "drifter" as const, warp: 2.6, color: "#34d399", pts: 35, desc: "Uncommon" },
  { label: "Comet", tier: "comet" as const, warp: 4.0, color: "#a78bfa", pts: 60, desc: "Rare cut" },
  { label: "Nebula", tier: "nebula" as const, warp: 6.0, color: "#fb923c", pts: 85, desc: "Deep cut" },
  { label: "Googol", tier: "googol" as const, warp: 9.5, color: "#f5b731", pts: 100, desc: "Ultra-rare" },
];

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
  const {
    triggerWarp,
    triggerBurst,
    triggerSonicBoom,
    triggerSmokePlume,
    triggerConfetti,
    triggerShake,
    boostFlight,
  } = useWarp();
  const [loadingMode, setLoadingMode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeSample, setActiveSample] = useState(SAMPLE_PICKS[3]);

  async function startRun(
    mode: "daily" | "unlimited" | "practice",
    hardcore = false,
  ) {
    setError(null);
    const key = hardcore ? `${mode}-hc` : mode;
    setLoadingMode(key);
    soundEngine.playSubmit();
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
      triggerWarp(6, "#f5b731");
      triggerSmokePlume(0.5, 0.85, 24);
      boostFlight(28, "#f5b731", "googol");
      triggerShake(4);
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
      {/* Split Flagship Hero */}
      <section className="grid items-center gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="flex flex-col items-start">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-card)] px-3.5 py-1 text-xs font-medium text-[var(--text-muted)]">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            <span className="font-semibold text-[var(--text)]">
              Daily #{dayNumber}
            </span>
            <span className="opacity-40">·</span>
            <span className="font-mono-num">{dateUtc} UTC</span>
          </div>

          <h1 className="font-display mt-5 text-4xl font-bold leading-[1.04] sm:text-6xl">
            Go deeper than{" "}
            <span className="hero-gradient-text">
              the crowd.
            </span>
          </h1>

          <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--text-muted)] sm:text-lg">
            Seven open-ended prompts. One shot per prompt to pull the rarest
            valid answer — verified live on{" "}
            <strong className="text-[var(--text)]">Wikidata</strong>, scored
            with open{" "}
            <strong className="text-[var(--text)]">Empirical Bayes math</strong>
            , with zero ads or paywalls.
          </p>

          {/* Primary Actions */}
          <div className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            {todayDailyDone && todayDailyRunId ? (
              <Link
                href={`/results/${todayDailyRunId}`}
                className="gold-btn inline-flex h-12 items-center justify-center gap-2 rounded-xl px-7 text-sm font-bold transition hover:-translate-y-0.5"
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
                className="gold-btn inline-flex h-12 items-center justify-center gap-2 rounded-xl px-7 text-sm font-bold transition hover:-translate-y-0.5 disabled:opacity-60"
              >
                <Rocket className="h-4 w-4" />
                {loadingMode === "daily"
                  ? "Launching…"
                  : `Launch Daily #${dayNumber}`}
              </button>
            )}

            <button
              type="button"
              onClick={() => startRun("unlimited")}
              disabled={loadingMode !== null}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-white/[0.04] px-6 text-sm font-semibold text-[var(--text)] transition hover:border-sky-400/50 hover:bg-white/[0.07] disabled:opacity-60"
            >
              <InfinityIcon className="h-4 w-4 text-sky-400" />
              {loadingMode === "unlimited" ? "Shuffling…" : "Free Unlimited"}
            </button>
          </div>

          {/* Secondary Modes */}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[var(--text-muted)]">
            <Link
              href="/multiplayer"
              onClick={() => soundEngine.playClick()}
              className="inline-flex items-center gap-1.5 text-[var(--accent-gold)] transition hover:opacity-80"
            >
              <Users className="h-3.5 w-3.5" />
              Play Multiplayer Rooms →
            </Link>
            <button
              type="button"
              onClick={() => startRun("practice")}
              disabled={loadingMode !== null}
              className="inline-flex items-center gap-1.5 transition hover:text-[var(--text)]"
            >
              <Timer className="h-3.5 w-3.5 text-emerald-400" />
              Zen Practice
            </button>
            <button
              type="button"
              onClick={() => startRun("unlimited", true)}
              disabled={loadingMode !== null}
              className="inline-flex items-center gap-1.5 transition hover:text-rose-300"
            >
              <Zap className="h-3.5 w-3.5 text-rose-400" />
              Hardcore (20s)
            </button>
            <Link
              href="/packs"
              className="inline-flex items-center gap-1.5 transition hover:text-[var(--text)]"
            >
              <Compass className="h-3.5 w-3.5 text-sky-400" />
              {packCount} Free Packs
            </Link>
          </div>

          {error && (
            <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}
        </div>

        {/* Right: Interactive Sample Prompt Card + Mini Orbit Graphic */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="glass-panel relative overflow-hidden rounded-3xl p-6"
        >
          {/* Decorative animated orbital rings in corner */}
          <svg
            aria-hidden="true"
            viewBox="0 0 180 180"
            className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 opacity-30"
          >
            <g className="orbit-cw">
              <circle
                cx="90"
                cy="90"
                r="72"
                fill="none"
                stroke="#38bdf8"
                strokeDasharray="4 8"
                strokeWidth="1"
              />
              <circle cx="162" cy="90" r="3" fill="#38bdf8" />
            </g>
            <g className="orbit-ccw">
              <circle
                cx="90"
                cy="90"
                r="50"
                fill="none"
                stroke="#f5b731"
                strokeWidth="1"
                strokeOpacity="0.65"
              />
              <circle cx="40" cy="90" r="3" fill="#f5b731" />
            </g>
          </svg>

          {/* Idle steaming launchpad gantry accent */}
          <div className="mb-3 flex items-end gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3">
            <div className="relative flex flex-col items-center">
              <span
                aria-hidden="true"
                className="pad-steam absolute bottom-0 left-1 h-4 w-4 rounded-full bg-slate-200/40 blur-sm"
                style={{ "--sx": "-18px", "--delay": "0s" } as React.CSSProperties}
              />
              <span
                aria-hidden="true"
                className="pad-steam absolute bottom-0 right-1 h-4 w-4 rounded-full bg-amber-100/40 blur-sm"
                style={{ "--sx": "18px", "--delay": "0.9s" } as React.CSSProperties}
              />
              <motion.div
                animate={{ y: [0, -2, 0] }}
                transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
              >
                <RocketSvg
                  size={34}
                  accentColor={activeSample.color}
                  flameColor={activeSample.color}
                  thrust={activeSample.pts >= 60 ? 0.55 : 0.25}
                />
              </motion.div>
            </div>
            <div className="min-w-0 flex-1 text-left">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[var(--accent-gold)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-gold)] animate-pulse" />
                Pad Ready · T-0
              </div>
              <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                Pick a sample below to fire its engine burst &amp; rarity chime.
              </div>
            </div>
          </div>

          <div className="relative z-10">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest text-[var(--text-soft)]">
              <span>Try How Scoring Works</span>
              <span className="font-mono-num text-[var(--accent-gold)]">Global Table</span>
            </div>
            <h2 className="font-display mt-2 text-lg font-bold">
              Name a traditional dish from any world cuisine.
            </h2>

            <div className="mt-4 flex flex-col gap-2">
              {SAMPLE_PICKS.map((pick) => {
                const selected = activeSample.id === pick.id;
                return (
                  <button
                    key={pick.id}
                    type="button"
                    onClick={() => {
                      setActiveSample(pick);
                      triggerWarp(pick.warp, pick.color);
                      triggerSmokePlume(0.65, 0.45, 14);
                      boostFlight(
                        pick.pts >= 100 ? 28 : pick.pts >= 60 ? 18 : pick.pts === 20 ? 12 : 7,
                        pick.color,
                        pick.pts === 100 ? "googol" : pick.pts === 20 ? "decoy" : "normal",
                      );
                      if (pick.pts >= 60) {
                        triggerSonicBoom(pick.color);
                        triggerBurst(pick.color, pick.pts === 100 ? 48 : 26);
                      }
                      if (pick.pts === 100) {
                        triggerConfetti(36);
                        triggerShake(5);
                      }
                      soundEngine.playTierReveal(
                        pick.id === "pizza"
                          ? "echo"
                          : pick.id === "shakshuka"
                            ? "decoy"
                            : pick.id === "khachapuri"
                              ? "comet"
                              : "googol",
                      );
                    }}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                      selected
                        ? "bg-white/[0.06]"
                        : "border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.05]"
                    }`}
                    style={selected ? { borderColor: `${pick.color}99` } : undefined}
                  >
                    <div>
                      <div className="text-sm font-semibold text-[var(--text)]">
                        {pick.label}
                      </div>
                      <div className="font-mono-num text-[10px] text-[var(--text-soft)]">
                        {pick.meta}
                      </div>
                    </div>
                    <span
                      className="font-mono-num rounded-full border border-black/10 px-2.5 py-0.5 text-xs font-extrabold text-slate-950"
                      style={{
                        backgroundColor: pick.color,
                      }}
                    >
                      +{pick.pts}
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              className="mt-4 flex items-center justify-between gap-3 rounded-2xl border p-3.5"
              style={{
                borderColor: `${activeSample.color}66`,
                backgroundColor: `${activeSample.color}12`,
              }}
            >
              <div>
                <div
                  className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text)]"
                >
                  <span
                    className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle"
                    style={{ backgroundColor: activeSample.color }}
                  />
                  {activeSample.tier}
                </div>
                <div className="mt-0.5 text-xs text-[var(--text)]/90">
                  {activeSample.note}
                </div>
              </div>
              <ScoreOdometer
                value={activeSample.pts}
                prefix="+"
                className="shrink-0 text-2xl font-extrabold"
              />
            </div>
          </div>
        </motion.div>
      </section>

      {/* Telemetry Stats Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-soft)]">
            <Flame className="h-3.5 w-3.5 text-amber-400" />
            Streak
          </div>
          <div className="mt-1 font-mono-num text-2xl font-bold">
            {currentStreak}d
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-soft)]">
            Best Run
          </div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-[var(--accent-gold)]">
            {bestRunScore}
            <span className="text-xs font-normal text-[var(--text-soft)]">
              /700
            </span>
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-soft)]">
            Discoveries
          </div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-[var(--accent-cyan)]">
            {totalDiscoveries}
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-soft)]">
            Verified Atlas
          </div>
          <div className="mt-1 font-mono-num text-2xl font-bold">
            {answerCount.toLocaleString()}
            <span className="ml-1 text-[11px] font-normal text-[var(--text-soft)]">
              / {promptCount}
            </span>
          </div>
        </div>
      </section>

      {/* Core Principles */}
      <section className="grid gap-4 sm:grid-cols-3">
        <SpotlightCard className="rounded-2xl p-5">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <h2 className="font-display mt-3 text-base font-semibold">
            No &ldquo;Expertise Curse&rdquo;
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            Obscure valid answers check live against Wikidata while your clock
            pauses — or submit a source link for retroactive points.
          </p>
        </SpotlightCard>

        <SpotlightCard className="rounded-2xl p-5">
          <Scale className="h-5 w-5 text-amber-400" />
          <h2 className="font-display mt-3 text-base font-semibold">
            Open Rarity Math
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            Zero AI vibes or single handpicked winners. Empirical Bayes blends
            pageviews, global sitelinks, and real crowd picks transparently.
          </p>
        </SpotlightCard>

        <SpotlightCard className="rounded-2xl p-5">
          <Globe2 className="h-5 w-5 text-sky-400" />
          <h2 className="font-display mt-3 text-base font-semibold">
            Global, Free &amp; Live
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            Multi-language sitelinks curb US bias, Unlimited and {packCount} packs are
            free forever, and Supernova Rooms let friends collide live.
          </p>
        </SpotlightCard>
      </section>

      {/* Interactive Tier Warp Preview */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold">
              <Sparkles className="h-4 w-4 text-amber-400" />
              Cosmic Scale Tiers
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Click any tier to preview its warp speed &amp; audio chime.
            </p>
          </div>
          <Link
            href="/how-it-works"
            className="text-xs font-medium text-sky-400 hover:underline"
          >
            Inspect exact formula →
          </Link>
        </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
          {TIER_STRIP.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => {
                triggerWarp(t.warp, t.color);
                boostFlight(
                  t.pts >= 100 ? 30 : t.pts >= 60 ? 18 : t.pts === 20 ? 12 : 7,
                  t.color,
                  t.pts === 100 ? "googol" : t.pts === 20 ? "decoy" : "normal",
                );
                if (t.pts >= 60) {
                  triggerSonicBoom(t.color);
                  triggerBurst(t.color, t.pts === 100 ? 52 : 28);
                }
                if (t.pts === 100) {
                  triggerConfetti(42);
                  triggerShake(5);
                }
                soundEngine.playTierReveal(t.tier);
              }}
              className="group rounded-xl border border-[var(--border)] bg-[var(--bg-input)]/45 px-3 py-3 text-left transition hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:bg-[var(--bg-input)]/80 active:scale-95"
            >
              <div
                className="font-mono-num text-sm font-bold"
                style={{ color: t.color }}
              >
                {t.pts} pts
              </div>
              <div className="text-xs font-semibold text-[var(--text)]">
                {t.label}
              </div>
              <div className="text-[11px] text-[var(--text-soft)]">
                {t.desc}
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
