"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Atom,
  Compass,
  Globe2,
  Leaf,
  Play,
  Sparkles,
  Utensils,
} from "lucide-react";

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
};

export default function PacksPage() {
  const router = useRouter();
  const [packs, setPacks] = useState<PackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [launchingId, setLaunchingId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/packs")
      .then((r) => r.json())
      .then((d) => {
        setPacks(d.packs || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  async function launchPack(packId: string) {
    setLaunchingId(packId);
    const res = await fetch("/api/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "pack", packId }),
    });
    const json = await res.json();
    if (res.ok && json.run?.id) {
      router.push(`/play/${json.run.id}`);
    } else {
      setLaunchingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6 py-4">
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
          100% Free · Zero Paywalls
        </div>
        <h1 className="font-display mt-1 text-3xl font-bold sm:text-4xl">
          Themed &amp; Regional Packs
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--text-muted)]">
          Daily runs stay global-first so international players never get
          ambushed by regional trivia. Regional spotlights live here as free
          opt-in packs.
        </p>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="glass-panel h-48 animate-pulse rounded-2xl"
            />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {packs.map((pk) => {
            const Icon = ICONS[pk.icon] || Compass;
            return (
              <div
                key={pk.id}
                className="glass-panel flex flex-col justify-between rounded-2xl p-5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/10 text-amber-300">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                        pk.scope === "regional"
                          ? "border-violet-400/40 bg-violet-500/15 text-violet-300"
                          : "border-cyan-400/30 bg-cyan-500/10 text-cyan-300"
                      }`}
                    >
                      {pk.scope === "regional"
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

                  <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-[var(--text-soft)]">
                    <span>{pk.promptCount} prompts</span>
                    <span>·</span>
                    <span>{pk.answerCount.toLocaleString()} verified answers</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={launchingId !== null}
                  onClick={() => launchPack(pk.id)}
                  className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-xs font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5" />
                  {launchingId === pk.id ? "Launching..." : "Play Free Pack"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
