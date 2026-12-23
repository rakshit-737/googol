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
  Timer,
  Users,
  Zap,
} from "lucide-react";
import { useWarp } from "@/components/motion/CosmicCanvas";
import { GoogolMark } from "@/components/motion/GoogolMark";
import { RocketSvg } from "@/components/motion/RocketSvg";
import { ScoreOdometer } from "@/components/motion/ScoreOdometer";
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
    tierId: "echo" as const,
    exp: 14,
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
    tierId: "decoy" as const,
    exp: 28,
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
    tierId: "comet" as const,
    exp: 68,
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
    tierId: "googol" as const,
    exp: 100,
    pts: 100,
    color: "#f5b731",
    warp: 9.2,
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

  function fireTier(
    pts: number,
    color: string,
    warp: number,
    tier: "echo" | "decoy" | "drifter" | "comet" | "nebula" | "googol",
  ) {
    triggerWarp(warp, color);
    triggerSmokePlume(0.68, 0.48, pts >= 60 ? 18 : 10);
    boostFlight(
      pts >= 100 ? 28 : pts >= 60 ? 18 : pts === 20 ? 12 : 7,
      color,
      pts === 100 ? "googol" : pts === 20 ? "decoy" : "normal",
    );
    if (pts >= 60) {
      triggerSonicBoom(color);
      triggerBurst(color, pts === 100 ? 48 : 26);
    }
    if (pts === 100) {
      triggerConfetti(38);
      triggerShake(5);
    }
    soundEngine.playTierReveal(tier);
  }

  return (
    <div className="flex flex-col gap-12 py-4 sm:gap-16 sm:py-8">
      {/* Open-Canvas Flagship Launch Environment */}
      <section className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
        <div className="flex flex-col items-start">
          <motion.div
            initial={{ opacity: 0.85, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center gap-2.5 border-b border-[var(--hairline)] pb-2 text-xs text-[var(--text-muted)]"
          >
            <GoogolMark size={20} />
            <span className="font-mono-num font-semibold text-[var(--text)]">
              DAILY #{dayNumber}
            </span>
            <span className="h-1 w-1 rounded-full bg-[var(--accent-emerald)]" />
            <span className="font-mono-num">{dateUtc} UTC</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0.9, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.26, delay: 0.03, ease: [0.22, 1, 0.36, 1] }}
            className="font-display mt-5 text-4xl font-bold leading-[1.02] sm:text-6xl"
          >
            Go deeper than{" "}
            <span className="hero-gradient-text">the crowd.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0.85, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.26, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="mt-5 max-w-lg text-base leading-relaxed text-[var(--text-muted)] sm:text-[17px]"
          >
            Seven open-ended prompts. One shot per prompt to reach the{" "}
            <strong className="font-semibold text-[var(--text)]">
              Googol Horizon (10¹⁰⁰)
            </strong>{" "}
            — verified live on{" "}
            <strong className="font-semibold text-[var(--text)]">
              Wikidata
            </strong>
            , scored with transparent Empirical Bayes math.
          </motion.p>

          {/* Primary Launch Triggers */}
          <motion.div
            initial={{ opacity: 0.85, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.26, delay: 0.09, ease: [0.22, 1, 0.36, 1] }}
            className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row"
          >
            {todayDailyDone && todayDailyRunId ? (
              <Link
                href={`/results/${todayDailyRunId}`}
                className="gold-btn inline-flex h-12 items-center justify-center gap-2 rounded-xl px-7 text-sm font-bold"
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
                className="gold-btn inline-flex h-12 items-center justify-center gap-2 rounded-xl px-7 text-sm font-bold disabled:opacity-60"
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
              className="instrument-btn inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold disabled:opacity-60"
            >
              <InfinityIcon className="h-4 w-4 text-[var(--accent-cyan)]" />
              {loadingMode === "unlimited" ? "Shuffling…" : "Free Unlimited"}
            </button>
          </motion.div>

          {/* Secondary Mode Controls (hairline-separated, zero box soup) */}
          <motion.div
            initial={{ opacity: 0.8 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25, delay: 0.12 }}
            className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs font-medium text-[var(--text-muted)]"
          >
            <Link
              href="/multiplayer"
              onClick={() => soundEngine.playClick()}
              className="inline-flex items-center gap-1.5 text-[var(--accent-gold)] transition hover:opacity-80"
            >
              <Users className="h-3.5 w-3.5" />
              Multiplayer Rooms →
            </Link>
            <button
              type="button"
              onClick={() => startRun("practice")}
              disabled={loadingMode !== null}
              className="inline-flex items-center gap-1.5 transition hover:text-[var(--text)]"
            >
              <Timer className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
              Zen Practice
            </button>
            <button
              type="button"
              onClick={() => startRun("unlimited", true)}
              disabled={loadingMode !== null}
              className="inline-flex items-center gap-1.5 transition hover:text-[var(--accent-rose)]"
            >
              <Zap className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
              Hardcore (20s)
            </button>
            <Link
              href="/packs"
              className="inline-flex items-center gap-1.5 transition hover:text-[var(--text)]"
            >
              <Compass className="h-3.5 w-3.5 text-[var(--accent-cyan)]" />
              {packCount} Free Packs
            </Link>
          </motion.div>

          {error && (
            <p className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-xs text-[var(--accent-rose)]">
              {error}
            </p>
          )}
        </div>

        {/* Right: Signature Interactive Flight Instrument Console */}
        <motion.div
          initial={{ opacity: 0.88, y: 10, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.32, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          className="instrument-surface overflow-hidden rounded-3xl p-6 sm:p-7"
        >
          {/* Instrument Header & Live Thrust Rocket */}
          <div className="flex items-center gap-4 border-b border-[var(--hairline)] pb-4">
            <div className="relative flex h-16 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-input)]/80">
              <span
                aria-hidden="true"
                className="pad-steam absolute bottom-1 left-2 h-3.5 w-3.5 rounded-full bg-slate-200/35 blur-sm"
                style={{ "--sx": "-14px", "--delay": "0s" } as React.CSSProperties}
              />
              <span
                aria-hidden="true"
                className="pad-steam absolute bottom-1 right-2 h-3.5 w-3.5 rounded-full bg-amber-100/35 blur-sm"
                style={{ "--sx": "14px", "--delay": "0.8s" } as React.CSSProperties}
              />
              <motion.div
                key={activeSample.id}
                initial={{ y: 8, scale: 0.92 }}
                animate={{ y: [0, -3, 0], scale: 1 }}
                transition={{
                  y: { duration: 2.2, repeat: Infinity, ease: "easeInOut" },
                  scale: { type: "spring", stiffness: 320, damping: 18 },
                }}
              >
                <RocketSvg
                  size={34}
                  accentColor={activeSample.color}
                  flameColor={activeSample.color}
                  thrust={activeSample.pts >= 100 ? 1 : activeSample.pts >= 60 ? 0.72 : 0.32}
                  stageDetached={activeSample.pts >= 100}
                />
              </motion.div>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="coord-label text-[var(--accent-gold)]">
                  Pad Ready · Test Ignition
                </span>
                <span className="font-mono-num text-xs font-bold text-[var(--accent-cyan)]">
                  10<sup>{activeSample.exp}</sup>
                </span>
              </div>
              <h2 className="font-display mt-1 text-[17px] font-bold leading-snug text-[var(--text)]">
                Name a traditional dish from any world cuisine.
              </h2>
            </div>
          </div>

          {/* Interactive Sample Selector Rows (hairline-separated, zero stacked boxes!) */}
          <div className="mt-1 divide-y divide-[var(--hairline)]">
            {SAMPLE_PICKS.map((pick) => {
              const selected = activeSample.id === pick.id;
              return (
                <button
                  key={pick.id}
                  type="button"
                  onClick={() => {
                    setActiveSample(pick);
                    fireTier(pick.pts, pick.color, pick.warp, pick.tierId);
                  }}
                  className={`group flex w-full items-center justify-between gap-3 py-3 text-left transition ${
                    selected
                      ? "bg-transparent"
                      : "opacity-75 hover:opacity-100"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full transition-transform group-hover:scale-125"
                      style={{
                        backgroundColor: pick.color,
                        boxShadow: selected ? `0 0 12px ${pick.color}` : "none",
                      }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text)]">
                          {pick.label}
                        </span>
                        <span className="hidden text-[11px] text-[var(--text-soft)] sm:inline">
                          {pick.tier}
                        </span>
                      </div>
                      <div className="font-mono-num text-[11px] text-[var(--text-soft)]">
                        {pick.meta}
                      </div>
                    </div>
                  </div>
                  <span
                    className="font-mono-num shrink-0 rounded-full border border-black/10 px-2.5 py-0.5 text-xs font-extrabold text-slate-950 transition-transform group-active:scale-95"
                    style={{
                      backgroundColor: pick.color,
                      opacity: selected ? 1 : 0.72,
                    }}
                  >
                    +{pick.pts}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Tier Readout & Altitude Bar */}
          <div className="mt-4 border-t border-[var(--hairline)] pt-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="coord-label flex items-center gap-1.5 text-[var(--text)]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: activeSample.color }}
                  />
                  {activeSample.tier}
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {activeSample.note}
                </p>
              </div>
              <ScoreOdometer
                value={activeSample.pts}
                prefix="+"
                className="shrink-0 text-3xl font-extrabold text-[var(--text)]"
              />
            </div>

            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-500/20">
              <motion.div
                initial={false}
                animate={{ width: `${activeSample.exp}%` }}
                transition={{ type: "spring", stiffness: 180, damping: 22 }}
                className="h-full rounded-full"
                style={{ backgroundColor: activeSample.color }}
              />
            </div>
          </div>
        </motion.div>
      </section>

      {/* Open-Canvas Telemetry Strip (hairline architectural dividers, zero cards!) */}
      <section className="grid grid-cols-2 gap-x-6 gap-y-5 border-y border-[var(--hairline)] py-6 sm:grid-cols-4 sm:divide-x sm:divide-[var(--hairline)]">
        <div className="sm:pr-4">
          <div className="coord-label flex items-center gap-1.5">
            <Flame className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            Streak
          </div>
          <div className="mt-1.5 font-mono-num text-3xl font-bold text-[var(--text)]">
            {currentStreak}d
          </div>
        </div>
        <div className="sm:px-6">
          <div className="coord-label">Best Run</div>
          <div className="mt-1.5 font-mono-num text-3xl font-bold text-[var(--accent-gold)]">
            <ScoreOdometer value={bestRunScore} />
            <span className="ml-1 text-xs font-normal text-[var(--text-soft)]">
              /700
            </span>
          </div>
        </div>
        <div className="sm:px-6">
          <div className="coord-label">Discoveries</div>
          <div className="mt-1.5 font-mono-num text-3xl font-bold text-[var(--accent-cyan)]">
            <ScoreOdometer value={totalDiscoveries} />
          </div>
        </div>
        <div className="sm:pl-6">
          <div className="coord-label">Verified Atlas</div>
          <div className="mt-1.5 font-mono-num text-3xl font-bold text-[var(--text)]">
            <ScoreOdometer value={answerCount} />
            <span className="ml-1.5 text-xs font-normal text-[var(--text-soft)]">
              / {promptCount}
            </span>
          </div>
        </div>
      </section>

      {/* Three Architectural Pillars (open typography, zero card clutter) */}
      <section className="grid gap-8 sm:grid-cols-3 sm:gap-10">
        <div className="flex flex-col gap-2">
          <ShieldCheck className="h-5 w-5 text-[var(--accent-emerald)]" />
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            No &ldquo;Expertise Curse&rdquo;
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            Obscure valid answers check live on Wikidata while your clock pauses
            — or challenge with a source URL for retroactive points.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Scale className="h-5 w-5 text-[var(--accent-gold)]" />
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            Open Rarity Math
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            Zero AI vibes or single handpicked winners. Empirical Bayes blends
            pageviews, global sitelinks, and real crowd picks transparently.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Globe2 className="h-5 w-5 text-[var(--accent-cyan)]" />
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            Global, Free &amp; Live
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            Multi-language sitelinks curb US bias, Unlimited and {packCount} packs
            (including our India Mega-Pack) are free forever, and Supernova Rooms
            let friends collide live.
          </p>
        </div>
      </section>

      {/* Continuous Orbital Spectrum Scale Instrument */}
      <section className="border-t border-[var(--hairline)] pt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="coord-label">Interactive Spectrum</div>
            <h2 className="font-display mt-1 text-2xl font-bold text-[var(--text)]">
              From Low Orbit to 10¹⁰⁰
            </h2>
          </div>
          <Link
            href="/how-it-works"
            className="text-xs font-semibold text-[var(--accent-cyan)] hover:underline"
          >
            Inspect exact formula →
          </Link>
        </div>

        {/* Continuous glowing gradient spectrum line */}
        <div
          aria-hidden="true"
          className="mt-6 h-1.5 w-full rounded-full"
          style={{
            backgroundImage:
              "linear-gradient(90deg, #60a5fa 0%, #f43f5e 18%, #34d399 36%, #a78bfa 56%, #fb923c 78%, #f5b731 100%)",
          }}
        />

        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-6">
          {TIER_STRIP.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => fireTier(t.pts, t.color, t.warp, t.tier)}
              className="group flex flex-col items-start gap-0.5 border-l-2 pl-3 text-left transition hover:translate-x-0.5 active:scale-[0.98]"
              style={{ borderColor: t.color }}
            >
              <span
                className="font-mono-num text-sm font-bold text-[var(--text)]"
              >
                {t.pts} pts
              </span>
              <span className="text-xs font-semibold text-[var(--text)]">
                {t.label}
              </span>
              <span className="text-[11px] text-[var(--text-soft)]">
                {t.desc}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
