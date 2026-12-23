"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Atom,
  Compass,
  Cpu,
  Film,
  Flame,
  Globe2,
  Landmark,
  Leaf,
  Map as MapIcon,
  Mountain,
  Music,
  Palette,
  Play,
  Rocket,
  Search,
  Sparkles,
  Trophy,
  Utensils,
} from "lucide-react";
import { useWarp } from "@/components/motion/CosmicCanvas";
import { soundEngine } from "@/lib/audio";

interface PackItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  icon: string;
  scope: string;
  regionCode: string | null;
  isDailyEligible: boolean;
  promptCount: number;
  answerCount: number;
  samplePrompts: string[];
}

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  globe: Globe2,
  leaf: Leaf,
  utensils: Utensils,
  atom: Atom,
  compass: Compass,
  sparkles: Sparkles,
  landmark: Landmark,
  cpu: Cpu,
  trophy: Trophy,
  film: Film,
  palette: Palette,
  map: MapIcon,
  mountain: Mountain,
  music: Music,
  rocket: Rocket,
  flame: Flame,
};

export default function PacksPage() {
  const router = useRouter();
  const { boostFlight, triggerWarp } = useWarp();
  const [packs, setPacks] = useState<PackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "global" | "regional">("all");
  const [query, setQuery] = useState("");

  React.useEffect(() => {
    fetch("/api/packs")
      .then((r) => r.json())
      .then((d) => {
        setPacks(d.packs || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const totals = useMemo(
    () => ({
      prompts: packs.reduce((s, p) => s + p.promptCount, 0),
      answers: packs.reduce((s, p) => s + p.answerCount, 0),
    }),
    [packs],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return packs.filter((pk) => {
      if (filter !== "all" && pk.scope !== filter) return false;
      if (!q) return true;
      return (
        pk.title.toLowerCase().includes(q) ||
        pk.description.toLowerCase().includes(q) ||
        pk.samplePrompts.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [packs, filter, query]);

  async function launchPack(packId: string) {
    setLaunchingId(packId);
    soundEngine.playSubmit();
    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "pack", packId }),
      });
      const json = await res.json();
      if (res.ok && json.run?.id) {
        triggerWarp(6, "#f5b731");
        boostFlight(26, "#f5b731", "googol");
        router.push(`/play/${json.run.id}`);
      } else {
        setLaunchingId(null);
      }
    } catch {
      setLaunchingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6 py-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-cyan)]">
            100% Free · Zero Paywalls
          </div>
          <h1 className="font-display mt-1 text-3xl font-bold sm:text-4xl">
            Themed &amp; Regional Packs
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--text-muted)]">
            Daily runs stay global-first so international players never get
            ambushed by regional trivia. Every pack below is free forever.
          </p>
        </div>

        {!loading && packs.length > 0 && (
          <div className="glass-panel flex shrink-0 items-center gap-4 rounded-2xl px-4 py-2.5 text-center font-mono-num text-xs">
            <div>
              <div className="text-lg font-bold text-[var(--accent-gold)]">
                {packs.length}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-soft)]">
                Packs
              </div>
            </div>
            <div className="h-7 w-px bg-[var(--border)]" />
            <div>
              <div className="text-lg font-bold text-[var(--text)]">
                {totals.prompts}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-soft)]">
                Prompts
              </div>
            </div>
            <div className="h-7 w-px bg-[var(--border)]" />
            <div>
              <div className="text-lg font-bold text-[var(--accent-cyan)]">
                {totals.answers.toLocaleString()}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-soft)]">
                Answers
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-fit rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]/80 p-1">
          {(["all", "global", "regional"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setFilter(tab);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                filter === tab
                  ? "bg-amber-500 text-slate-950"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <label className="relative flex w-full items-center sm:w-64">
          <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[var(--text-soft)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter packs or topics..."
            className="h-9 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-input)] pl-9 pr-3 text-xs text-[var(--text)] outline-none transition placeholder:text-[var(--text-soft)] focus:border-amber-400"
          />
        </label>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="glass-panel h-56 animate-pulse rounded-2xl"
            />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">
          No packs match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((pk, idx) => {
            const Icon = ICONS[pk.icon] || Compass;
            return (
              <motion.div
                key={pk.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: Math.min(idx * 0.035, 0.32) }}
                className="glass-panel flex flex-col justify-between rounded-2xl p-5 transition-transform duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/12 text-[var(--accent-gold)]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                        pk.id === "pack-india"
                          ? "border-amber-400/50 bg-amber-500/15 text-[var(--accent-gold)]"
                          : pk.scope === "regional"
                            ? "border-violet-400/40 bg-violet-500/15 text-[var(--accent-violet)]"
                            : "border-cyan-400/30 bg-cyan-500/10 text-[var(--accent-cyan)]"
                      }`}
                    >
                      {pk.id === "pack-india"
                        ? "Featured · IN"
                        : pk.scope === "regional"
                          ? `Regional · ${pk.regionCode}`
                          : "Global"}
                    </span>
                  </div>

                  <h2 className="font-display mt-4 text-lg font-bold">
                    {pk.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                    {pk.description}
                  </p>

                  {pk.samplePrompts.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {pk.samplePrompts.slice(0, 2).map((sp) => (
                        <span
                          key={sp}
                          className="max-w-full truncate rounded-md border border-[var(--border)] bg-[var(--bg-input)]/70 px-2 py-0.5 text-[10px] text-[var(--text-muted)]"
                        >
                          {sp}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap gap-1.5 font-mono-num text-[11px] text-[var(--text-soft)]">
                    <span>{pk.promptCount} prompts</span>
                    <span>·</span>
                    <span>{pk.answerCount.toLocaleString()} verified answers</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={launchingId !== null}
                  onClick={() => launchPack(pk.id)}
                  className="gold-btn mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-xs font-bold transition active:scale-[0.98] disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5" />
                  {launchingId === pk.id ? "Launching..." : "Play Free Pack"}
                </button>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
