"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Flame,
  Layers,
  Play,
  RotateCcw,
  Send,
  SkipForward,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import { AtlasExplorer } from "@/components/atlas/AtlasExplorer";
import { TimerRing } from "@/components/game/TimerRing";
import { ViewportPortal, useWarp } from "@/components/motion/CosmicCanvas";
import { RocketSvg } from "@/components/motion/RocketSvg";
import { ScoreOdometer } from "@/components/motion/ScoreOdometer";
import { ProbeAvatar } from "@/components/ProbeAvatar";
import { soundEngine } from "@/lib/audio";
import { TIERS } from "@/lib/engine/constants";
import { formatPct, scoreToDistanceExponent } from "@/lib/engine/rarity";
import type { PublicPrompt, TierId } from "@/lib/types";

interface RoomSnapshot {
  serverNow: number;
  realtimeMode?: "ably" | "polling";
  room: {
    id: string;
    code: string;
    status: "lobby" | "playing" | "revealing" | "finished";
    settings: {
      rounds: number;
      timerSeconds: number;
      packId: string | null;
      collisionMode: "penalty" | "unique_only" | "classic";
    };
    currentRound: number;
    totalRounds: number;
    roundEndsAt: number | null;
    revealEndsAt: number | null;
    version: number;
  };
  viewerJoined: boolean;
  viewerIsHost: boolean;
  players: Array<{
    identityKey: string;
    displayName: string;
    avatarProbeId: string;
    isHost: boolean;
    isReady: boolean;
    isSpectator: boolean;
    statusLabel: string;
    score: number;
    rank: number;
    rankDelta: number;
    isMe: boolean;
  }>;
  currentPrompt: PublicPrompt | null;
  myRoundSubmission: {
    status: string;
    matchedLabel: string | null;
    basePoints: number;
    tierLabel: string;
  } | null;
  revealResults: Array<{
    identityKey: string;
    displayName: string;
    avatarProbeId: string;
    matchedLabel: string | null;
    rawInput: string;
    status: string;
    baseTier: TierId;
    finalTier: TierId;
    tierLabel: string;
    basePoints: number;
    finalPoints: number;
    isCollision: boolean;
    isFirstDiscovery: boolean;
    effectiveFreq: number | null;
    wasFuzzy: boolean;
    matchReason: string;
  }>;
  awards: {
    mvpDeepCut: {
      displayName: string;
      label: string;
      effectiveFreq: number | null;
      points: number;
    } | null;
    collisionCount: number;
    promptRecap: Array<{ promptId: string; promptText: string }>;
  } | null;
}

const REACTION_EMOJIS = ["🚀", "🔥", "💀", "🧠", "💥", "🤯"] as const;

export function RoomClient({ code }: { code: string }) {
  const {
    triggerWarp,
    triggerBurst,
    triggerSonicBoom,
    triggerConfetti,
    triggerShake,
    setAltitude,
    boostFlight,
  } = useWarp();
  const [snap, setSnap] = useState<RoomSnapshot | null>(null);
  const [collisionOverlay, setCollisionOverlay] = useState<{ label: string } | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [joinName, setJoinName] = useState("");
  const [guess, setGuess] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [remainingSec, setRemainingSec] = useState(30);
  const [revealedCount, setRevealedCount] = useState(0);
  const [reactions, setReactions] = useState<
    Array<{ id: string; emoji: string; left: number; name: string }>
  >([]);
  const [atlasPromptId, setAtlasPromptId] = useState<string | null>(null);

  const prevStatusRef = useRef<string>("");
  const lastVersionRef = useRef<number>(0);

  const addReactionBubble = useCallback((emoji: string, name: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    const left = 12 + Math.random() * 76;
    setReactions((prev) => [...prev.slice(-10), { id, emoji, left, name }]);
    soundEngine.playReact();
    setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2200);
  }, []);

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch(`/api/rooms/${code}`, { cache: "no-store" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Room not found.");
        return;
      }
      const data = (await res.json()) as RoomSnapshot;
      setClockOffsetMs(data.serverNow - Date.now());
      setSnap(data);
      lastVersionRef.current = data.room.version;
    } catch {
      // silent retry
    }
  }, [code]);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user?.displayName) setJoinName(d.user.displayName);
      })
      .catch(() => {});
    fetchSnapshot();
  }, [fetchSnapshot]);

  // Fast 1.2s polling + BroadcastChannel sync (upgrades to Ably WSS when configured!)
  useEffect(() => {
    const poll = setInterval(fetchSnapshot, 1200);
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      bc = new BroadcastChannel(`googol-room-${code.toUpperCase()}`);
      bc.onmessage = (ev) => {
        if (ev.data?.type === "update") fetchSnapshot();
        if (ev.data?.type === "react") {
          addReactionBubble(ev.data.emoji, ev.data.name);
        }
      };
    }

    // Optional Ably live SSE stream when configured in Vercel env (0 kB client SDK!)
    let ablyCleanup: (() => void) | null = null;
    fetch(`/api/rooms/${code}/auth-token`, { method: "POST" })
      .then((r) => r.json())
      .then((d) => {
        if (d.mode === "ably" && d.tokenRequest?.sseUrl && typeof EventSource !== "undefined") {
          const es = new EventSource(d.tokenRequest.sseUrl);
          es.addEventListener("message", (ev) => {
            try {
              const msg = JSON.parse(ev.data) as { name?: string; data?: string | Record<string, unknown> };
              if (msg.name === "room:update" || msg.name === "room:status") {
                fetchSnapshot();
              } else if (msg.name === "room:react" && msg.data) {
                const payload =
                  typeof msg.data === "string"
                    ? (JSON.parse(msg.data) as { emoji?: string; displayName?: string })
                    : (msg.data as { emoji?: string; displayName?: string });
                if (payload.emoji) addReactionBubble(payload.emoji, payload.displayName || "");
              }
            } catch {
              fetchSnapshot();
            }
          });
          ablyCleanup = () => es.close();
        }
      })
      .catch(() => {});

    return () => {
      clearInterval(poll);
      bc?.close();
      ablyCleanup?.();
    };
  }, [code, fetchSnapshot, addReactionBubble]);

  // Sync ambient sky altitude with viewer score inside room
  useEffect(() => {
    if (!snap) return;
    const myScore = snap.players.find((p) => p.isMe)?.score ?? 0;
    const maxPossible = Math.max(100, snap.room.totalRounds * 100);
    const exp = scoreToDistanceExponent(Math.round((myScore / maxPossible) * 700));
    setAltitude(exp);
    soundEngine.setAltitude(exp);
  }, [snap, setAltitude]);

  useEffect(() => {
    return () => {
      setAltitude(0);
      soundEngine.setAltitude(0);
    };
  }, [setAltitude]);

  // Trigger dramatic animations & SFX on phase transitions!
  useEffect(() => {
    if (!snap) return;
    const prev = prevStatusRef.current;
    const cur = snap.room.status;
    prevStatusRef.current = cur;

    if (prev !== "playing" && cur === "playing") {
      setGuess("");
      setFeedback(null);
      setRevealedCount(0);
      soundEngine.setMusicMode("play");
      triggerWarp(3.5, "#22d3ee");
    }

    if (prev !== "revealing" && cur === "revealing") {
      soundEngine.setMusicMode("ambient");
      setRevealedCount(0);
      const hasCollision = snap.revealResults.some((r) => r.isCollision);
      const hasGoogol = snap.revealResults.some((r) => r.finalTier === "googol");
      // Reveal cards one by one from common -> rarest!
      snap.revealResults.forEach((res, idx) => {
        setTimeout(() => {
          setRevealedCount((c) => Math.max(c, idx + 1));
          if (res.isCollision) {
            soundEngine.playCollision();
            setCollisionOverlay({ label: res.matchedLabel || res.rawInput || "Match!" });
            boostFlight(16, "#f43f5e", "decoy");
            triggerShake(10);
            triggerSonicBoom("#f43f5e");
            triggerWarp(5.5, "#f43f5e");
            triggerBurst("#f43f5e", 46);
            setTimeout(() => setCollisionOverlay(null), 900);
          } else {
            soundEngine.playTierReveal(res.finalTier);
            if (res.finalTier === "googol" || res.finalTier === "nebula") {
              boostFlight(res.finalTier === "googol" ? 30 : 22, TIERS[res.finalTier].color, res.finalTier === "googol" ? "googol" : "normal");
              triggerSonicBoom(TIERS[res.finalTier].color);
              triggerWarp(res.finalTier === "googol" ? 10 : 6, TIERS[res.finalTier].color);
              triggerBurst(TIERS[res.finalTier].color, res.finalTier === "googol" ? 60 : 34);
              triggerShake(res.finalTier === "googol" ? 7 : 4);
              if (res.finalTier === "googol") triggerConfetti(48);
            }
          }
        }, 400 + idx * 650);
      });
      if (!hasCollision && !hasGoogol) triggerWarp(2, "#a78bfa");
    }

    if (prev !== "finished" && cur === "finished") {
      soundEngine.setMusicMode("victory");
      soundEngine.playVictory();
      triggerWarp(8, "#f59e0b");
      triggerBurst("#f59e0b", 72);
      triggerConfetti(84);
      triggerShake(6);
    }
  }, [snap, triggerWarp, triggerBurst, triggerSonicBoom, triggerConfetti, triggerShake, boostFlight]);

  // Server-authoritative countdown clock
  useEffect(() => {
    if (!snap || snap.room.status !== "playing" || !snap.room.roundEndsAt) return;
    const t = setInterval(() => {
      const serverNowEst = Date.now() + clockOffsetMs;
      const secs = Math.max(0, (snap.room.roundEndsAt! - serverNowEst) / 1000);
      setRemainingSec(secs);
      soundEngine.setMusicMode(secs <= 10 ? "urgent" : "play");
    }, 100);
    return () => clearInterval(t);
  }, [snap, clockOffsetMs]);

  function broadcastLocal(type: "update" | "react", extra?: Record<string, string>) {
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel(`googol-room-${code.toUpperCase()}`);
      bc.postMessage({ type, ...extra });
      bc.close();
    }
  }

  async function sendAction(payload: Record<string, unknown>) {
    const res = await fetch(`/api/rooms/${code}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback(data.error || "Action failed.");
      return null;
    }
    if (data.room) {
      setSnap(data as RoomSnapshot);
      broadcastLocal("update");
    }
    return data;
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!joinName.trim()) return;
    soundEngine.playJoin();
    await sendAction({ type: "join", displayName: joinName.trim() });
  }

  async function handleSubmitGuess(e: React.FormEvent) {
    e.preventDefault();
    if (!snap || !guess.trim() || verifying || snap.myRoundSubmission) return;
    setVerifying(true);
    setFeedback(null);
    soundEngine.playSubmit();
    const res = await sendAction({
      type: "submit",
      roundIndex: snap.room.currentRound,
      rawInput: guess.trim(),
    });
    setVerifying(false);
    if (res?.feedback && !res.feedback.accepted) {
      soundEngine.playReject();
      setFeedback(res.feedback.reason);
      setGuess("");
    }
  }

  async function sendReaction(emoji: (typeof REACTION_EMOJIS)[number]) {
    const me = snap?.players.find((p) => p.isMe);
    addReactionBubble(emoji, me?.displayName || "");
    broadcastLocal("react", { emoji, name: me?.displayName || "" });
    await sendAction({ type: "react", emoji });
  }

  async function copyInvite() {
    const url = `${window.location.origin}/rooms/${code.toUpperCase()}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }

  if (error) {
    return (
      <div className="glass-panel mx-auto my-20 max-w-md rounded-2xl p-6 text-center">
        <p className="text-sm text-rose-300">{error}</p>
      </div>
    );
  }

  if (!snap) {
    return (
      <div className="py-20 text-center text-sm text-[var(--text-muted)]">
        Entering orbit…
      </div>
    );
  }

  const me = snap.players.find((p) => p.isMe);

  // Join prompt if player arrived via share link
  if (!snap.viewerJoined) {
    return (
      <form
        onSubmit={handleJoin}
        className="glass-panel mx-auto my-16 flex w-full max-w-md flex-col gap-4 rounded-3xl p-7 text-center"
      >
        <div className="font-mono-num text-xs font-bold uppercase tracking-widest text-amber-300">
          Room {snap.room.code}
        </div>
        <h1 className="font-display text-2xl font-bold">Join Supernova Room</h1>
        <p className="text-xs text-[var(--text-muted)]">
          {snap.players.length} pilot(s) inside · {snap.room.settings.rounds}{" "}
          rounds · {snap.room.settings.collisionMode}
        </p>
        <input
          type="text"
          required
          minLength={2}
          maxLength={24}
          value={joinName}
          onChange={(e) => setJoinName(e.target.value)}
          placeholder="Your pilot nickname"
          className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-3 text-center text-sm font-semibold outline-none focus:border-amber-400"
        />
        <button
          type="submit"
          className="h-12 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 hover:bg-amber-400"
        >
          Board Ship
        </button>
      </form>
    );
  }

  return (
    <div className="relative mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 pb-10">
      {/* Dual-Rocket Supernova Collision Impact Cinematic */}
      <ViewportPortal>
        <AnimatePresence>
          {collisionOverlay && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              data-testid="collision-cinematic"
              className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-rose-950/35"
            >
              <motion.div
                initial={{ x: "-42vw", rotate: 90 }}
                animate={{ x: "-22px", rotate: 90 }}
                transition={{ duration: 0.28, ease: "easeIn" }}
              >
                <RocketSvg size={54} accentColor="#f43f5e" flameColor="#fb7185" thrust={1} cracked />
              </motion.div>
              <motion.div
                initial={{ x: "42vw", rotate: -90 }}
                animate={{ x: "22px", rotate: -90 }}
                transition={{ duration: 0.28, ease: "easeIn" }}
              >
                <RocketSvg size={54} accentColor="#f59e0b" flameColor="#f43f5e" thrust={1} cracked />
              </motion.div>
              <motion.div
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: [0.5, 1.15, 1], opacity: 1 }}
                transition={{ delay: 0.24, duration: 0.32 }}
                className="absolute flex flex-col items-center gap-1 rounded-2xl border border-rose-400 bg-rose-600/95 px-6 py-3 text-center text-white shadow-[0_0_50px_rgba(244,63,94,0.9)]"
              >
                <span className="inline-flex items-center gap-1.5 text-lg font-extrabold tracking-widest">
                  <Zap className="h-5 w-5" /> COLLISION! −50%
                </span>
                <span className="text-xs font-semibold opacity-90">
                  “{collisionOverlay.label}”
                </span>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating Emoji Reaction Stream */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 bottom-20 z-40 h-44 overflow-hidden"
        >
          {reactions.map((r) => (
            <div
              key={r.id}
              className="reaction-float absolute bottom-0 flex flex-col items-center"
              style={{ left: `${r.left}%` }}
            >
              <span className="text-3xl">{r.emoji}</span>
              {r.name && (
                <span className="rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {r.name}
                </span>
              )}
            </div>
          ))}
        </div>
      </ViewportPortal>

      {/* Room Header Strip */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={copyInvite}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1 font-mono-num text-sm font-bold tracking-widest text-[var(--accent-gold)]"
          >
            {snap.room.code}
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
          <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-rose)]">
            <Flame className="h-3 w-3" />
            {snap.room.settings.collisionMode === "penalty"
              ? "Collision −50%"
              : snap.room.settings.collisionMode === "unique_only"
                ? "Unique Only"
                : "Classic"}
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            {snap.room.status === "lobby"
              ? `${snap.room.totalRounds}r · ${snap.room.settings.timerSeconds}s`
              : `Round ${snap.room.currentRound + 1} / ${snap.room.totalRounds}`}
          </span>
        </div>

        {/* Quick Reaction Bar */}
        <div className="flex items-center gap-1">
          {REACTION_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => sendReaction(em)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-base transition hover:scale-125 hover:border-[var(--border)] hover:bg-white/5"
            >
              {em}
            </button>
          ))}
        </div>
      </div>

      {/* LOBBY PHASE */}
      {snap.room.status === "lobby" && (
        <div className="glass-panel flex flex-col gap-5 rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold">
                Pre-Launch Lobby ({snap.players.length}/16)
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Share code <strong className="text-[var(--accent-gold)]">{snap.room.code}</strong> or copy the link above so friends join live!
              </p>
            </div>
            <div className="flex gap-2">
              {!snap.viewerIsHost && (
                <button
                  type="button"
                  onClick={() =>
                    sendAction({ type: "ready", ready: !me?.isReady })
                  }
                  className={`rounded-xl px-5 py-2.5 text-sm font-bold transition ${
                    me?.isReady
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/50"
                      : "bg-cyan-500 text-slate-950"
                  }`}
                >
                  {me?.isReady ? "Ready ✓" : "Ready Up"}
                </button>
              )}
              {snap.viewerIsHost && (
                <button
                  type="button"
                  onClick={() => sendAction({ type: "start" })}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/25 hover:bg-amber-400"
                >
                  <Play className="h-4 w-4" />
                  Launch Match
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {snap.players.map((p) => (
              <motion.div
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                key={p.identityKey}
                className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-input)] p-3.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ProbeAvatar probeId={p.avatarProbeId} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 font-semibold truncate">
                      {p.displayName}
                      {p.isHost && (
                        <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-soft)]">
                      {p.isMe ? "You" : "Pilot"}
                    </div>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    p.isReady || p.isHost
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-slate-600/20 text-[var(--text-soft)]"
                  }`}
                >
                  {p.isHost ? "HOST" : p.isReady ? "READY" : "WAIT"}
                </span>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* PLAYING PHASE */}
      {snap.room.status === "playing" && snap.currentPrompt && (
        <div className="flex flex-col gap-4">
          {/* Live Rival Presence Strip (spoiler-free!) */}
          <div className="flex flex-wrap items-center gap-2">
            {snap.players.map((p) => {
              const pillColor =
                p.statusLabel === "locked"
                  ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
                  : p.statusLabel === "verifying"
                    ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-300"
                    : p.statusLabel === "typing"
                      ? "border-amber-400/40 bg-amber-500/10 text-amber-200"
                      : "border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-muted)]";
              return (
                <span
                  key={p.identityKey}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${pillColor}`}
                >
                  <ProbeAvatar probeId={p.avatarProbeId} size="xs" />
                  <span>{p.displayName}</span>
                  <span className="font-mono-num opacity-80">
                    {p.statusLabel === "locked"
                      ? "✓ Locked"
                      : p.statusLabel === "verifying"
                        ? "Verifying…"
                        : p.statusLabel === "typing"
                          ? "Typing…"
                          : p.statusLabel === "timeout"
                            ? "Out"
                            : `${p.score}`}
                  </span>
                </span>
              );
            })}
          </div>

          <section className="glass-panel flex flex-col gap-5 rounded-3xl p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="rounded-full border border-violet-400/30 bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-medium text-violet-300">
                  {snap.currentPrompt.categoryDomain} ·{" "}
                  {snap.currentPrompt.contract.scope}
                </span>
                <h1 className="font-display mt-2 text-2xl font-bold sm:text-3xl">
                  {snap.currentPrompt.promptText}
                </h1>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Accepts: {snap.currentPrompt.contract.accepts} · Excludes:{" "}
                  {snap.currentPrompt.contract.exclusions}
                </p>
              </div>
              <TimerRing
                remainingSec={remainingSec}
                totalSec={snap.room.settings.timerSeconds}
                paused={Boolean(snap.myRoundSubmission)}
                verifying={verifying}
              />
            </div>

            {snap.myRoundSubmission ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-6 text-center">
                <CheckCircle2 className="h-7 w-7 text-emerald-400" />
                <div className="font-display text-xl font-bold">
                  Locked In!
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  Waiting for other pilots to finish… collisions &amp; rarity
                  reveal together!
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                <form onSubmit={handleSubmitGuess} className="flex gap-2">
                  <input
                    type="text"
                    autoFocus
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    value={guess}
                    onChange={(e) => {
                      setGuess(e.target.value);
                      sendAction({
                        type: "typing",
                        active: e.target.value.length > 0,
                      }).catch(() => {});
                    }}
                    placeholder="Type a rare answer nobody else picks..."
                    className="h-13 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 text-base font-medium outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={verifying || !guess.trim()}
                    className="inline-flex h-13 items-center gap-1.5 rounded-xl bg-amber-500 px-5 text-sm font-bold text-slate-950 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    Lock
                  </button>
                </form>
                <div className="flex items-center justify-between text-xs text-[var(--text-soft)]">
                  <span>{feedback && <span className="text-rose-300">{feedback}</span>}</span>
                  <button
                    type="button"
                    onClick={() =>
                      sendAction({
                        type: "skip",
                        roundIndex: snap.room.currentRound,
                      })
                    }
                    className="inline-flex items-center gap-1 hover:text-[var(--text)]"
                  >
                    <SkipForward className="h-3.5 w-3.5" /> Skip
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* REVEAL PHASE (Sequential Card Flip + Animated Race Leaderboard) */}
      {snap.room.status === "revealing" && (
        <div className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
          <div className="glass-panel flex flex-col gap-3 rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Round {snap.room.currentRound + 1} Reveal
                </div>
                <h2 className="font-display text-xl font-bold">
                  {snap.currentPrompt?.promptText}
                </h2>
              </div>
              {snap.viewerIsHost && (
                <button
                  type="button"
                  onClick={() => sendAction({ type: "next_round" })}
                  className="shrink-0 whitespace-nowrap rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  {snap.room.currentRound + 1 >= snap.room.totalRounds
                    ? "See Podium →"
                    : "Next Round →"}
                </button>
              )}
            </div>

            <div className="mt-1 flex flex-col gap-2.5">
              <AnimatePresence>
                {snap.revealResults.slice(0, revealedCount).map((r) => {
                  const meta = TIERS[r.finalTier];
                  return (
                    <motion.div
                      key={r.identityKey}
                      initial={{ opacity: 0, rotateX: -20, y: 12, scale: 0.96 }}
                      animate={{ opacity: 1, rotateX: 0, y: 0, scale: 1 }}
                      transition={{ type: "spring", stiffness: 280, damping: 22 }}
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-4 ${
                        r.isCollision ? "collision-slam" : ""
                      }`}
                      style={{
                        borderColor: `${meta.color}77`,
                        backgroundColor: `${meta.color}18`,
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ProbeAvatar probeId={r.avatarProbeId} size="md" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="font-bold">{r.displayName}</span>
                            {r.isCollision && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                                <Zap className="h-2.5 w-2.5" /> COLLISION!
                              </span>
                            )}
                            {r.isFirstDiscovery && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                                <Sparkles className="h-2.5 w-2.5" /> 1st
                              </span>
                            )}
                          </div>
                          <div className="font-display text-lg font-bold truncate">
                            {r.matchedLabel || r.rawInput || "Timed Out"}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className="font-mono-num text-2xl font-extrabold"
                          style={{ color: meta.color }}
                        >
                          +{r.finalPoints}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {r.isCollision && r.basePoints !== r.finalPoints
                            ? `was +${r.basePoints}`
                            : r.effectiveFreq !== null
                              ? formatPct(r.effectiveFreq)
                              : r.tierLabel}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>

          {/* Animated Race Leaderboard */}
          <div className="glass-panel rounded-3xl p-5">
            <h3 className="font-display text-base font-bold">Live Standings</h3>
            {/* Mini Side-by-Side Altitude Race */}
            {snap.revealResults.length > 0 && (
              <div className="relative mt-3 flex items-end justify-around gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-input)] px-3 pb-2 pt-6">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-3 top-3 flex items-center gap-1.5 border-t border-dashed border-amber-400/30 pt-0.5 text-[9px] font-mono-num text-amber-300/60"
                >
                  <span>10¹⁰⁰</span>
                </div>
                {snap.revealResults.slice(0, 6).map((r, i) => {
                  const visible = i < revealedCount;
                  const meta = TIERS[r.finalTier];
                  const lift = visible ? Math.round((r.finalPoints / 100) * 62) : 0;
                  return (
                    <div key={r.identityKey} className="flex flex-col items-center gap-1">
                      <motion.div
                        animate={{ y: -lift }}
                        transition={{ type: "spring", stiffness: 180, damping: 18 }}
                        className="mt-14"
                      >
                        <RocketSvg
                          size={22}
                          accentColor={meta.color}
                          flameColor={meta.color}
                          thrust={visible && r.finalPoints > 0 ? 0.8 : 0.15}
                          cracked={r.isCollision}
                        />
                      </motion.div>
                      <span className="max-w-[52px] truncate font-mono-num text-[9px] text-[var(--text-soft)]">
                        {r.displayName}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="mt-3 flex flex-col gap-2">
              {snap.players.map((p) => (
                <motion.div
                  layout
                  key={p.identityKey}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs ${
                    p.isMe
                      ? "border-amber-400/50 bg-amber-500/10"
                      : "border-[var(--border)] bg-[var(--bg-input)]"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-num w-5 font-bold text-[var(--text-soft)]">
                      #{p.rank}
                    </span>
                    <ProbeAvatar probeId={p.avatarProbeId} size="xs" />
                    <span className="truncate font-semibold">{p.displayName}</span>
                    {p.rankDelta > 0 && (
                      <span className="inline-flex items-center text-[10px] font-bold text-emerald-400">
                        <ArrowUp className="h-2.5 w-2.5" />
                        {p.rankDelta}
                      </span>
                    )}
                    {p.rankDelta < 0 && (
                      <span className="inline-flex items-center text-[10px] font-bold text-rose-400">
                        <ArrowDown className="h-2.5 w-2.5" />
                        {Math.abs(p.rankDelta)}
                      </span>
                    )}
                  </div>
                  <ScoreOdometer
                    value={p.score}
                    className="font-bold text-amber-300"
                  />
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* FINISHED PHASE — Galactic Podium */}
      {snap.room.status === "finished" && (
        <div className="glass-panel relative flex flex-col gap-6 overflow-hidden rounded-3xl p-6 sm:p-8">
          <motion.div
            aria-hidden="true"
            initial={{ x: "-120px", y: "60px", rotate: 52, opacity: 0.9 }}
            animate={{ x: "110%", y: "-90px", rotate: 52, opacity: 0 }}
            transition={{ duration: 1.4, ease: "easeInOut" }}
            className="pointer-events-none absolute left-0 top-10 z-10"
          >
            <RocketSvg size={44} accentColor="#f5b731" flameColor="#fb923c" thrust={1} stageDetached />
          </motion.div>
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300">
              <Trophy className="h-3.5 w-3.5" />
              Mission Complete
            </div>
            <h1 className="font-display mt-2 text-3xl font-bold sm:text-4xl">
              Galactic Podium
            </h1>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {snap.players.slice(0, 3).map((p, i) => (
              <motion.div
                key={p.identityKey}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.14 }}
                className={`flex flex-col items-center rounded-2xl border p-5 text-center ${
                  i === 0
                    ? "border-amber-400/60 bg-amber-500/15 sm:order-2 sm:-mt-3"
                    : i === 1
                      ? "border-slate-300/40 bg-slate-400/10 sm:order-1"
                      : "border-orange-400/40 bg-orange-500/10 sm:order-3"
                }`}
              >
                <span className="font-mono-num text-xs font-bold text-[var(--text-soft)]">
                  #{p.rank}
                </span>
                <div className="mt-2">
                  <ProbeAvatar probeId={p.avatarProbeId} size="lg" />
                </div>
                <div className="font-display mt-2 text-lg font-bold">
                  {p.displayName}
                </div>
                <ScoreOdometer
                  value={p.score}
                  suffix=" pts"
                  className="mt-1 text-2xl font-extrabold text-amber-300"
                />
              </motion.div>
            ))}
          </div>

          {snap.awards?.mvpDeepCut && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-cyan-400/30 bg-cyan-500/10 p-4 text-xs">
                <div className="font-bold uppercase tracking-wider text-cyan-300">
                  MVP Deep Cut
                </div>
                <div className="mt-1 text-sm font-semibold">
                  {snap.awards.mvpDeepCut.displayName} —{" "}
                  <strong className="text-amber-300">
                    {snap.awards.mvpDeepCut.label}
                  </strong>{" "}
                  ({formatPct(snap.awards.mvpDeepCut.effectiveFreq)})
                </div>
              </div>
              <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-xs">
                <div className="font-bold uppercase tracking-wider text-rose-300">
                  Supernova Collisions
                </div>
                <div className="mt-1 text-sm font-semibold">
                  {snap.awards.collisionCount} matching answer collision(s)
                </div>
              </div>
            </div>
          )}

          {snap.awards?.promptRecap && (
            <div className="flex flex-wrap gap-2">
              {snap.awards.promptRecap.map((pr, idx) => (
                <button
                  key={pr.promptId}
                  type="button"
                  onClick={() => setAtlasPromptId(pr.promptId)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-medium hover:border-cyan-400/50 hover:text-cyan-300"
                >
                  <Layers className="h-3.5 w-3.5" />
                  R{idx + 1}: {pr.promptText}
                </button>
              ))}
            </div>
          )}

          {snap.viewerIsHost && (
            <button
              type="button"
              onClick={() => sendAction({ type: "rematch" })}
              className="mx-auto inline-flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              Instant Rematch
            </button>
          )}
        </div>
      )}

      {atlasPromptId && (
        <AtlasExplorer
          promptId={atlasPromptId}
          onClose={() => setAtlasPromptId(null)}
        />
      )}
    </div>
  );
}
