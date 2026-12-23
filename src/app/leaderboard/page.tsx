"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, ShieldCheck, Trophy } from "lucide-react";
import { ProbeAvatar } from "@/components/ProbeAvatar";

interface Row {
  rank: number;
  displayName: string;
  avatarProbeId: string;
  countryCode: string | null;
  verified: boolean;
  isAccount: boolean;
  isMe: boolean;
  valueLabel: string;
  secondary: string;
  unassisted: boolean;
}

const BOARDS = [
  ["daily", "Today's Daily"],
  ["best", "Best Run"],
  ["streak", "Top Streaks"],
  ["discoveries", "1st Discoveries"],
] as const;

export default function LeaderboardPage() {
  const [board, setBoard] = useState<string>("daily");
  const [unassistedOnly, setUnassistedOnly] = useState(false);
  const [dayNumber, setDayNumber] = useState<number | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(
      `/api/leaderboard?board=${board}&unassisted=${unassistedOnly ? "true" : "false"}`,
      { cache: "no-store" },
    )
      .then((r) => r.json())
      .then((d) => {
        setDayNumber(d.dayNumber ?? null);
        setRows(d.rows || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [board, unassistedOnly]);

  return (
    <div className="flex flex-col gap-6 py-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 coord-label text-[var(--accent-gold)]">
            <Trophy className="h-3.5 w-3.5" />
            Global Standings · Emails Never Exposed
          </div>
          <h1 className="font-display mt-1 text-3xl font-bold sm:text-4xl">
            {board === "daily" && dayNumber
              ? `Daily #${dayNumber} Leaderboard`
              : "Cosmic Leaderboards"}
          </h1>
        </div>
        {board === "daily" && (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={unassistedOnly}
              onChange={(e) => setUnassistedOnly(e.target.checked)}
              className="accent-emerald-400"
            />
            Unassisted Only ✓
          </label>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {BOARDS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setBoard(id)}
            className={`relative rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              board === id
                ? "text-slate-950"
                : "border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            {board === id && (
              <motion.span
                layoutId="lb-tab-pill"
                className="absolute inset-0 -z-10 rounded-xl bg-amber-500"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            {label}
          </button>
        ))}
      </div>

      <div className="instrument-surface overflow-x-auto rounded-2xl">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border)] bg-[var(--bg-input)] text-[10px] uppercase tracking-wider text-[var(--text-soft)]">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-3 py-3">Pilot</th>
              <th className="hidden px-3 py-3 sm:table-cell">Detail</th>
              <th className="px-4 py-3 text-right">Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {loading ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-10 text-center text-[var(--text-muted)]"
                >
                  Loading standings…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-10 text-center text-[var(--text-muted)]"
                >
                  No entries yet — launch a run and claim #1!
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr
                  key={`${r.rank}-${r.displayName}`}
                  className={r.isMe ? "bg-amber-500/10" : "hover:bg-white/[0.03]"}
                >
                  <td className="px-4 py-3 font-mono-num font-bold text-[var(--text-muted)]">
                    #{r.rank}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2.5">
                      <ProbeAvatar probeId={r.avatarProbeId} size="xs" />
                      <span className="font-semibold text-[var(--text)]">
                        {r.displayName}
                      </span>
                      {r.countryCode && (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono-num text-[9px] text-[var(--text-muted)]">
                          {r.countryCode}
                        </span>
                      )}
                      {r.verified && (
                        <span title="Verified email account">
                          <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
                        </span>
                      )}
                      {r.unassisted && board === "daily" && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-cyan)]" />
                      )}
                    </div>
                  </td>
                  <td className="hidden px-3 py-3 text-[var(--text-muted)] sm:table-cell">
                    {r.secondary}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num font-bold text-[var(--accent-gold)]">
                    {r.valueLabel}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
