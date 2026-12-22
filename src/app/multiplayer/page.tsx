"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Flame, Globe2, Play, Plus, Users, Zap } from "lucide-react";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { soundEngine } from "@/lib/audio";

interface PublicRoom {
  code: string;
  playerCount: number;
  hostName: string;
  rounds: number;
  timerSeconds: number;
  collisionMode: string;
}

interface PackOption {
  id: string;
  title: string;
}

export default function MultiplayerHubPage() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [rounds, setRounds] = useState<5 | 7 | 10>(5);
  const [timerSeconds, setTimerSeconds] = useState<20 | 30 | 45>(30);
  const [packId, setPackId] = useState<string>("");
  const [collisionMode, setCollisionMode] = useState<
    "penalty" | "unique_only" | "classic"
  >("penalty");
  const [isPublic, setIsPublic] = useState(true);
  const [packs, setPacks] = useState<PackOption[]>([]);
  const [rooms, setRooms] = useState<PublicRoom[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user?.displayName) setDisplayName(d.user.displayName);
      })
      .catch(() => {});
    fetch("/api/packs")
      .then((r) => r.json())
      .then((d) => setPacks(d.packs || []))
      .catch(() => {});
    fetch("/api/rooms", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setRooms(d.rooms || []))
      .catch(() => {});
  }, []);

  async function createRoom(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim() || undefined,
          isPublic,
          settings: {
            rounds,
            timerSeconds,
            packId: packId || null,
            collisionMode,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not create room.");
        setCreating(false);
        return;
      }
      soundEngine.playJoin();
      router.push(`/rooms/${json.code}`);
    } catch {
      setError("Network error.");
      setCreating(false);
    }
  }

  function handleJoinCode(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length < 4) return;
    soundEngine.playClick();
    router.push(`/rooms/${cleaned}`);
  }

  return (
    <div className="flex flex-col gap-6 py-4">
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
          <Users className="h-3.5 w-3.5" />
          Simultaneous Multiplayer · Vercel-Native
        </div>
        <h1 className="font-display mt-1 text-3xl font-bold sm:text-4xl">
          Supernova Rooms
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--text-muted)]">
          Race friends simultaneously on identical prompts. In{" "}
          <strong className="text-rose-300">Collision Mode</strong> (default),
          if two players pick the exact same answer, both slam into a trap for
          half points!
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        {/* Create Room */}
        <form
          onSubmit={createRoom}
          className="glass-panel flex flex-col gap-4 rounded-3xl p-6"
        >
          <div className="flex items-center gap-2 text-amber-300">
            <Plus className="h-5 w-5" />
            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              Host a New Room
            </h2>
          </div>

          <label className="flex flex-col gap-1 text-xs font-medium">
            <span>Your Pilot Name (Guest or Account)</span>
            <input
              type="text"
              maxLength={24}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. StarChaser"
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm outline-none focus:border-amber-400"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs font-medium">
              <span>Rounds</span>
              <select
                value={rounds}
                onChange={(e) => setRounds(Number(e.target.value) as 5 | 7 | 10)}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2.5 text-sm outline-none"
              >
                <option value={5}>5 Rounds (Quick)</option>
                <option value={7}>7 Rounds (Classic)</option>
                <option value={10}>10 Rounds (Epic)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium">
              <span>Round Timer</span>
              <select
                value={timerSeconds}
                onChange={(e) =>
                  setTimerSeconds(Number(e.target.value) as 20 | 30 | 45)
                }
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2.5 text-sm outline-none"
              >
                <option value={20}>20s (Blitz)</option>
                <option value={30}>30s (Classic)</option>
                <option value={45}>45s (Relaxed)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium">
              <span>Prompt Pack</span>
              <select
                value={packId}
                onChange={(e) => setPackId(e.target.value)}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2.5 text-sm outline-none"
              >
                <option value="">All Global Packs</option>
                {packs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            {(
              [
                ["penalty", "Collision (−50%)", "Default chaos", Flame],
                ["unique_only", "Unique Only (0)", "Zero duplicates", Zap],
                ["classic", "Classic", "No penalty", Globe2],
              ] as const
            ).map(([mode, title, sub, Icon]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setCollisionMode(mode)}
                className={`flex flex-col items-start gap-0.5 rounded-xl border p-3 text-left transition ${
                  collisionMode === mode
                    ? mode === "penalty"
                      ? "border-rose-400 bg-rose-500/15 text-rose-200"
                      : "border-cyan-400 bg-cyan-500/15 text-cyan-200"
                    : "border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-strong)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="font-bold">{title}</span>
                <span className="text-[10px] opacity-75">{sub}</span>
              </button>
            ))}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-muted)]">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="accent-amber-400"
            />
            List room in public lobbies below
          </label>

          {error && <p className="text-xs text-rose-300">{error}</p>}

          <button
            type="submit"
            disabled={creating}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
          >
            <Play className="h-4 w-4" />
            {creating ? "Opening Airlock..." : "Create Supernova Room"}
          </button>
        </form>

        {/* Join by Code & Public Rooms */}
        <div className="flex flex-col gap-4">
          <form
            onSubmit={handleJoinCode}
            className="glass-panel flex flex-col gap-3 rounded-3xl p-6"
          >
            <h2 className="font-display text-lg font-bold">Join by Room Code</h2>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="NOVA7K"
                className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3.5 py-2.5 font-mono-num text-base font-bold uppercase tracking-widest outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                className="rounded-xl bg-cyan-500 px-5 text-sm font-bold text-slate-950 hover:bg-cyan-400"
              >
                Join
              </button>
            </div>
          </form>

          <div className="glass-panel flex-1 rounded-3xl p-5">
            <h2 className="font-display text-base font-bold">Open Lobbies</h2>
            {rooms.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-soft)]">
                No public lobbies waiting right now — host one and share the
                6-char code!
              </p>
            ) : (
              <div className="mt-3 flex flex-col gap-2">
                {rooms.map((r) => (
                  <SpotlightCard
                    key={r.code}
                    className="flex items-center justify-between rounded-xl px-3.5 py-2.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-sm font-bold text-amber-300">
                          {r.code}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {r.hostName}
                        </span>
                      </div>
                      <div className="text-[10px] text-[var(--text-soft)]">
                        {r.playerCount} pilot(s) · {r.rounds}r · {r.timerSeconds}s ·{" "}
                        {r.collisionMode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => router.push(`/rooms/${r.code}`)}
                      className="rounded-lg bg-violet-500/20 px-3 py-1.5 text-xs font-bold text-violet-200 hover:bg-violet-500/30"
                    >
                      Join
                    </button>
                  </SpotlightCard>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
