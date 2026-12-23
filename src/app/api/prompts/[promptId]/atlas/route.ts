import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDbReady, getDb } from "@/db";
import { answers, prompts, runs, submissions } from "@/db/schema";
import { TIERS, TIER_ORDER } from "@/lib/engine/constants";
import { normalizeInput } from "@/lib/engine/normalize";
import { classifyTier } from "@/lib/engine/rarity";
import { validateGuess } from "@/lib/engine/validator";
import { getSessionId } from "@/lib/session";
import type { TierId } from "@/lib/types";

export async function GET(
  req: Request,
  context: { params: Promise<{ promptId: string }> },
) {
  try {
    const { promptId } = await context.params;
    const sessionId = await getSessionId();
    if (!sessionId) {
      return NextResponse.json(
        { error: "Play this prompt first to unlock its Atlas." },
        { status: 401 },
      );
    }

    await ensureDbReady();
    const db = getDb();
    const prompt = await db
      .select()
      .from(prompts)
      .where(eq(prompts.id, promptId))
      .get();
    if (!prompt) {
      return NextResponse.json({ error: "Prompt not found." }, { status: 404 });
    }

    // Spoiler guard: session must have finalized this prompt in at least one run
    const userRuns = await db
      .select()
      .from(runs)
      .where(eq(runs.sessionId, sessionId))
      .all();

    const userRunIds = new Set(userRuns.map((r) => r.id));
    const unlocked = (
      await db
        .select()
        .from(submissions)
        .where(eq(submissions.promptId, promptId))
        .all()
    ).some(
      (s) =>
        userRunIds.has(s.runId) &&
        (s.status === "accepted" || s.status === "timeout"),
    );

    if (!unlocked) {
      return NextResponse.json(
        {
          error:
            "Atlas spoiler guard: finish this prompt first before browsing all answers.",
        },
        { status: 403 },
      );
    }

    const url = new URL(req.url);
    const sort = url.searchParams.get("sort") || "popular";
    const q = (url.searchParams.get("q") || "").trim();
    const tierFilter = url.searchParams.get("tier") || "";
    const checkInput = (url.searchParams.get("check") || "").trim();
    const page = Math.max(1, Number(url.searchParams.get("page") || "1") || 1);
    const pageSize = 50;

    // Optional "Would my answer have counted?" interactive check
    let checkResult: Record<string, unknown> | null = null;
    if (checkInput.length > 0) {
      const outcome = await validateGuess(prompt, checkInput);
      if (outcome.accepted) {
        const cls = classifyTier({
          priorFreq: outcome.answer.priorFreq,
          crowdCount: outcome.answer.crowdCount,
          totalPromptPlays: prompt.totalPlays,
          alphaWeight: prompt.alphaWeight,
          isDecoyOverride: outcome.answer.isDecoyOverride,
          isLiveDiscovery: outcome.answer.isLiveDiscovery,
          isFirstDiscovery: outcome.answer.crowdCount === 0,
        });
        checkResult = {
          accepted: true,
          label: outcome.answer.canonicalLabel,
          wikidataId: outcome.answer.wikidataId,
          tier: cls.tier,
          tierLabel: TIERS[cls.tier].label,
          points: cls.points,
          effectiveFreq: cls.effectiveFreq,
          wasFuzzy: outcome.answer.wasFuzzy,
          isDecoy: cls.isDecoy,
          isFirstDiscovery: cls.isFirstDiscovery,
          reason: `${outcome.answer.matchNote}. ${cls.reason}`,
        };
      } else {
        checkResult = {
          accepted: false,
          reason: outcome.reason,
          canDispute: outcome.canDispute,
        };
      }
    }

    const allAnswers = await db
      .select()
      .from(answers)
      .where(eq(answers.promptId, promptId))
      .all();

    const tierCounts: Record<TierId, number> = {
      googol: 0,
      nebula: 0,
      comet: 0,
      drifter: 0,
      decoy: 0,
      echo: 0,
      stall: 0,
    };

    const enriched = allAnswers.map((a) => {
      const cls = classifyTier({
        priorFreq: a.priorFreq,
        crowdCount: a.crowdCount,
        totalPromptPlays: prompt.totalPlays,
        alphaWeight: prompt.alphaWeight,
        isDecoyOverride: a.isDecoyOverride,
      });
      tierCounts[cls.tier] += 1;
      return {
        id: a.id,
        canonicalLabel: a.canonicalLabel,
        wikidataId: a.wikidataId,
        explanation: a.explanation,
        baselinePageviews: a.baselinePageviews,
        baselineSitelinks: a.baselineSitelinks,
        priorFreq: a.priorFreq,
        crowdCount: a.crowdCount,
        crowdShare: cls.crowdShare,
        effectiveFreq: cls.effectiveFreq,
        tier: cls.tier,
        tierLabel: TIERS[cls.tier].label,
        points: cls.points,
        isDecoy: cls.isDecoy,
        source: a.source,
      };
    });

    const normQ = normalizeInput(q);
    let filtered = enriched;
    if (normQ) {
      filtered = filtered.filter((a) =>
        normalizeInput(a.canonicalLabel).includes(normQ) ||
        (a.explanation?.toLowerCase().includes(q.toLowerCase()) ?? false),
      );
    }
    if (tierFilter && tierFilter in TIERS) {
      filtered = filtered.filter((a) => a.tier === tierFilter);
    }

    const tierRank = new Map(TIER_ORDER.map((t, i) => [t, i]));
    if (sort === "rare") {
      filtered.sort((a, b) => a.effectiveFreq - b.effectiveFreq);
    } else if (sort === "alpha") {
      filtered.sort((a, b) => a.canonicalLabel.localeCompare(b.canonicalLabel));
    } else if (sort === "tier") {
      filtered.sort(
        (a, b) =>
          (tierRank.get(a.tier) ?? 99) - (tierRank.get(b.tier) ?? 99) ||
          a.effectiveFreq - b.effectiveFreq,
      );
    } else if (sort === "crowd") {
      filtered.sort(
        (a, b) =>
          b.crowdCount - a.crowdCount || b.effectiveFreq - a.effectiveFreq,
      );
    } else {
      // default: popular
      filtered.sort((a, b) => b.effectiveFreq - a.effectiveFreq);
    }

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
    const safePage = Math.min(page, totalPages);
    const items = filtered.slice(
      (safePage - 1) * pageSize,
      safePage * pageSize,
    );

    return NextResponse.json({
      prompt: {
        id: prompt.id,
        promptText: prompt.promptText,
        categoryDomain: prompt.categoryDomain,
        totalPlays: prompt.totalPlays,
        alphaWeight: prompt.alphaWeight,
        contract: JSON.parse(prompt.contractJson),
      },
      totalAnswers: allAnswers.length,
      tierCounts,
      page: safePage,
      totalPages,
      totalFiltered,
      items,
      checkResult,
    });
  } catch (err) {
    console.error("GET /api/prompts/[promptId]/atlas error:", err);
    return NextResponse.json(
      { error: "Failed to load Atlas." },
      { status: 500 },
    );
  }
}
