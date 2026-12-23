import { eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDbReady, getDb } from "@/db";
import {
  answers,
  playerStats,
  prompts,
  runs,
  submissions,
} from "@/db/schema";
import { TIERS } from "@/lib/engine/constants";
import {
  classifyTier,
  getCosmicZone,
  scoreToDistanceExponent,
} from "@/lib/engine/rarity";
import { getDayNumber } from "@/lib/engine/scheduler";
import { buildShareText } from "@/lib/engine/stats";
import { getSessionId } from "@/lib/session";
import type { TierId } from "@/lib/types";

export async function GET(
  _req: Request,
  context: { params: Promise<{ runId: string }> },
) {
  try {
    const { runId } = await context.params;
    const sessionId = await getSessionId();
    await ensureDbReady();
    const db = getDb();

    const runRow = await db.select().from(runs).where(eq(runs.id, runId)).get();
    if (!runRow) {
      return NextResponse.json({ error: "Run not found." }, { status: 404 });
    }
    if (!sessionId || runRow.sessionId !== sessionId) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    if (!runRow.completedAt) {
      return NextResponse.json(
        { error: "Complete all 7 prompts before viewing the Flight Log." },
        { status: 409 },
      );
    }

    const promptIds = JSON.parse(runRow.promptIdsJson) as string[];
    const promptRows = await db
      .select()
      .from(prompts)
      .where(inArray(prompts.id, promptIds))
      .all();
    const promptMap = new Map(promptRows.map((p) => [p.id, p]));

    const allSubs = await db
      .select()
      .from(submissions)
      .where(eq(submissions.runId, runId))
      .all();

    const stats = await db
      .select()
      .from(playerStats)
      .where(eq(playerStats.sessionId, sessionId))
      .get();

    // Compute percentile vs completed runs of the same mode (or daily date)
    const peerRuns = (
      await db
        .select({ totalScore: runs.totalScore, completedAt: runs.completedAt })
        .from(runs)
        .where(eq(runs.mode, runRow.mode))
        .all()
    ).filter((r) => Boolean(r.completedAt));

    const lowerOrEqual = peerRuns.filter(
      (r) => r.totalScore <= runRow.totalScore,
    ).length;
    const percentile =
      peerRuns.length > 1
        ? Math.round((lowerOrEqual / peerRuns.length) * 100)
        : null;

    const breakdown = [];
    for (let idx = 0; idx < promptIds.length; idx++) {
      const pid = promptIds[idx];
      const prompt = promptMap.get(pid);
      const slotSubs = allSubs.filter((s) => s.promptIndex === idx);
      const finalSub = slotSubs.find(
        (s) => s.status === "accepted" || s.status === "timeout",
      );
      const rejectedSubs = slotSubs
        .filter((s) => s.status === "rejected")
        .map((s) => ({
          id: s.id,
          rawInput: s.rawInput,
          reason: s.matchReason,
        }));

      const promptAnswers = await db
        .select()
        .from(answers)
        .where(eq(answers.promptId, pid))
        .all();

      const totalPlays = prompt?.totalPlays ?? 0;
      const alpha = prompt?.alphaWeight ?? 40;

      const classifiedPool = promptAnswers.map((a) => {
        const cls = classifyTier({
          priorFreq: a.priorFreq,
          crowdCount: a.crowdCount,
          totalPromptPlays: totalPlays,
          alphaWeight: alpha,
          isDecoyOverride: a.isDecoyOverride,
        });
        return {
          id: a.id,
          label: a.canonicalLabel,
          wikidataId: a.wikidataId,
          effectiveFreq: cls.effectiveFreq,
          crowdCount: a.crowdCount,
          priorFreq: a.priorFreq,
          tier: cls.tier,
          points: cls.points,
          isDecoy: cls.isDecoy,
          explanation: a.explanation,
        };
      });

      const popular = classifiedPool
        .slice()
        .sort((a, b) => b.effectiveFreq - a.effectiveFreq)
        .slice(0, 3);
      const decoys = classifiedPool
        .filter((a) => a.isDecoy)
        .sort((a, b) => b.effectiveFreq - a.effectiveFreq)
        .slice(0, 2);
      const gems = classifiedPool
        .filter((a) => a.tier === "googol" || a.tier === "nebula")
        .sort((a, b) => a.effectiveFreq - b.effectiveFreq)
        .slice(0, 3);

      const matched = finalSub?.matchedAnswerId
        ? promptAnswers.find((a) => a.id === finalSub.matchedAnswerId)
        : undefined;
      const tier = (finalSub?.tier ?? "stall") as TierId;

      breakdown.push({
        promptIndex: idx,
        promptId: pid,
        promptText: prompt?.promptText ?? "Unknown prompt",
        categoryDomain: prompt?.categoryDomain ?? "General",
        totalPlays,
        answerCount: promptAnswers.length,
        submission: finalSub
          ? {
              id: finalSub.id,
              rawInput: finalSub.rawInput,
              matchedLabel: matched?.canonicalLabel ?? null,
              wikidataId: matched?.wikidataId ?? null,
              status: finalSub.status,
              tier,
              tierLabel: TIERS[tier].label,
              points: finalSub.points,
              effectiveFreq: finalSub.effectiveFreq,
              crowdShare: finalSub.crowdShare,
              wasFuzzy: finalSub.wasFuzzy,
              isDecoy: finalSub.isDecoy,
              isFirstDiscovery: finalSub.isFirstDiscovery,
              reason: finalSub.matchReason,
            }
          : null,
        rejectedAttempts: rejectedSubs,
        highlights: {
          popular,
          decoys,
          gems,
        },
      });
    }

    const tiers = breakdown.map(
      (b) => (b.submission?.tier ?? "stall") as TierId,
    );
    const dayNumber = runRow.dateUtc ? getDayNumber(runRow.dateUtc) : null;
    const zone = getCosmicZone(runRow.totalScore);
    const exponent = scoreToDistanceExponent(runRow.totalScore);

    return NextResponse.json({
      run: {
        id: runRow.id,
        mode: runRow.mode,
        dateUtc: runRow.dateUtc,
        dayNumber,
        timerSeconds: runRow.timerSeconds,
        totalScore: runRow.totalScore,
        unassisted: runRow.unassisted,
        distanceExponent: exponent,
        cosmicZone: zone.label,
        exponentLabel: zone.exponentLabel,
        percentile,
        peerRunCount: peerRuns.length,
        completedAt: runRow.completedAt,
      },
      streak: stats?.currentStreak ?? 0,
      unlockedProbes: stats
        ? (JSON.parse(stats.unlockedProbesJson) as string[])
        : ["sputnik-seed"],
      shareText: buildShareText({
        dayNumber,
        mode: runRow.mode,
        totalScore: runRow.totalScore,
        unassisted: runRow.unassisted,
        tiers,
        streak: stats?.currentStreak ?? 0,
      }),
      breakdown,
    });
  } catch (err) {
    console.error("GET /api/runs/[runId]/summary error:", err);
    return NextResponse.json(
      { error: "Failed to build Flight Log." },
      { status: 500 },
    );
  }
}
