"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  EyeOff,
  Flag,
  Globe2,
  HelpCircle,
  Info,
  Send,
  SkipForward,
  Sparkles,
  Volume2,
  Wand2,
  X,
} from "lucide-react";
import { DisputeModal } from "@/components/disputes/DisputeModal";
import { CosmicTrajectoryBar } from "@/components/game/CosmicTrajectoryBar";
import { TimerRing } from "@/components/game/TimerRing";
import { AltitudeRail } from "@/components/motion/AltitudeRail";
import { ViewportPortal, useWarp } from "@/components/motion/CosmicCanvas";
import { RocketLaunchSequence } from "@/components/motion/RocketLaunchSequence";
import { ScoreOdometer } from "@/components/motion/ScoreOdometer";
import { soundEngine } from "@/lib/audio";
import { TIERS } from "@/lib/engine/constants";
import { formatPct, scoreToDistanceExponent } from "@/lib/engine/rarity";
import type { PublicPrompt, SubmitResult, TierId } from "@/lib/types";

interface RunState {
  id: string;
  mode: string;
  dateUtc: string | null;
  dayNumber: number | null;
  timerSeconds: number;
  totalScore: number;
  unassisted: boolean;
  currentIndex: number;
  completedAt: number | null;
}

interface CompletedStep {
  promptIndex: number;
  promptId: string;
  tier: TierId;
  points: number;
  status: string;
}

export function PlayArena({ runId }: { runId: string }) {
  const router = useRouter();
  const { setAltitude, boostFlight } = useWarp();
  const [loading, setLoading] = useState(true);
  const [rejectShake, setRejectShake] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [run, setRun] = useState<RunState | null>(null);
  const [prompts, setPrompts] = useState<PublicPrompt[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [steps, setSteps] = useState<Array<{ tier: TierId; points: number }>>(
    [],
  );
  const [totalScore, setTotalScore] = useState(0);
  const [unassisted, setUnassisted] = useState(true);

  const [guess, setGuess] = useState("");
  const [remainingSec, setRemainingSec] = useState(35);
  const [verifying, setVerifying] = useState(false);
  const [lockedResult, setLockedResult] = useState<SubmitResult | null>(null);
  const [launchingSeq, setLaunchingSeq] = useState<{
    result: SubmitResult;
    startScore: number;
    endScore: number;
  } | null>(null);
  const [showAudioHint, setShowAudioHint] = useState(false);
  const [rejectNotice, setRejectNotice] = useState<{
    submissionId: string;
    guess: string;
    reason: string;
  } | null>(null);
  const [cooldownActive, setCooldownActive] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [disputeSeed, setDisputeSeed] = useState<{
    submissionId?: string | null;
    guess: string;
  }>({ guess: "" });

  const inputRef = useRef<HTMLInputElement>(null);
  const timeoutFiredRef = useRef(false);
  const activePrompt = prompts[currentIndex];

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/runs/${runId}`, { cache: "no-store" });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setLoadError(data.error || "Could not load run.");
          setLoading(false);
          return;
        }
        if (data.run.completedAt) {
          router.replace(`/results/${runId}`);
          return;
        }
        setRun(data.run);
        setPrompts(data.prompts);
        setCurrentIndex(data.run.currentIndex);
        setTotalScore(data.run.totalScore);
        setUnassisted(data.run.unassisted);
        setRemainingSec(data.run.timerSeconds);

        const stepArr: Array<{ tier: TierId; points: number }> = [];
        for (const s of data.completedSteps as CompletedStep[]) {
          stepArr[s.promptIndex] = { tier: s.tier, points: s.points };
        }
        setSteps(stepArr);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setLoadError("Network error while loading your run.");
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [runId, router]);

  // Keep sky backdrop & adaptive music synced to current altitude score
  useEffect(() => {
    const exp = scoreToDistanceExponent(totalScore);
    setAltitude(exp);
    soundEngine.setAltitude(exp);
  }, [totalScore, setAltitude]);

  useEffect(() => {
    return () => {
      setAltitude(0);
      soundEngine.setAltitude(0);
    };
  }, [setAltitude]);

  // Show subtle one-time prompt to unlock launch foley & music when muted
  useEffect(() => {
    try {
      const dismissed = sessionStorage.getItem("googol-audio-hint-dismissed") === "1";
      const st = soundEngine.getState();
      if (!dismissed && !st.sfxEnabled && !st.musicEnabled) {
        setShowAudioHint(true);
      }
    } catch {}
  }, []);

  // Tab visibility tracking (optional Unassisted badge; non-punitive!)
  useEffect(() => {
    if (!run || run.completedAt || loading) return;
    function onVisibilityChange() {
      if (document.hidden && unassisted) {
        setUnassisted(false);
        fetch(`/api/runs/${runId}/blur`, { method: "POST" }).catch(() => {});
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [run, runId, unassisted, loading]);

  const submitAnswer = useCallback(
    async (opts: { isFinalTimeout?: boolean; isSkip?: boolean } = {}) => {
      if (!run || !activePrompt || verifying || lockedResult || launchingSeq) return;
      const value = guess.trim();
      if (!opts.isFinalTimeout && !opts.isSkip && !value) return;

      // Clock pauses immediately when validating begins!
      setVerifying(true);
      setRejectNotice(null);
      if (!opts.isFinalTimeout && !opts.isSkip) {
        soundEngine.playIgnitionStart();
        boostFlight(4, "#38bdf8", "stall");
      }

      try {
        const res = await fetch(`/api/runs/${runId}/submit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            promptIndex: currentIndex,
            rawInput: value,
            isFinalTimeout: opts.isFinalTimeout,
            isSkip: opts.isSkip,
          }),
        });
        const data = await res.json();

        if (!res.ok) {
          if (res.status === 429 && data.cooldownMs) {
            setCooldownActive(true);
            setTimeout(() => setCooldownActive(false), data.cooldownMs);
          }
          setRejectNotice({
            submissionId: "",
            guess: value,
            reason: data.error || "Could not validate right now.",
          });
          setVerifying(false);
          return;
        }

        const result = data as SubmitResult;
        if (result.status === "rejected") {
          setRejectNotice({
            submissionId: result.submissionId,
            guess: value,
            reason: result.reason,
          });
          setRejectShake((n) => n + 1);
          soundEngine.playReject();
          setGuess("");
          if (result.cooldownMs) {
            setCooldownActive(true);
            setTimeout(() => setCooldownActive(false), result.cooldownMs);
          }
          setVerifying(false);
          requestAnimationFrame(() => inputRef.current?.focus());
          return;
        }

        // Accepted or finalized timeout/skip -> trigger Rocket Launch Sequence!
        const startScore = totalScore;
        setTotalScore(result.runTotalScore);
        setSteps((prev) => {
          const copy = prev.slice();
          copy[currentIndex] = { tier: result.tier, points: result.points };
          return copy;
        });
        setVerifying(false);
        setLaunchingSeq({
          result,
          startScore,
          endScore: result.runTotalScore,
        });
      } catch {
        setRejectNotice({
          submissionId: "",
          guess: value,
          reason: "Network hiccup — clock was paused. Try submitting again.",
        });
        setVerifying(false);
      }
    },
    [run, activePrompt, verifying, lockedResult, launchingSeq, guess, runId, currentIndex, totalScore, boostFlight],
  );

  // Switch music pace dynamically when timer drops under 10s!
  useEffect(() => {
    if (!run || run.timerSeconds <= 0 || lockedResult || verifying || launchingSeq) {
      soundEngine.setMusicMode(launchingSeq ? "launch" : "ambient");
    } else if (remainingSec <= 10) {
      soundEngine.setMusicMode("urgent");
    } else {
      soundEngine.setMusicMode("play");
    }
    return () => soundEngine.setMusicMode("ambient");
  }, [run, lockedResult, verifying, launchingSeq, remainingSec]);

  // Countdown tick (pauses automatically while verifying, launching, locked, rules, or dispute modal open)
  useEffect(() => {
    if (!run || !activePrompt || loading) return;
    if (run.timerSeconds <= 0) return;
    if (verifying || lockedResult || launchingSeq || disputeOpen || rulesOpen) return;

    const interval = setInterval(() => {
      setRemainingSec((prev) => {
        const next = Math.max(0, prev - 0.1);
        if (next === 0 && !timeoutFiredRef.current) {
          timeoutFiredRef.current = true;
          setTimeout(() => {
            submitAnswer({ isFinalTimeout: true });
          }, 0);
        }
        return next;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [
    run,
    activePrompt,
    loading,
    verifying,
    lockedResult,
    launchingSeq,
    disputeOpen,
    rulesOpen,
    submitAnswer,
  ]);

  // Autofocus input when a new prompt begins
  useEffect(() => {
    if (!loading && !lockedResult && activePrompt && !disputeOpen && !rulesOpen) {
      inputRef.current?.focus();
    }
  }, [currentIndex, loading, lockedResult, activePrompt, disputeOpen, rulesOpen]);

  const handleAdvance = useCallback(() => {
    if (!lockedResult) return;
    if (lockedResult.runCompleted) {
      router.push(`/results/${runId}`);
      return;
    }
    timeoutFiredRef.current = false;
    setCurrentIndex(lockedResult.nextIndex);
    setLockedResult(null);
    setRejectNotice(null);
    setGuess("");
    setRemainingSec(run?.timerSeconds ?? 35);
  }, [lockedResult, router, runId, run]);

  // Keyboard shortcut: Enter advances after reveal (disabled while rocket overlay handles skip)
  useEffect(() => {
    if (!lockedResult || disputeOpen || launchingSeq) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Enter") {
        e.preventDefault();
        handleAdvance();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lockedResult, disputeOpen, launchingSeq, handleAdvance]);

  if (loading) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-sm text-[var(--text-muted)]">
        <Sparkles className="h-6 w-6 animate-pulse text-amber-400" />
        <span>Calibrating telemetry…</span>
      </div>
    );
  }

  if (loadError || !run || !activePrompt) {
    return (
      <div className="glass-panel mx-auto my-16 max-w-md rounded-2xl p-6 text-center">
        <p className="text-sm text-rose-300">
          {loadError || "Run could not be loaded."}
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-4 rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950"
        >
          Back to Launch Hub
        </button>
      </div>
    );
  }

  const tierMeta = lockedResult ? TIERS[lockedResult.tier] : null;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 pb-6">
      <AltitudeRail totalScore={totalScore} />
      {/* Top Bar: Mode, Counter, Timer */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono-num text-xs font-bold text-[var(--text)]">
            {currentIndex + 1} / {prompts.length}
          </span>
          <span className="rounded-lg bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-[var(--accent-cyan)]">
            {run.mode === "daily" && run.dayNumber
              ? `Daily #${run.dayNumber}`
              : run.mode.toUpperCase()}
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setRulesOpen(true);
            }}
            aria-label="Rules and scoring guide"
            title="Rules & scoring math (pauses timer)"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-2 text-[11px] font-medium text-[var(--text-muted)] transition hover:border-amber-400/50 hover:text-[var(--text)]"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Rules</span>
          </button>
          {!unassisted && (
            <span
              title="Tab left focus during this run — still valid, badge omitted."
              className="hidden items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1 text-[11px] text-[var(--text-soft)] sm:inline-flex"
            >
              <EyeOff className="h-3 w-3" />
              Focus lost
            </span>
          )}
        </div>

        <TimerRing
          remainingSec={remainingSec}
          totalSec={run.timerSeconds}
          paused={Boolean(lockedResult || launchingSeq || disputeOpen || rulesOpen)}
          verifying={verifying}
        />
      </div>

      {/* Dismissible 1-click Launch Audio unlock hint */}
      {showAudioHint && currentIndex === 0 && !lockedResult && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3.5 py-2 text-xs text-cyan-200">
          <button
            type="button"
            onClick={() => {
              soundEngine.setSfxEnabled(true);
              soundEngine.setMusicEnabled(true);
              soundEngine.playJoin();
              setShowAudioHint(false);
              try {
                sessionStorage.setItem("googol-audio-hint-dismissed", "1");
              } catch {}
            }}
            className="inline-flex items-center gap-2 font-semibold hover:text-white"
          >
            <Volume2 className="h-3.5 w-3.5 text-cyan-300" />
            Turn on Rocket Launch SFX &amp; Adaptive Music
          </button>
          <button
            type="button"
            aria-label="Dismiss audio hint"
            onClick={() => {
              setShowAudioHint(false);
              try {
                sessionStorage.setItem("googol-audio-hint-dismissed", "1");
              } catch {}
            }}
            className="rounded p-0.5 text-cyan-300/80 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Logarithmic Cosmic Scale Trajectory */}
      <CosmicTrajectoryBar
        totalScore={totalScore}
        promptCount={prompts.length}
        currentIndex={currentIndex}
        steps={steps}
        rareStreak={(() => {
          let streak = 0;
          for (let i = steps.length - 1; i >= 0; i--) {
            const st = steps[i];
            if (st && (st.tier === "comet" || st.tier === "nebula" || st.tier === "googol")) {
              streak++;
            } else if (st) {
              break;
            }
          }
          return streak;
        })()}
      />

      {/* Prompt Card */}
      <AnimatePresence mode="wait">
        <motion.section
          key={activePrompt.id}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.22 }}
          className="instrument-surface relative flex flex-col gap-5 overflow-hidden rounded-3xl p-6 sm:p-9"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/50 to-transparent"
          />
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
            <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 font-semibold text-amber-300">
              {activePrompt.categoryDomain}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[var(--text-muted)]">
              <Globe2 className="h-3 w-3 text-sky-400" />
              {activePrompt.contract.scope}
            </span>
            <span className="rounded-full border border-white/[0.07] px-2.5 py-0.5 font-mono-num text-[var(--text-soft)]">
              {activePrompt.answerCount} indexed + live Wikidata
            </span>
          </div>

          <h1 className="font-display text-3xl font-bold leading-[1.12] sm:text-4xl">
            {activePrompt.promptText}
          </h1>

          {/* Explicit Category Contract (kills Krillion's rule ambiguity!) */}
          <div className="flex flex-col gap-1.5 border-y border-[var(--hairline)] py-3 text-xs text-[var(--text-muted)]">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-cyan)]" />
              <div className="leading-relaxed">
                <strong className="text-[var(--text)]">Accepts:</strong>{" "}
                {activePrompt.contract.accepts}
                <span className="mx-1.5 opacity-40">·</span>
                <strong className="text-[var(--text)]">Granularity:</strong>{" "}
                {activePrompt.contract.granularity}
                <br />
                <strong className="text-[var(--text)]">Excludes:</strong>{" "}
                {activePrompt.contract.exclusions}
              </div>
            </div>
          </div>

          {/* Input Area OR Reveal Banner */}
          {!lockedResult ? (
            <div className="mt-1 flex flex-col gap-3">
              <motion.form
                key={rejectShake}
                initial={rejectShake > 0 ? { x: 0 } : false}
                animate={rejectShake > 0 ? { x: [-8, 8, -5, 5, 0] } : undefined}
                transition={{ duration: 0.35 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  submitAnswer();
                }}
                className="flex gap-2"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={guess}
                  onChange={(e) => {
                    if (e.target.value.length > guess.length) {
                      soundEngine.playKeyClick();
                    }
                    setGuess(e.target.value);
                  }}
                  disabled={verifying || cooldownActive}
                  placeholder="Type the rarest valid answer..."
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  enterKeyHint="send"
                  aria-label="Your answer"
                  className="h-13 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 text-base font-medium text-[var(--text)] outline-none transition placeholder:text-[var(--text-soft)] focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={verifying || cooldownActive || !guess.trim()}
                  className="gold-btn inline-flex h-13 shrink-0 items-center justify-center gap-1.5 rounded-xl px-6 text-sm font-bold transition disabled:opacity-45 disabled:shadow-none"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {verifying ? "Checking" : "Launch"}
                  </span>
                </button>
              </motion.form>

              <div className="flex items-center justify-between text-xs text-[var(--text-soft)]">
                <span>
                  Articles, accents, plurals &amp; small typos auto-handled.
                </span>
                <button
                  type="button"
                  onClick={() => submitAnswer({ isSkip: true })}
                  disabled={verifying}
                  className="inline-flex items-center gap-1 text-[var(--text-muted)] transition hover:text-[var(--text)]"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  Skip
                </button>
              </div>

              {/* Rejection Feedback (Clock still running — keep trying or dispute!) */}
              {rejectNotice && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex flex-col gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-200 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span>{rejectNotice.reason}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDisputeSeed({
                        submissionId: rejectNotice.submissionId || null,
                        guess: rejectNotice.guess,
                      });
                      setDisputeOpen(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/25 sm:self-center"
                  >
                    <Flag className="h-3 w-3" />
                    Challenge with Source
                  </button>
                </motion.div>
              )}
            </div>
          ) : (
            <motion.div
              initial={
                lockedResult.isDecoy
                  ? { opacity: 0, x: -10, scale: 0.96 }
                  : { opacity: 0, scale: 0.92, y: 10 }
              }
              animate={
                lockedResult.isDecoy
                  ? { opacity: 1, x: [0, -6, 6, -3, 0], scale: 1 }
                  : { opacity: 1, scale: 1, y: 0 }
              }
              transition={{ type: "spring", stiffness: 280, damping: 20 }}
              className={`flex flex-col gap-4 rounded-2xl border p-5 ${
                lockedResult.isDecoy ? "collision-slam" : ""
              }`}
              style={{
                borderColor: `${tierMeta!.color}88`,
                backgroundColor: `${tierMeta!.color}16`,
                boxShadow: `0 18px 46px -22px ${tierMeta!.color}77`,
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="rounded-full px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-slate-950"
                      style={{ backgroundColor: tierMeta!.color }}
                    >
                      {lockedResult.tierLabel}
                    </span>
                    {lockedResult.isFirstDiscovery && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                        <Sparkles className="h-3 w-3" />
                        First Discovery
                      </span>
                    )}
                    {lockedResult.wasFuzzy && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-200">
                        <Wand2 className="h-3 w-3" />
                        Typo recovered
                      </span>
                    )}
                  </div>
                  <h2 className="font-display mt-2 text-2xl font-bold">
                    {lockedResult.matchedLabel || guess.trim() || "Stalled"}
                  </h2>
                </div>
                <div className="text-right">
                  <div
                    className="font-mono-num text-3xl font-extrabold"
                    style={{ color: tierMeta!.color }}
                  >
                    <ScoreOdometer value={lockedResult.points} prefix="+" />
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {lockedResult.zone}
                  </div>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[var(--text)]/90">
                {lockedResult.reason}
              </p>

              {/* Transparent Empirical Bayes Breakdown */}
              {lockedResult.accepted && (
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 p-3 text-center text-xs">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-soft)]">
                      Effective Rarity
                    </div>
                    <div className="mt-0.5 font-mono-num font-bold text-[var(--text)]">
                      {formatPct(lockedResult.effectiveFreq)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-soft)]">
                      Crowd Picks
                    </div>
                    <div className="mt-0.5 font-mono-num font-bold text-[var(--text)]">
                      {lockedResult.crowdCount ?? 0} /{" "}
                      {lockedResult.totalPromptPlays}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-soft)]">
                      Verified Source
                    </div>
                    <div className="mt-0.5 font-mono-num font-bold text-cyan-300">
                      {lockedResult.wikidataId || "Seed"}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {!lockedResult.accepted ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDisputeSeed({
                        submissionId: lockedResult.submissionId,
                        guess: guess.trim(),
                      });
                      setDisputeOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Think you had a valid answer? Dispute
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Locked in {lockedResult.latencyMs}ms
                  </span>
                )}

                <button
                  type="button"
                  onClick={handleAdvance}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--text)] px-5 py-2.5 text-sm font-bold text-[var(--bg)] transition hover:opacity-90"
                >
                  {lockedResult.runCompleted
                    ? "View Flight Log & Atlas"
                    : "Next Prompt"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}
        </motion.section>
      </AnimatePresence>

      {launchingSeq && (
        <RocketLaunchSequence
          result={launchingSeq.result}
          startScore={launchingSeq.startScore}
          endScore={launchingSeq.endScore}
          onComplete={() => {
            const done = launchingSeq.result;
            setLaunchingSeq(null);
            setLockedResult(done);
          }}
        />
      )}

      <DisputeModal
        open={disputeOpen}
        onClose={() => setDisputeOpen(false)}
        promptId={activePrompt.id}
        promptText={activePrompt.promptText}
        submissionId={disputeSeed.submissionId}
        initialGuess={disputeSeed.guess}
      />

      {rulesOpen && (
        <ViewportPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="rules-modal-title"
            onClick={() => setRulesOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ backgroundColor: "var(--bg-elevated)" }}
              className="relative flex max-h-[88dvh] w-full max-w-lg flex-col gap-3.5 overflow-y-auto rounded-3xl border border-[var(--border-strong)] p-6 text-xs shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent-cyan)]">
                    Timer Paused · Open Rules
                  </div>
                  <h2 id="rules-modal-title" className="font-display mt-0.5 text-xl font-bold text-[var(--text)]">
                    How Googol Scores &amp; Verifies
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setRulesOpen(false)}
                  aria-label="Close rules guide"
                  className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-input)]/70 p-3 leading-relaxed text-[var(--text-muted)]">
                <strong className="text-[var(--text)]">Forgiving Matching:</strong> Leading articles (<em>&ldquo;The&rdquo;</em>), accents, plurals, minor typos, aliases, and qualifiers like <em>&ldquo;Mt. Everest&rdquo;</em>, <em>&ldquo;River Ganga&rdquo;</em>, or <em>&ldquo;... National Park&rdquo;</em> are handled automatically.
              </div>

              <div className="grid grid-cols-2 gap-1.5 font-mono-num text-[11px]">
                {[
                  ["Echo · 10", "#60a5fa", "Common pick (>= 4.5%)"],
                  ["Decoy · 20", "#f43f5e", "Crowd spike (>= 3x prior)"],
                  ["Drifter · 35", "#34d399", "Uncommon (1.5–4.5%)"],
                  ["Comet · 60", "#a78bfa", "Rare cut (0.45–1.5%)"],
                  ["Nebula · 85", "#fb923c", "Deep cut (0.12–0.45%)"],
                  ["Googol · 100", "#f5b731", "< 0.12% or 1st Discovery"],
                ].map(([label, color, desc]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-[var(--border)] px-2.5 py-2"
                  >
                    <div className="font-bold" style={{ color }}>
                      {label}
                    </div>
                    <div className="font-sans text-[10px] text-[var(--text-soft)]">
                      {desc}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2 leading-relaxed text-[var(--text-muted)]">
                <p>
                  <strong className="text-[var(--text)]">Empirical Bayes Formula:</strong>{" "}
                  <code className="font-mono-num text-[var(--accent-cyan)]">
                    (40 · prior + crowd) / (40 + plays)
                  </code>{" "}
                  — blends global multi-language Wikidata sitelinks, Wikipedia pageviews, and real players transparently.
                </p>
                <p>
                  <strong className="text-[var(--text)]">No Expertise Curse:</strong> Missing obscure answers check live against Wikidata while your clock pauses. Still rejected? Click <em>Challenge with Source</em> to log an appeal for retroactive points.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="gold-btn mt-1 h-10 w-full rounded-xl text-xs font-bold"
              >
                Resume Flight
              </button>
            </div>
          </div>
        </ViewportPortal>
      )}
    </div>
  );
}
