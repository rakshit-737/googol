import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { ensureDbReady, getDb } from "@/db";
import { answerAliases, answers } from "@/db/schema";
import { getJudgeAdapter } from "@/lib/engine/judge-adapter";
import {
  buildLookupVariants,
  findBestFuzzyMatch,
  normalizeInput,
} from "@/lib/engine/normalize";
import { estimateSinglePriorFreq } from "@/lib/engine/rarity";
import { verifyEntityWithWikidata } from "@/lib/engine/wikidata";
import type { PromptContract, WikidataVerificationConfig } from "@/lib/types";

export interface PromptRowLike {
  id: string;
  promptText: string;
  contractJson: string;
  wikidataConfigJson: string;
  totalPlays: number;
  alphaWeight: number;
}

export interface MatchedAnswerRecord {
  id: string;
  wikidataId: string | null;
  canonicalLabel: string;
  priorFreq: number;
  crowdCount: number;
  source: "seed" | "live_wikidata" | "dispute_approved";
  isDecoyOverride: boolean;
  wasFuzzy: boolean;
  isLiveDiscovery: boolean;
  matchNote: string;
}

export type ValidationOutcome =
  | {
      accepted: true;
      answer: MatchedAnswerRecord;
      tierUsed: 1 | 2 | 3;
      latencyMs: number;
    }
  | {
      accepted: false;
      reason: string;
      tierUsed: 1 | 2 | 3;
      latencyMs: number;
      canDispute: boolean;
    };

/**
 * Googol's 3-Tier Hybrid Validation Engine:
 *   Tier 1: Local canonical/alias/plural/fuzzy index (<5ms, zero hallucinations)
 *   Tier 2: Live Wikidata entity + P31/P279/P171 constraint check (persists discovery!)
 *   Tier 3: Optional grounded judge adapter (disabled by default in v1)
 */
export async function validateGuess(
  prompt: PromptRowLike,
  rawInput: string,
): Promise<ValidationOutcome> {
  const start = Date.now();
  const trimmed = rawInput.trim();
  if (trimmed.length < 1) {
    return {
      accepted: false,
      reason: "Type an answer before launching.",
      tierUsed: 1,
      latencyMs: 0,
      canDispute: false,
    };
  }
  if (trimmed.length > 100) {
    return {
      accepted: false,
      reason: "Answers must be under 100 characters.",
      tierUsed: 1,
      latencyMs: 0,
      canDispute: false,
    };
  }

  await ensureDbReady();
  const db = getDb();
  const variants = buildLookupVariants(trimmed);
  const primaryNorm = normalizeInput(trimmed);

  // Load prompt's local index (fast for SQLite sizes up to a few thousand rows per prompt)
  const promptAnswers = await db
    .select()
    .from(answers)
    .where(eq(answers.promptId, prompt.id))
    .all();

  const answerById = new Map(promptAnswers.map((a) => [a.id, a]));
  const answerByKey = new Map(promptAnswers.map((a) => [a.normalizedKey, a]));

  // --- TIER 1A: Exact canonical normalized key or singular/plural variant ---
  for (const variant of variants) {
    const exact = answerByKey.get(variant);
    if (exact) {
      return {
        accepted: true,
        tierUsed: 1,
        latencyMs: Date.now() - start,
        answer: {
          id: exact.id,
          wikidataId: exact.wikidataId,
          canonicalLabel: exact.canonicalLabel,
          priorFreq: exact.priorFreq,
          crowdCount: exact.crowdCount,
          source: exact.source as MatchedAnswerRecord["source"],
          isDecoyOverride: exact.isDecoyOverride,
          wasFuzzy: false,
          isLiveDiscovery: false,
          matchNote:
            variant === primaryNorm
              ? "Exact match"
              : `Matched "${exact.canonicalLabel}" (normalized form)`,
        },
      };
    }
  }

  // --- TIER 1B: Exact alias table lookup ---
  const aliasRows = await db
    .select()
    .from(answerAliases)
    .where(eq(answerAliases.promptId, prompt.id))
    .all();

  const aliasMap = new Map<string, string>();
  for (const row of aliasRows) {
    aliasMap.set(row.normalizedAlias, row.answerId);
  }

  for (const variant of variants) {
    const aid = aliasMap.get(variant);
    if (aid) {
      const hit = answerById.get(aid);
      if (hit) {
        return {
          accepted: true,
          tierUsed: 1,
          latencyMs: Date.now() - start,
          answer: {
            id: hit.id,
            wikidataId: hit.wikidataId,
            canonicalLabel: hit.canonicalLabel,
            priorFreq: hit.priorFreq,
            crowdCount: hit.crowdCount,
            source: hit.source as MatchedAnswerRecord["source"],
            isDecoyOverride: hit.isDecoyOverride,
            wasFuzzy: false,
            isLiveDiscovery: false,
            matchNote: `Matched alias for "${hit.canonicalLabel}"`,
          },
        };
      }
    }
  }

  // --- TIER 1C: Forgiving Damerau-Levenshtein typo tolerance ---
  const candidates = [
    ...promptAnswers.map((a) => ({
      id: a.id,
      key: a.normalizedKey,
      canonicalLabel: a.canonicalLabel,
      priorFreq: a.priorFreq,
    })),
    ...aliasRows
      .map((al) => {
        const hit = answerById.get(al.answerId);
        if (!hit) return null;
        return {
          id: hit.id,
          key: al.normalizedAlias,
          canonicalLabel: hit.canonicalLabel,
          priorFreq: hit.priorFreq,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x)),
  ];

  const fuzzy = findBestFuzzyMatch(primaryNorm, candidates);
  if (fuzzy) {
    const hit = answerById.get(fuzzy.candidate.id);
    if (hit) {
      return {
        accepted: true,
        tierUsed: 1,
        latencyMs: Date.now() - start,
        answer: {
          id: hit.id,
          wikidataId: hit.wikidataId,
          canonicalLabel: hit.canonicalLabel,
          priorFreq: hit.priorFreq,
          crowdCount: hit.crowdCount,
          source: hit.source as MatchedAnswerRecord["source"],
          isDecoyOverride: hit.isDecoyOverride,
          wasFuzzy: true,
          isLiveDiscovery: false,
          matchNote: `Typo recovered — matched "${hit.canonicalLabel}" from "${trimmed}"`,
        },
      };
    }
  }

  // --- TIER 2: Live Wikidata Structured Verification ---
  let wdConfig: WikidataVerificationConfig;
  let contract: PromptContract;
  try {
    wdConfig = JSON.parse(
      prompt.wikidataConfigJson,
    ) as WikidataVerificationConfig;
  } catch {
    wdConfig = { allowedClasses: [], constraintHint: "Check prompt rules." };
  }
  try {
    contract = JSON.parse(prompt.contractJson) as PromptContract;
  } catch {
    contract = {
      accepts: "Valid entity",
      granularity: "Standard",
      scope: "Global",
      exclusions: "None",
      examples: [],
    };
  }

  const live = await verifyEntityWithWikidata(trimmed, wdConfig);
  if (live.matched && live.entity) {
    const normKey = normalizeInput(live.entity.label);
    const existing = (
      await db
        .select()
        .from(answers)
        .where(eq(answers.promptId, prompt.id))
        .all()
    ).find(
      (a) =>
        a.normalizedKey === normKey ||
        (live.entity!.id && a.wikidataId === live.entity!.id),
    );

    if (existing) {
      return {
        accepted: true,
        tierUsed: 2,
        latencyMs: Date.now() - start,
        answer: {
          id: existing.id,
          wikidataId: existing.wikidataId,
          canonicalLabel: existing.canonicalLabel,
          priorFreq: existing.priorFreq,
          crowdCount: existing.crowdCount,
          source: existing.source as MatchedAnswerRecord["source"],
          isDecoyOverride: existing.isDecoyOverride,
          wasFuzzy: existing.normalizedKey !== primaryNorm,
          isLiveDiscovery: false,
          matchNote: `Verified via Wikidata (${live.entity.id}) → "${existing.canonicalLabel}"`,
        },
      };
    }

    const priorFreq = estimateSinglePriorFreq(
      live.pageviews ?? 0,
      live.entity.sitelinks,
      Math.max(40, promptAnswers.length),
    );
    const newId = `ans_${crypto.randomUUID()}`;
    const aliases = Array.from(
      new Set([trimmed, ...live.entity.aliases]),
    ).slice(0, 12);

    await db
      .insert(answers)
      .values({
        id: newId,
        promptId: prompt.id,
        wikidataId: live.entity.id,
        canonicalLabel: live.entity.label,
        normalizedKey: normKey || primaryNorm,
        aliasesJson: JSON.stringify(aliases),
        baselinePageviews: live.pageviews ?? 0,
        baselineSitelinks: live.entity.sitelinks,
        priorFreq,
        crowdCount: 0,
        source: "live_wikidata",
        explanation: live.entity.description || null,
        isDecoyOverride: false,
        createdAt: Date.now(),
      })
      .onConflictDoNothing();

    // Persist aliases so future guesses hit Tier 1 in <5ms
    for (const al of aliases) {
      const alNorm = normalizeInput(al);
      if (alNorm && alNorm !== normKey) {
        await db.insert(answerAliases).values({
          promptId: prompt.id,
          answerId: newId,
          normalizedAlias: alNorm,
        });
      }
    }

    return {
      accepted: true,
      tierUsed: 2,
      latencyMs: Date.now() - start,
      answer: {
        id: newId,
        wikidataId: live.entity.id,
        canonicalLabel: live.entity.label,
        priorFreq,
        crowdCount: 0,
        source: "live_wikidata",
        isDecoyOverride: false,
        wasFuzzy: false,
        isLiveDiscovery: true,
        matchNote: `Verified live via Wikidata (${live.entity.id}) — added to the Atlas!`,
      },
    };
  }

  // --- TIER 3: Optional Grounded Verifier (disabled by default in v1) ---
  const judge = getJudgeAdapter();
  if (judge.name !== "none") {
    const verdict = await judge.verify({
      promptText: prompt.promptText,
      contract,
      userGuess: trimmed,
      wikipediaSummary: live.wikipediaSummary,
    });
    if (verdict.status === "rejected") {
      return {
        accepted: false,
        reason: verdict.reason,
        tierUsed: 3,
        latencyMs: Date.now() - start,
        canDispute: true,
      };
    }
  }

  const finalReason = live.entityFoundButWrongCategory
    ? live.reason
    : `"${trimmed}" wasn't found in the Atlas. ${
        wdConfig.constraintHint
      } Think it's valid? Hit "Challenge with Source".`;

  return {
    accepted: false,
    reason: finalReason,
    tierUsed: 2,
    latencyMs: Date.now() - start,
    canDispute: true,
  };
}
