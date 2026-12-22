import { COSMIC_ZONES, MAX_RUN_SCORE, TIERS } from "@/lib/engine/constants";
import type { TierId } from "@/lib/types";

/**
 * Computes a global-balanced familiarity score from Wikipedia pageviews and
 * multi-language Wikidata sitelinks (preventing US/English-only bias).
 *
 * When trailing Wikipedia pageviews are missing (0 due to API batch limits),
 * imputes a realistic annual estimate directly from multi-language sitelinks
 * so globally famous entities (e.g. France, Ireland) never falsely score rare.
 */
export function computeFamiliarityIndex(
  pageviews: number,
  sitelinks: number,
): number {
  const sl = Math.max(1, sitelinks);
  const slLog = Math.log10(sl + 1); // ~0.3..2.65
  const effectivePv =
    pageviews > 0 ? pageviews : Math.pow(10, 1.55 + 1.85 * slLog);
  const pvLog = Math.log10(effectivePv + 1); // ~2.1..7.2
  // Global-first blend: multi-language sitelinks carry strong weight
  return pvLog * 0.45 + slLog * 2.15;
}

/**
 * Converts familiarity index values across a prompt's answer pool into
 * Zipf-calibrated prior probabilities matching real human trivia recall:
 *   - Top household answers naturally land in Echo (>=12%) / high Drifter
 *   - Middle pack spans Drifter (3–12%) & Comet (0.8–3%)
 *   - Genuine long-tail obscure picks reach Nebula (0.15–0.8%) & Googol (<0.15%)
 */
export function computePoolPriorFreqs(
  items: Array<{ pageviews: number; sitelinks: number }>,
  steepness = 6.2,
): number[] {
  const n = items.length;
  if (n === 0) return [];
  if (n === 1) return [0.25];

  const famScores = items.map((item) =>
    computeFamiliarityIndex(item.pageviews, item.sitelinks),
  );
  const minFam = Math.min(...famScores);
  const maxFam = Math.max(...famScores);
  const span = Math.max(0.01, maxFam - minFam);

  // Rank from least familiar (0) to most familiar (n - 1)
  const sortedIdx = famScores
    .map((score, idx) => ({ score, idx }))
    .sort((a, b) => a.score - b.score);
  const rankNorm = new Array<number>(n).fill(0.5);
  sortedIdx.forEach((entry, rank) => {
    rankNorm[entry.idx] = rank / (n - 1);
  });

  const weights = famScores.map((s, idx) => {
    const famNorm = (s - minFam) / span; // 0..1
    // Blend true cardinal magnitude (sitelinks/pageviews) with smooth rank curve
    const strength = 0.65 * famNorm + 0.35 * rankNorm[idx];
    return Math.exp(strength * steepness);
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  if (totalWeight <= 0) {
    return items.map(() => 1 / n);
  }
  return weights.map((w) => Math.min(0.32, Math.max(0.00018, w / totalWeight)));
}

/**
 * Estimates a single entity's prior frequency when discovered live (Tier 2)
 * without re-normalizing the entire table.
 */
export function estimateSinglePriorFreq(
  pageviews: number,
  sitelinks: number,
  poolSize: number,
): number {
  const fam = computeFamiliarityIndex(pageviews, sitelinks);
  const sizeFactor = Math.max(25, poolSize);
  if (sitelinks <= 6 && pageviews < 5000) return 0.00025;
  if (sitelinks <= 15 && pageviews < 18000) return 0.0008;
  const approx = Math.exp((fam - 5.2) * 1.1) / sizeFactor;
  return Math.min(0.24, Math.max(0.0002, approx));
}

export interface TierClassificationInput {
  priorFreq: number;
  crowdCount: number; // BEFORE current submission is added
  totalPromptPlays: number; // BEFORE current submission is added
  alphaWeight: number;
  isDecoyOverride?: boolean;
  isLiveDiscovery?: boolean;
  isFirstDiscovery?: boolean;
}

export interface TierClassificationResult {
  tier: TierId;
  points: number;
  zone: string;
  effectiveFreq: number;
  crowdShare: number;
  isDecoy: boolean;
  isFirstDiscovery: boolean;
  reason: string;
}

/**
 * Empirical Bayes rarity classification:
 * effectiveFreq = (alpha * priorFreq + crowdCount) / (alpha + totalPlays)
 *
 * Cold start (0 plays) behaves fairly from baseline Wikipedia/Wikidata data.
 * At scale, live crowd behavior dominates organically.
 */
export function classifyTier(
  input: TierClassificationInput,
): TierClassificationResult {
  const alpha = Math.max(10, input.alphaWeight || 40);
  const totalPlays = Math.max(0, input.totalPromptPlays);
  const crowdCount = Math.max(0, input.crowdCount);

  const crowdShare = totalPlays > 0 ? crowdCount / totalPlays : 0;
  const effectiveFreq =
    (alpha * Math.max(0.0001, input.priorFreq) + crowdCount) /
    (alpha + totalPlays);

  // Genuine First Discovery bonus: obscure valid item nobody else has picked
  const qualifiesDiscovery =
    Boolean(input.isFirstDiscovery) &&
    crowdCount === 0 &&
    input.priorFreq < 0.004;

  // Transparent Decoy trap: feels obscure/clever, yet spiked heavily in the crowd
  const isStatisticalDecoy =
    totalPlays >= 25 &&
    crowdShare >= 0.045 &&
    crowdShare >= Math.max(0.045, input.priorFreq * 3);

  const isDecoy =
    Boolean(input.isDecoyOverride) ||
    (isStatisticalDecoy && effectiveFreq < 0.14);

  let tier: TierId;
  let reason: string;

  if (qualifiesDiscovery) {
    tier = "googol";
    reason = input.isLiveDiscovery
      ? "First Discovery! Verified live on Wikidata and never guessed here before."
      : "First Discovery! First player to uncover this deep cut.";
  } else if (isDecoy) {
    tier = "decoy";
    reason = input.isDecoyOverride
      ? "Classic trap pick — feels clever, so tons of players rush straight to it."
      : `Crowd spike: ${(crowdShare * 100).toFixed(1)}% picked this vs. ${(input.priorFreq * 100).toFixed(1)}% baseline.`;
  } else if (effectiveFreq >= 0.045) {
    tier = "echo";
    reason = "Popular surface answer — high familiarity or crowd share.";
  } else if (effectiveFreq >= 0.015) {
    tier = "drifter";
    reason = "Solid pick — clears the most obvious answers.";
  } else if (effectiveFreq >= 0.0045) {
    tier = "comet";
    reason = "Rare cut — well outside mainstream recall.";
  } else if (effectiveFreq >= 0.0012) {
    tier = "nebula";
    reason = "Deep space knowledge — very low familiarity and crowd pick rate.";
  } else {
    tier = "googol";
    reason = "Ultra-rare verified gem — One in a Googol!";
  }

  const meta = TIERS[tier];
  return {
    tier,
    points: meta.points,
    zone: meta.zone,
    effectiveFreq,
    crowdShare,
    isDecoy,
    isFirstDiscovery: qualifiesDiscovery,
    reason,
  };
}

/** Maps a run's 0..700 score onto a 0..100 exponent for visual "10^X" progress */
export function scoreToDistanceExponent(totalScore: number): number {
  const clamped = Math.max(0, Math.min(MAX_RUN_SCORE, totalScore));
  return Math.round((clamped / MAX_RUN_SCORE) * 100);
}

export function getCosmicZone(totalScore: number): {
  label: string;
  exponentLabel: string;
} {
  let current = COSMIC_ZONES[0];
  for (const zone of COSMIC_ZONES) {
    if (totalScore >= zone.minScore) current = zone;
  }
  return { label: current.label, exponentLabel: current.exponentLabel };
}

export function formatPct(freq: number | null | undefined): string {
  if (freq === null || freq === undefined || Number.isNaN(freq)) return "—";
  const pct = freq * 100;
  if (pct < 0.01) return "<0.01%";
  if (pct < 1) return `${pct.toFixed(2)}%`;
  return `${pct.toFixed(1)}%`;
}
