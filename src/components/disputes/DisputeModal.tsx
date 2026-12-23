"use client";

import React, { useState } from "react";
import { CheckCircle2, ExternalLink, Flag, X } from "lucide-react";
import { ViewportPortal } from "@/components/motion/CosmicCanvas";

interface DisputeModalProps {
  open: boolean;
  onClose: () => void;
  promptId: string;
  promptText: string;
  submissionId?: string | null;
  initialGuess: string;
}

export function DisputeModal({
  open,
  onClose,
  promptId,
  promptText,
  submissionId,
  initialGuess,
}: DisputeModalProps) {
  const [rawInput, setRawInput] = useState(initialGuess);
  const [sourceUrl, setSourceUrl] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  React.useEffect(() => {
    if (open) {
      setRawInput(initialGuess);
      setSourceUrl("");
      setNote("");
      setError(null);
      setDone(false);
    }
  }, [open, initialGuess]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/disputes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId: submissionId ?? null,
          promptId,
          rawInput,
          sourceUrl,
          note,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit challenge.");
        setSubmitting(false);
        return;
      }
      setDone(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ViewportPortal>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispute-title"
    >
      <div className="glass-panel relative w-full max-w-md rounded-2xl p-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dispute dialog"
          className="absolute right-4 top-4 rounded-lg p-1 text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text)]"
        >
          <X className="h-4 w-4" />
        </button>

        {done ? (
          <div className="flex flex-col items-center py-4 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <h3
              id="dispute-title"
              className="font-display mt-3 text-lg font-bold"
            >
              Challenge Logged
            </h3>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Saved to the review queue. Once verified against your source,{" "}
              <strong className="text-[var(--text)]">{rawInput}</strong> is
              added permanently to the Atlas and your run score updates
              retroactively.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
                <Flag className="h-3.5 w-3.5" />
                Challenge Missing Answer
              </div>
              <h3
                id="dispute-title"
                className="font-display mt-1 text-lg font-bold"
              >
                {promptText}
              </h3>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Attach a Wikipedia, Wikidata, or official reference link. Never
                get punished for real niche knowledge.
              </p>
            </div>

            <label className="flex flex-col gap-1.5 text-xs font-medium">
              <span>Your Answer</span>
              <input
                type="text"
                required
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm text-[var(--text)] outline-none focus:border-cyan-400"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-medium">
              <span className="flex items-center justify-between">
                <span>Source URL (https://)</span>
                <a
                  href={`https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(
                    rawInput,
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:underline"
                >
                  Search Wikipedia <ExternalLink className="h-3 w-3" />
                </a>
              </span>
              <input
                type="url"
                required
                placeholder="https://en.wikipedia.org/wiki/..."
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm text-[var(--text)] outline-none focus:border-cyan-400"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-medium">
              <span>Optional Note</span>
              <textarea
                rows={2}
                maxLength={400}
                placeholder="e.g. Regional name / exact species classification"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3.5 py-2 text-sm text-[var(--text)] outline-none focus:border-cyan-400"
              />
            </label>

            {error && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-4 py-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
              >
                {submitting ? "Sending..." : "Submit Challenge"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
    </ViewportPortal>
  );
}
