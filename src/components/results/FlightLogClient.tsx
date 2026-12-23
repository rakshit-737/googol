"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCircle2,
  Copy,
  Flag,
  Infinity as InfinityIcon,
  Layers,
  Play,
  Share2,
  Sparkles,
  Trophy,
} from "lucide-react";
import { AtlasExplorer } from "@/components/atlas/AtlasExplorer";
import { DisputeModal } from "@/components/disputes/DisputeModal";
import { AltitudeRail } from "@/components/motion/AltitudeRail";
import { useWarp } from "@/components/motion/CosmicCanvas";
import { FlightReplayModal } from "@/components/results/FlightReplayModal";
import { TIERS } from "@/lib/engine/constants";
import { formatPct } from "@/lib/engine/rarity";
import type { TierId } from "@/lib/types";

interface SummaryHighlight {
  id: string;
  label: string;
  effectiveFreq: number;
  tier: TierId;
  points: number;
}

interface SummaryResponse {
  run: {
    id: string;
    mode: string;
    dayNumber: number | null;
    totalScore: number;
    unassisted: boolean;
    distanceExponent: number;
    cosmicZone: string;
    exponentLabel: string;
    percentile: number | null;
    peerRunCount: number;
  };
  streak: number;
  shareText: string;
  breakdown: Array<{
    promptIndex: number;
    promptId: string;
    promptText: string;
    categoryDomain: string;
    totalPlays: number;
    answerCount: number;
    submission: {
      id: string;
      rawInput: string;
      matchedLabel: string | null;
      wikidataId: string | null;
      status: string;
      tier: TierId;
      tierLabel: string;
      points: number;
      effectiveFreq: number | null;
      crowdShare: number | null;
      wasFuzzy: boolean;
      isDecoy: boolean;
      isFirstDiscovery: boolean;
      reason: string;
    } | null;
    rejectedAttempts: Array<{ id: string; rawInput: string; reason: string }>;
    highlights: {
      popular: SummaryHighlight[];
      decoys: SummaryHighlight[];
      gems: SummaryHighlight[];
    };
  }>;
}

export function FlightLogClient({ runId }: { runId: string }) {
  const router = useRouter();
  const { setAltitude } = useWarp();
  const [data, setData] = useState<SummaryResponse | null>(null);
  const [replayOpen, setReplayOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [atlasPromptId, setAtlasPromptId] = useState<string | null>(null);
  const [disputeTarget, setDisputeTarget] = useState<{
    promptId: string;
    promptText: string;
    submissionId?: string | null;
    guess: string;
  } | null>(null);
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/runs/${runId}/summary`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(json.error || "Could not load Flight Log.");
          setLoading(false);
          return;
        }
        setData(json as SummaryResponse);
        setAltitude(json.run?.distanceExponent ?? 0);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setError("Network error while loading summary.");
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
      setAltitude(0);
    };
  }, [runId, setAltitude]);

  async function copyShare() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback noop
    }
  }

  async function playUnlimited() {
    setLaunching(true);
    const res = await fetch("/api/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "unlimited" }),
    });
    const json = await res.json();
    if (res.ok && json.run?.id) {
      router.push(`/play/${json.run.id}`);
    } else {
      setLaunching(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-sm text-[var(--text-muted)]">
        <Sparkles className="h-6 w-6 animate-pulse text-amber-400" />
        <span>Compiling Flight Log…</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="glass-panel mx-auto my-16 max-w-md rounded-2xl p-6 text-center">
        <p className="text-sm text-rose-300">{error || "Summary missing."}</p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950"
        >
          Return Home
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-10">
      <AltitudeRail totalScore={data.run.totalScore} />
      {/* Hero Summary Card */}
      <section className="glass-panel rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-amber-500/15 px-3 py-0.5 font-semibold text-[var(--accent-gold)]">
                {data.run.mode === "daily" && data.run.dayNumber
                  ? `Daily #${data.run.dayNumber}`
                  : data.run.mode.toUpperCase()}
              </span>
              {data.run.unassisted && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-0.5 font-medium text-[var(--accent-emerald)]">
                  <CheckCircle2 className="h-3 w-3" />
                  Unassisted
                </span>
              )}
              {data.streak > 0 && (
                <span className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-[var(--text-muted)]">
                  Streak: {data.streak}d
                </span>
              )}
            </div>

            <div className="mt-3 flex items-baseline gap-3">
              <span className="font-mono-num text-5xl font-extrabold text-[var(--accent-gold)] sm:text-6xl">
                {data.run.totalScore}
              </span>
              <span className="font-mono-num text-lg text-[var(--text-soft)]">
                / 700 pts
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--text)]">
                {data.run.cosmicZone}
              </span>
              <span>·</span>
              <span className="font-mono-num text-[var(--accent-cyan)]">
                10<sup>{data.run.distanceExponent}</sup>
              </span>
              {data.run.percentile !== null && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Trophy className="h-3.5 w-3.5 text-amber-400" />
                    Top {Math.max(1, 100 - data.run.percentile)}% ({data.run.peerRunCount} runs)
                  </span>
                </>
              )}
            </div>

            {/* Emoji Trajectory Strip */}
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              {data.breakdown.map((b) => {
                const t = b.submission?.tier ?? "stall";
                return (
                  <div
                    key={b.promptId}
                    title={`Q${b.promptIndex + 1}: ${TIERS[t].label} (${b.submission?.points ?? 0})`}
                    className="flex h-9 w-9 flex-col items-center justify-center rounded-xl border border-white/10 font-mono-num text-xs font-bold text-slate-950"
                    style={{ backgroundColor: TIERS[t].color }}
                  >
                    {b.submission?.points ?? 0}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Share Box & Actions */}
          <div className="flex w-full flex-col gap-2.5 md:max-w-xs">
            <pre className="whitespace-pre-wrap rounded-2xl border border-[var(--border)] bg-[var(--bg-input)] p-3.5 font-mono-num text-xs leading-relaxed text-[var(--text-muted)]">
              {data.shareText}
            </pre>
            <button
              type="button"
              onClick={copyShare}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" />
                  Copied Scorecard!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy Spoiler-Free Share
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setReplayOpen(true)}
              data-testid="replay-flight-btn"
              className="gold-btn inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition hover:-translate-y-0.5"
            >
              <Play className="h-3.5 w-3.5" />
              Replay Launch Flight
            </button>
            <button
              type="button"
              onClick={playUnlimited}
              disabled={launching}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] px-4 text-xs font-semibold text-[var(--text)] transition hover:border-cyan-400/50 hover:text-cyan-300"
            >
              <InfinityIcon className="h-3.5 w-3.5 text-cyan-400" />
              {launching ? "Shuffling..." : "Play Free Unlimited"}
            </button>
          </div>
        </div>
      </section>

      {/* Per-Prompt Breakdown Cards */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">
            Prompt-by-Prompt Telemetry
          </h2>
          <span className="inline-flex items-center gap-1 text-xs text-[var(--text-soft)]">
            <Share2 className="h-3.5 w-3.5" />
            Click any prompt to browse its full Atlas
          </span>
        </div>

        {data.breakdown.map((b) => {
          const tier = (b.submission?.tier ?? "stall") as TierId;
          const meta = TIERS[tier];
          return (
            <div
              key={b.promptId}
              className="glass-panel rounded-2xl p-5 transition hover:border-[var(--border-strong)]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-mono-num text-[var(--text-soft)]">
                      Q{b.promptIndex + 1}
                    </span>
                    <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[var(--text-muted)]">
                      {b.categoryDomain}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 font-bold ${meta.badgeBg}`}
                    >
                      {meta.label} · +{b.submission?.points ?? 0}
                    </span>
                    {b.submission?.isFirstDiscovery && (
                      <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-300">
                        First Discovery
                      </span>
                    )}
                  </div>
                  <h3 className="font-display mt-1.5 text-lg font-bold">
                    {b.promptText}
                  </h3>
                  <p className="mt-1 text-sm text-[var(--text-muted)]">
                    Your pick:{" "}
                    <strong className="text-[var(--text)]">
                      {b.submission?.matchedLabel ||
                        b.submission?.rawInput ||
                        "—"}
                    </strong>
                    {b.submission?.effectiveFreq != null && (
                      <span className="ml-2 font-mono-num text-xs text-cyan-300">
                        ({formatPct(b.submission.effectiveFreq)} effective rarity)
                      </span>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setAtlasPromptId(b.promptId)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/20"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Explore Atlas ({b.answerCount})
                </button>
              </div>

              {/* Crowd vs Decoy vs Rare Gems */}
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-input)]/60 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-300">
                    Most Popular (Echo)
                  </div>
                  <ul className="mt-1.5 space-y-1 text-xs">
                    {b.highlights.popular.map((h) => (
                      <li
                        key={h.id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate">{h.label}</span>
                        <span className="font-mono-num text-[var(--text-soft)]">
                          {formatPct(h.effectiveFreq)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-input)]/60 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                    Trap Picks (Decoy)
                  </div>
                  <ul className="mt-1.5 space-y-1 text-xs">
                    {b.highlights.decoys.length === 0 ? (
                      <li className="text-[var(--text-soft)]">
                        No crowd traps detected yet.
                      </li>
                    ) : (
                      b.highlights.decoys.map((h) => (
                        <li
                          key={h.id}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="truncate">{h.label}</span>
                          <span className="font-mono-num text-[var(--text-soft)]">
                            {h.points} pts
                          </span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-input)]/60 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                    Deep Gems (Googol)
                  </div>
                  <ul className="mt-1.5 space-y-1 text-xs">
                    {b.highlights.gems.map((h) => (
                      <li
                        key={h.id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate">{h.label}</span>
                        <span className="font-mono-num text-amber-300/90">
                          {formatPct(h.effectiveFreq)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Rejected attempts (1-click retroactive dispute!) */}
              {b.rejectedAttempts.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[var(--text-soft)]">
                    Rejected attempts:
                  </span>
                  {b.rejectedAttempts.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() =>
                        setDisputeTarget({
                          promptId: b.promptId,
                          promptText: b.promptText,
                          submissionId: r.id,
                          guess: r.rawInput,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-[11px] text-rose-200 hover:bg-rose-500/20"
                    >
                      <Flag className="h-2.5 w-2.5" />
                      {r.rawInput} · Dispute
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {replayOpen && (
        <FlightReplayModal
          steps={data.breakdown.map((b) => ({
            promptIndex: b.promptIndex,
            promptText: b.promptText,
            answerLabel: b.submission?.matchedLabel || b.submission?.rawInput || "Stalled",
            tier: (b.submission?.tier ?? "stall") as TierId,
            points: b.submission?.points ?? 0,
            isFirstDiscovery: Boolean(b.submission?.isFirstDiscovery),
          }))}
          finalScore={data.run.totalScore}
          onClose={() => setReplayOpen(false)}
        />
      )}

      {atlasPromptId && (
        <AtlasExplorer
          promptId={atlasPromptId}
          onClose={() => setAtlasPromptId(null)}
        />
      )}

      {disputeTarget && (
        <DisputeModal
          open={Boolean(disputeTarget)}
          onClose={() => setDisputeTarget(null)}
          promptId={disputeTarget.promptId}
          promptText={disputeTarget.promptText}
          submissionId={disputeTarget.submissionId}
          initialGuess={disputeTarget.guess}
        />
      )}
    </div>
  );
}
