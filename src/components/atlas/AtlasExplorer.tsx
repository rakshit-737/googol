"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Search,
  Sparkles,
  X,
  XCircle,
  Flag,
} from "lucide-react";
import { TIERS, TIER_ORDER } from "@/lib/engine/constants";
import { formatPct } from "@/lib/engine/rarity";
import type { TierId } from "@/lib/types";
import { DisputeModal } from "@/components/disputes/DisputeModal";
import { ViewportPortal } from "@/components/motion/CosmicCanvas";

interface AtlasItem {
  id: string;
  canonicalLabel: string;
  wikidataId: string | null;
  explanation: string | null;
  baselinePageviews: number;
  baselineSitelinks: number;
  priorFreq: number;
  crowdCount: number;
  crowdShare: number;
  effectiveFreq: number;
  tier: TierId;
  tierLabel: string;
  points: number;
  isDecoy: boolean;
  source: string;
}

interface AtlasResponse {
  prompt: {
    id: string;
    promptText: string;
    categoryDomain: string;
    totalPlays: number;
    alphaWeight: number;
  };
  totalAnswers: number;
  tierCounts: Record<TierId, number>;
  page: number;
  totalPages: number;
  totalFiltered: number;
  items: AtlasItem[];
  checkResult: {
    accepted: boolean;
    label?: string;
    wikidataId?: string | null;
    tier?: TierId;
    tierLabel?: string;
    points?: number;
    effectiveFreq?: number;
    wasFuzzy?: boolean;
    isDecoy?: boolean;
    isFirstDiscovery?: boolean;
    reason: string;
    canDispute?: boolean;
  } | null;
}

export function AtlasExplorer({
  promptId,
  onClose,
}: {
  promptId: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<AtlasResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<"popular" | "rare" | "crowd" | "alpha" | "tier">("popular");
  const [tierFilter, setTierFilter] = useState<string>("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const [checkInput, setCheckInput] = useState("");
  const [checking, setChecking] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);

  const loadAtlas = useCallback(
    async (opts?: { check?: string }) => {
      if (opts?.check !== undefined) setChecking(true);
      else setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          sort,
          page: String(page),
        });
        if (query.trim()) params.set("q", query.trim());
        if (tierFilter) params.set("tier", tierFilter);
        if (opts?.check) params.set("check", opts.check);

        const res = await fetch(
          `/api/prompts/${promptId}/atlas?${params.toString()}`,
          { cache: "no-store" },
        );
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "Could not load Atlas.");
          return;
        }
        setData(json as AtlasResponse);
      } catch {
        setError("Network error while loading the Atlas.");
      } finally {
        setLoading(false);
        setChecking(false);
      }
    },
    [promptId, sort, query, tierFilter, page],
  );

  useEffect(() => {
    const t = setTimeout(() => {
      loadAtlas();
    }, 140);
    return () => clearTimeout(t);
  }, [loadAtlas]);

  const maxTierCount = data
    ? Math.max(1, ...Object.values(data.tierCounts))
    : 1;

  return (
    <ViewportPortal>
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="glass-panel flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-3 sm:px-6">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
              The Atlas Explorer · Full Transparency
            </div>
            <h2 className="font-display mt-0.5 text-lg font-bold sm:text-xl">
              {data?.prompt.promptText || "Loading prompt..."}
            </h2>
            {data && (
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {data.totalAnswers} verified answers · {data.prompt.totalPlays}{" "}
                total runs · Empirical Bayes α={data.prompt.alphaWeight}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Atlas"
            className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-3 sm:px-6">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Tier Histogram */}
          {data && (
            <div className="shrink-0 rounded-2xl border border-[var(--border)] bg-[var(--bg-input)]/70 p-3">
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-soft)]">
                Rarity Distribution (Click a tier to filter)
              </div>
              <div className="grid grid-cols-6 gap-2">
                {TIER_ORDER.filter((t) => t !== "stall").map((tier) => {
                  const count = data.tierCounts[tier] ?? 0;
                  const pct = Math.round((count / maxTierCount) * 100);
                  const active = tierFilter === tier;
                  return (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => {
                        setTierFilter(active ? "" : tier);
                        setPage(1);
                      }}
                      className={`flex flex-col items-center gap-0.5 rounded-xl border p-1.5 transition ${
                        active
                          ? "border-amber-400 bg-amber-500/10"
                          : "border-transparent hover:border-[var(--border-strong)] hover:bg-white/5"
                      }`}
                    >
                      <div className="flex h-8 w-full items-end justify-center">
                        <div
                          className="w-full max-w-[32px] rounded-t-md transition-all"
                          style={{
                            height: `${Math.max(count > 0 ? 10 : 2, pct)}%`,
                            backgroundColor: TIERS[tier].color,
                          }}
                        />
                      </div>
                      <span className="font-mono-num text-xs font-bold">
                        {count}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {tier === "googol" ? "Googol" : TIERS[tier].label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* "Would my answer have counted?" interactive checker */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!checkInput.trim()) return;
              loadAtlas({ check: checkInput.trim() });
            }}
            className="flex flex-col gap-2 rounded-2xl border border-cyan-400/25 bg-cyan-500/5 p-3.5 sm:flex-row sm:items-center"
          >
            <div className="flex flex-1 items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-cyan-400" />
              <input
                type="text"
                value={checkInput}
                onChange={(e) => setCheckInput(e.target.value)}
                placeholder="Test another answer you thought of..."
                className="w-full bg-transparent text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-soft)]"
              />
            </div>
            <button
              type="submit"
              disabled={checking || !checkInput.trim()}
              className="shrink-0 rounded-xl bg-cyan-500/20 px-4 py-1.5 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/30 disabled:opacity-50"
            >
              {checking ? "Checking..." : "Check Answer"}
            </button>
          </form>

          {data?.checkResult && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs ${
                data.checkResult.accepted
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                  : "border-rose-500/35 bg-rose-500/10 text-rose-200"
              }`}
            >
              <div className="flex items-start gap-2">
                {data.checkResult.accepted ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                )}
                <span>
                  {data.checkResult.accepted && (
                    <strong className="mr-1.5 text-[var(--text)]">
                      {data.checkResult.label} → {data.checkResult.tierLabel} (
                      {data.checkResult.points} pts,{" "}
                      {formatPct(data.checkResult.effectiveFreq)}):
                    </strong>
                  )}
                  {data.checkResult.reason}
                </span>
              </div>
              {!data.checkResult.accepted && data.checkResult.canDispute && (
                <button
                  type="button"
                  onClick={() => setDisputeOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 px-2.5 py-1 text-[11px] font-semibold hover:bg-rose-500/20"
                >
                  <Flag className="h-3 w-3" />
                  Submit Source
                </button>
              )}
            </div>
          )}

          {/* Search & Sort Controls (Fulfilling r/Krillion's #1 feature request!) */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-soft)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search answers or descriptions..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-input)] py-2 pl-9 pr-3 text-sm outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  ["popular", "Most Popular"],
                  ["rare", "Rarest"],
                  ["crowd", "Crowd Picks"],
                  ["tier", "By Tier"],
                  ["alpha", "A–Z"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setSort(key);
                    setPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                    sort === key
                      ? "bg-amber-500 text-slate-950"
                      : "border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto rounded-2xl border border-[var(--border)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] bg-[var(--bg-input)] text-[10px] uppercase tracking-wider text-[var(--text-soft)]">
                <tr>
                  <th className="px-3.5 py-2.5">Answer</th>
                  <th className="px-3 py-2.5">Tier</th>
                  <th className="px-3 py-2.5 text-right">Rarity</th>
                  <th className="hidden px-3 py-2.5 text-right sm:table-cell">
                    Crowd
                  </th>
                  <th className="hidden px-3 py-2.5 text-right md:table-cell">
                    Sitelinks
                  </th>
                  <th className="hidden px-3 py-2.5 text-right md:table-cell">
                    Source
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {loading && !data ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-[var(--text-muted)]"
                    >
                      Loading Atlas…
                    </td>
                  </tr>
                ) : data && data.items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-[var(--text-muted)]"
                    >
                      No answers match your filter.
                    </td>
                  </tr>
                ) : (
                  data?.items.map((item) => {
                    const meta = TIERS[item.tier];
                    return (
                      <tr
                        key={item.id}
                        className="transition hover:bg-white/[0.03]"
                      >
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-[var(--text)]">
                            {item.canonicalLabel}
                          </div>
                          {item.explanation && (
                            <div className="line-clamp-1 text-[11px] text-[var(--text-soft)]">
                              {item.explanation}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeBg}`}
                          >
                            {item.tier === "googol" ? "Googol" : meta.label} ·{" "}
                            {item.points}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-semibold">
                          {formatPct(item.effectiveFreq)}
                        </td>
                        <td className="hidden px-3 py-2.5 text-right font-mono-num text-[var(--text-muted)] sm:table-cell">
                          {item.crowdCount}
                        </td>
                        <td className="hidden px-3 py-2.5 text-right font-mono-num text-[var(--text-muted)] md:table-cell">
                          {item.baselineSitelinks}
                        </td>
                        <td className="hidden px-3 py-2.5 text-right md:table-cell">
                          {item.wikidataId ? (
                            <a
                              href={`https://www.wikidata.org/wiki/${item.wikidataId}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-mono-num text-[11px] text-cyan-400 hover:underline"
                            >
                              {item.wikidataId}
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          ) : (
                            <span className="text-[11px] text-[var(--text-soft)]">
                              {item.source}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                Showing page {data.page} of {data.totalPages} (
                {data.totalFiltered} matching)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-[var(--border)] px-3 py-1 disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={data.page >= data.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(data.totalPages, p + 1))
                  }
                  className="rounded-lg border border-[var(--border)] px-3 py-1 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {data && (
        <DisputeModal
          open={disputeOpen}
          onClose={() => setDisputeOpen(false)}
          promptId={promptId}
          promptText={data.prompt.promptText}
          initialGuess={checkInput}
        />
      )}
    </div>
    </ViewportPortal>
  );
}
