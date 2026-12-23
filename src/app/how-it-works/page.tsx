import {
  CheckCircle2,
  Database,
  Globe2,
  Scale,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

export default function HowItWorksPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-4">
      <div>
        <div className="coord-label text-[var(--accent-cyan)]">
          Radical Transparency
        </div>
        <h1 className="font-display mt-1 text-3xl font-bold sm:text-4xl">
          How Googol Validates &amp; Scores Answers
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
          Traditional rarity trivia games break down when they rely on opaque
          hand-picked AI lists. Every single score in Googol follows open,
          deterministic math grounded in Wikimedia&apos;s public knowledge
          graph.
        </p>
      </div>

      <section className="instrument-surface rounded-3xl p-6">
        <div className="flex items-center gap-2 text-[var(--accent-gold)]">
          <Database className="h-5 w-5" />
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            1. Three-Tier Hybrid Validation Engine
          </h2>
        </div>
        <ol className="mt-4 space-y-3 text-sm text-[var(--text-muted)]">
          <li className="flex gap-3">
            <span className="font-mono-num font-bold text-cyan-400">T1</span>
            <div>
              <strong className="text-[var(--text)]">
                Normalized + Fuzzy Local Atlas (&lt;5ms):
              </strong>{" "}
              Unicode/diacritic folding, leading-article stripping (&ldquo;the
              platypus&rdquo; = &ldquo;platypus&rdquo;), plural normalization,
              Wikidata aliases, and length-scaled Damerau-Levenshtein typo
              recovery (numbers protected so Apollo 11 never matches Apollo 13).
            </div>
          </li>
          <li className="flex gap-3">
            <span className="font-mono-num font-bold text-cyan-400">T2</span>
            <div>
              <strong className="text-[var(--text)]">
                Live Wikidata Verification (Clock Paused):
              </strong>{" "}
              When a real obscure answer isn&apos;t in the pre-seeded list, your
              timer freezes while Googol searches Wikidata &amp; traverses{" "}
              <code className="rounded bg-white/10 px-1 py-0.5 text-xs">
                P31/P279/P171
              </code>{" "}
              claims to verify membership. Confirmed answers earn{" "}
              <strong className="text-amber-300">First Discovery (100 pts)</strong>{" "}
              and are added permanently to the Atlas.
            </div>
          </li>
          <li className="flex gap-3">
            <span className="font-mono-num font-bold text-cyan-400">T3</span>
            <div>
              <strong className="text-[var(--text)]">
                Source-Backed Community Disputes:
              </strong>{" "}
              If an edge case still gets rejected, submit a Wikipedia or
              official source URL in one click. Approved disputes permanently
              expand the Atlas and award points retroactively.
            </div>
          </li>
        </ol>
      </section>

      <section className="instrument-surface rounded-3xl p-6">
        <div className="flex items-center gap-2 text-[var(--accent-cyan)]">
          <Scale className="h-5 w-5" />
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            2. Empirical Bayes Rarity Formula
          </h2>
        </div>
        <p className="mt-3 text-sm text-[var(--text-muted)]">
          Instead of pretending player #1 has meaningful crowd stats—or locking
          rarity forever behind an LLM vibe check—Googol smoothly blends
          objective baseline familiarity with real live player picks:
        </p>
        <pre className="mt-4 overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--bg-input)] p-4 font-mono-num text-xs leading-relaxed text-[var(--accent-cyan)]">
{`familiarity   = 0.45 * log10(effective_pageviews + 1)
              + 2.15 * log10(wikidata_sitelinks + 1)

effectiveFreq = (α * priorFreq + crowdCount) / (α + totalPlays)
                where α = 40`}
        </pre>
        <ul className="mt-4 space-y-1.5 text-xs text-[var(--text-muted)]">
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            At 0 plays, rarity reflects real global recognition immediately.
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            At 500+ plays, live crowd choices naturally take over the ranking.
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-rose-400" />
            <strong>Decoy traps (20 pts):</strong> flagged transparently when{" "}
            <code>crowdShare ≥ 3 × priorFreq</code> and{" "}
            <code>crowdShare ≥ 4.5%</code> (answers everyone picked trying to
            be clever!).
          </li>
        </ul>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="glass-panel rounded-2xl p-5">
          <Globe2 className="h-5 w-5 text-emerald-400" />
          <h3 className="font-display mt-2.5 text-base font-bold">
            Anti-US-Bias Engineering
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
            Multi-language Wikidata sitelinks measure how widely known an item
            is across <em>all</em> Wikipedias—not just English/US search volume.
            Regional packs stay clearly labeled and opt-in.
          </p>
        </section>

        <section className="glass-panel rounded-2xl p-5">
          <ShieldCheck className="h-5 w-5 text-amber-400" />
          <h3 className="font-display mt-2.5 text-base font-bold">
            Fair Play &amp; Privacy
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
            No forced accounts, no tracking pixels, no intrusive ads. Daily
            runs record a gentle optional{" "}
            <span className="inline-flex items-center gap-0.5 text-emerald-300">
              <Sparkles className="h-3 w-3" /> Unassisted
            </span>{" "}
            badge when your tab keeps focus.
          </p>
        </section>
      </div>
    </div>
  );
}
