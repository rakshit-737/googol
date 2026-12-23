"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Clock, ExternalLink, Flag, XCircle } from "lucide-react";

interface DisputeItem {
  id: string;
  promptId: string;
  promptText: string;
  rawInput: string;
  sourceUrl: string;
  note: string;
  status: "pending" | "approved" | "rejected";
  reviewerNote: string | null;
  createdAt: number;
}

export default function DisputesPage() {
  const [items, setItems] = useState<DisputeItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/disputes", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setItems(d.disputes || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className="flex flex-col gap-6 py-4">
      <div>
        <div className="coord-label text-[var(--accent-rose)]">
          Community Verification Queue
        </div>
        <h1 className="font-display mt-1 text-3xl font-bold sm:text-4xl">
          Your Answer Disputes
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--text-muted)]">
          Whenever an obscure real answer isn&apos;t recognized automatically,
          attach a Wikipedia/Wikidata/official link during a run or from the
          Flight Log. Approved challenges add the answer permanently and award
          your points retroactively.
        </p>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-[var(--text-muted)]">
          Loading disputes…
        </div>
      ) : items.length === 0 ? (
        <div className="glass-panel flex flex-col items-center rounded-2xl p-10 text-center">
          <Flag className="h-7 w-7 text-[var(--text-soft)]" />
          <p className="mt-3 text-sm font-medium">No disputes submitted yet</p>
          <p className="mt-1 max-w-md text-xs text-[var(--text-muted)]">
            If our 3-tier validator ever misses a real niche answer during a
            run, hit &ldquo;Challenge with Source&rdquo; right beneath the
            feedback chip.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((d) => (
            <div key={d.id} className="glass-panel rounded-2xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-[var(--text-soft)]">
                    {d.promptText}
                  </div>
                  <div className="font-display mt-0.5 text-lg font-bold">
                    {d.rawInput}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                    d.status === "approved"
                      ? "border-emerald-400/40 bg-emerald-500/15 text-[var(--accent-emerald)]"
                      : d.status === "rejected"
                        ? "border-rose-400/40 bg-rose-500/15 text-[var(--accent-rose)]"
                        : "border-amber-400/40 bg-amber-500/15 text-[var(--accent-gold)]"
                  }`}
                >
                  {d.status === "approved" ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : d.status === "rejected" ? (
                    <XCircle className="h-3 w-3" />
                  ) : (
                    <Clock className="h-3 w-3" />
                  )}
                  {d.status}
                </span>
              </div>

              <a
                href={d.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-xs text-cyan-400 hover:underline"
              >
                {d.sourceUrl}
                <ExternalLink className="h-3 w-3" />
              </a>

              {d.note && (
                <p className="mt-2 text-xs text-[var(--text-muted)]">
                  Note: {d.note}
                </p>
              )}
              {d.reviewerNote && (
                <p className="mt-2 rounded-lg bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text)]">
                  Reviewer: {d.reviewerNote}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
