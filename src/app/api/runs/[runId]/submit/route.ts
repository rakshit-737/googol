import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady, getDb } from "@/db";
import {
  answers,
  attemptTracker,
  prompts,
  runs,
  submissions,
} from "@/db/schema";
import { MAX_ATTEMPTS_PER_PROMPT, TIERS } from "@/lib/engine/constants";
import { classifyTier, scoreToDistanceExponent } from "@/lib/engine/rarity";
import { updatePlayerStatsOnRunComplete } from "@/lib/engine/stats";
import { validateGuess } from "@/lib/engine/validator";
import { getSessionId } from "@/lib/session";
import type { SubmitResult, TierId } from "@/lib/types";

const submitSchema = z.object({
  promptIndex: z.number().int().min(0).max(20),
  rawInput: z.string().max(120).default(""),
  isFinalTimeout: z.boolean().optional(),
  isSkip: z.boolean().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ runId: string }> },
) {
  try {
    const { runId } = await context.params;
    const sessionId = await getSessionId();
    if (!sessionId) {
      return NextResponse.json({ error: "Missing session." }, { status: 401 });
    }

    const body = await req.json();
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid submission.", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    await ensureDbReady();
    const db = getDb();
    const runRow = await db.select().from(runs).where(eq(runs.id, runId)).get();
    if (!runRow) {
      return NextResponse.json({ error: "Run not found." }, { status: 404 });
    }
    if (runRow.sessionId !== sessionId) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const promptIds = JSON.parse(runRow.promptIdsJson) as string[];
    const { promptIndex, rawInput, isFinalTimeout, isSkip } = parsed.data;
    if (promptIndex < 0 || promptIndex >= promptIds.length) {
      return NextResponse.json(
        { error: "Prompt index out of range." },
        { status: 400 },
      );
    }

    const promptId = promptIds[promptIndex];
    const promptRow = await db
      .select()
      .from(prompts)
      .where(eq(prompts.id, promptId))
      .get();
    if (!promptRow) {
      return NextResponse.json({ error: "Prompt not found." }, { status: 404 });
    }

    const existingFinal = (
      await db
        .select()
        .from(submissions)
        .where(
          and(
            eq(submissions.runId, runId),
            eq(submissions.promptIndex, promptIndex),
          ),
        )
        .all()
    ).find((s) => s.status === "accepted" || s.status === "timeout");

    if (existingFinal) {
      const matched = existingFinal.matchedAnswerId
        ? await db
            .select()
            .from(answers)
            .where(eq(answers.id, existingFinal.matchedAnswerId))
            .get()
        : undefined;
      const tier = existingFinal.tier as TierId;
      return NextResponse.json({
        submissionId: existingFinal.id,
        promptId,
        promptIndex,
        status: existingFinal.status as SubmitResult["status"],
        accepted: existingFinal.status === "accepted",
        tier,
        tierLabel: TIERS[tier].label,
        points: existingFinal.points,
        zone: TIERS[tier].zone,
        matchedLabel: matched?.canonicalLabel ?? null,
        wikidataId: matched?.wikidataId ?? null,
        wasFuzzy: existingFinal.wasFuzzy,
        isDecoy: existingFinal.isDecoy,
        isFirstDiscovery: existingFinal.isFirstDiscovery,
        source: (matched?.source as SubmitResult["source"]) ?? null,
        effectiveFreq: existingFinal.effectiveFreq,
        crowdShare: existingFinal.crowdShare,
        priorFreq: matched?.priorFreq ?? null,
        crowdCount: matched?.crowdCount ?? null,
        totalPromptPlays: promptRow.totalPlays,
        reason: existingFinal.matchReason,
        latencyMs: existingFinal.latencyMs,
        distanceExponent: scoreToDistanceExponent(runRow.totalScore),
        runTotalScore: runRow.totalScore,
        runCompleted: Boolean(runRow.completedAt),
        nextIndex: runRow.currentIndex,
      } satisfies SubmitResult);
    }

    const now = Date.now();
    const tracker = await db
      .select()
      .from(attemptTracker)
      .where(
        and(
          eq(attemptTracker.runId, runId),
          eq(attemptTracker.promptIndex, promptIndex),
        ),
      )
      .get();

    if (!isFinalTimeout && !isSkip) {
      if (tracker && tracker.cooldownUntil > now) {
        return NextResponse.json(
          {
            error: "Slow down for a moment before retrying.",
            cooldownMs: tracker.cooldownUntil - now,
          },
          { status: 429 },
        );
      }
      if (tracker && tracker.attemptsCount >= MAX_ATTEMPTS_PER_PROMPT) {
        return NextResponse.json(
          {
            error: `Max ${MAX_ATTEMPTS_PER_PROMPT} guesses reached for this prompt.`,
          },
          { status: 429 },
        );
      }
    }

    if (isFinalTimeout || isSkip) {
      const subId = `sub_${crypto.randomUUID()}`;
      const reason = isSkip
        ? "Skipped — launch window forfeited."
        : "Time expired before locking a verified answer.";
      let nextIndex = runRow.currentIndex;
      let runCompleted = false;
      let unlockedProbes: string[] = [];

      await db.transaction(async (tx) => {
        await tx.insert(submissions).values({
          id: subId,
          runId,
          promptId,
          promptIndex,
          rawInput: rawInput.trim(),
          matchedAnswerId: null,
          status: "timeout",
          tier: "stall",
          points: 0,
          effectiveFreq: null,
          crowdShare: null,
          wasFuzzy: false,
          isDecoy: false,
          isFirstDiscovery: false,
          matchReason: reason,
          latencyMs: 0,
          createdAt: now,
        });

        await tx
          .update(prompts)
          .set({ totalPlays: promptRow.totalPlays + 1 })
          .where(eq(prompts.id, promptId));

        nextIndex = Math.max(runRow.currentIndex, promptIndex + 1);
        const completedAt =
          nextIndex >= promptIds.length ? now : runRow.completedAt;
        runCompleted = Boolean(completedAt);

        await tx
          .update(runs)
          .set({ currentIndex: nextIndex, completedAt })
          .where(eq(runs.id, runId));
      });

      if (runCompleted && !runRow.completedAt) {
        const runSubs = await db
          .select()
          .from(submissions)
          .where(eq(submissions.runId, runId))
          .all();
        unlockedProbes = await updatePlayerStatsOnRunComplete({
          sessionId,
          mode: runRow.mode,
          dateUtc: runRow.dateUtc,
          totalScore: runRow.totalScore,
          discoveriesCount: runSubs.filter((s) => s.isFirstDiscovery).length,
          hitGoogol: runSubs.some((s) => s.tier === "googol"),
        });
      }

      return NextResponse.json({
        submissionId: subId,
        promptId,
        promptIndex,
        status: "timeout",
        accepted: false,
        tier: "stall",
        tierLabel: TIERS.stall.label,
        points: 0,
        zone: TIERS.stall.zone,
        matchedLabel: null,
        wikidataId: null,
        wasFuzzy: false,
        isDecoy: false,
        isFirstDiscovery: false,
        source: null,
        effectiveFreq: null,
        crowdShare: null,
        priorFreq: null,
        crowdCount: null,
        totalPromptPlays: promptRow.totalPlays + 1,
        reason,
        latencyMs: 0,
        distanceExponent: scoreToDistanceExponent(runRow.totalScore),
        runTotalScore: runRow.totalScore,
        runCompleted,
        nextIndex,
        unlockedProbes,
      } satisfies SubmitResult);
    }

    const trimmed = rawInput.trim();
    const prevRejected = (
      await db
        .select()
        .from(submissions)
        .where(
          and(
            eq(submissions.runId, runId),
            eq(submissions.promptIndex, promptIndex),
            eq(submissions.status, "rejected"),
          ),
        )
        .all()
    ).find((s) => s.rawInput.toLowerCase() === trimmed.toLowerCase());

    if (prevRejected) {
      return NextResponse.json({
        submissionId: prevRejected.id,
        promptId,
        promptIndex,
        status: "rejected",
        accepted: false,
        tier: "stall",
        tierLabel: "Retry",
        points: 0,
        zone: TIERS.stall.zone,
        matchedLabel: null,
        wikidataId: null,
        wasFuzzy: false,
        isDecoy: false,
        isFirstDiscovery: false,
        source: null,
        effectiveFreq: null,
        crowdShare: null,
        priorFreq: null,
        crowdCount: null,
        totalPromptPlays: promptRow.totalPlays,
        reason: `You already tried "${trimmed}". ${prevRejected.matchReason}`,
        latencyMs: 0,
        distanceExponent: scoreToDistanceExponent(runRow.totalScore),
        runTotalScore: runRow.totalScore,
        runCompleted: false,
        nextIndex: runRow.currentIndex,
      } satisfies SubmitResult);
    }

    const validation = await validateGuess(promptRow, trimmed);
    const subId = `sub_${crypto.randomUUID()}`;

    if (!validation.accepted) {
      const wrongBurst =
        tracker && now - tracker.lastAttemptAt < 3500
          ? tracker.wrongBurstCount + 1
          : 1;
      const cooldownUntil = wrongBurst >= 3 ? now + 700 : 0;

      if (tracker) {
        await db
          .update(attemptTracker)
          .set({
            attemptsCount: tracker.attemptsCount + 1,
            wrongBurstCount: wrongBurst,
            lastAttemptAt: now,
            cooldownUntil,
          })
          .where(
            and(
              eq(attemptTracker.runId, runId),
              eq(attemptTracker.promptIndex, promptIndex),
            ),
          );
      } else {
        await db.insert(attemptTracker).values({
          runId,
          promptIndex,
          attemptsCount: 1,
          wrongBurstCount: wrongBurst,
          lastAttemptAt: now,
          cooldownUntil,
        });
      }

      await db.insert(submissions).values({
        id: subId,
        runId,
        promptId,
        promptIndex,
        rawInput: trimmed,
        matchedAnswerId: null,
        status: "rejected",
        tier: "stall",
        points: 0,
        effectiveFreq: null,
        crowdShare: null,
        wasFuzzy: false,
        isDecoy: false,
        isFirstDiscovery: false,
        matchReason: validation.reason,
        latencyMs: validation.latencyMs,
        createdAt: now,
      });

      return NextResponse.json({
        submissionId: subId,
        promptId,
        promptIndex,
        status: "rejected",
        accepted: false,
        tier: "stall",
        tierLabel: "Not accepted",
        points: 0,
        zone: TIERS.stall.zone,
        matchedLabel: null,
        wikidataId: null,
        wasFuzzy: false,
        isDecoy: false,
        isFirstDiscovery: false,
        source: null,
        effectiveFreq: null,
        crowdShare: null,
        priorFreq: null,
        crowdCount: null,
        totalPromptPlays: promptRow.totalPlays,
        reason: validation.reason,
        latencyMs: validation.latencyMs,
        distanceExponent: scoreToDistanceExponent(runRow.totalScore),
        runTotalScore: runRow.totalScore,
        runCompleted: false,
        nextIndex: runRow.currentIndex,
        cooldownMs: cooldownUntil > now ? cooldownUntil - now : undefined,
      } satisfies SubmitResult);
    }

    const matched = validation.answer;
    const classified = classifyTier({
      priorFreq: matched.priorFreq,
      crowdCount: matched.crowdCount,
      totalPromptPlays: promptRow.totalPlays,
      alphaWeight: promptRow.alphaWeight,
      isDecoyOverride: matched.isDecoyOverride,
      isLiveDiscovery: matched.isLiveDiscovery,
      isFirstDiscovery: matched.crowdCount === 0,
    });

    const reasonText =
      matched.wasFuzzy || matched.isLiveDiscovery
        ? `${matched.matchNote} ${classified.reason}`
        : classified.reason;

    let newTotalScore = runRow.totalScore;
    let nextIndex = runRow.currentIndex;
    let runCompleted = false;
    let unlockedProbes: string[] = [];

    await db.transaction(async (tx) => {
      await tx.insert(submissions).values({
        id: subId,
        runId,
        promptId,
        promptIndex,
        rawInput: trimmed,
        matchedAnswerId: matched.id,
        status: "accepted",
        tier: classified.tier,
        points: classified.points,
        effectiveFreq: classified.effectiveFreq,
        crowdShare: classified.crowdShare,
        wasFuzzy: matched.wasFuzzy,
        isDecoy: classified.isDecoy,
        isFirstDiscovery: classified.isFirstDiscovery,
        matchReason: reasonText,
        latencyMs: validation.latencyMs,
        createdAt: now,
      });

      await tx
        .update(answers)
        .set({ crowdCount: matched.crowdCount + 1 })
        .where(eq(answers.id, matched.id));

      await tx
        .update(prompts)
        .set({ totalPlays: promptRow.totalPlays + 1 })
        .where(eq(prompts.id, promptId));

      newTotalScore = runRow.totalScore + classified.points;
      nextIndex = Math.max(runRow.currentIndex, promptIndex + 1);
      const completedAt =
        nextIndex >= promptIds.length ? now : runRow.completedAt;
      runCompleted = Boolean(completedAt);

      await tx
        .update(runs)
        .set({
          totalScore: newTotalScore,
          currentIndex: nextIndex,
          completedAt,
        })
        .where(eq(runs.id, runId));
    });

    if (runCompleted && !runRow.completedAt) {
      const runSubs = await db
        .select()
        .from(submissions)
        .where(eq(submissions.runId, runId))
        .all();
      unlockedProbes = await updatePlayerStatsOnRunComplete({
        sessionId,
        mode: runRow.mode,
        dateUtc: runRow.dateUtc,
        totalScore: newTotalScore,
        discoveriesCount: runSubs.filter((s) => s.isFirstDiscovery).length,
        hitGoogol: runSubs.some((s) => s.tier === "googol"),
      });
    }

    return NextResponse.json({
      submissionId: subId,
      promptId,
      promptIndex,
      status: "accepted",
      accepted: true,
      tier: classified.tier,
      tierLabel: TIERS[classified.tier].label,
      points: classified.points,
      zone: classified.zone,
      matchedLabel: matched.canonicalLabel,
      wikidataId: matched.wikidataId,
      wasFuzzy: matched.wasFuzzy,
      isDecoy: classified.isDecoy,
      isFirstDiscovery: classified.isFirstDiscovery,
      source: matched.source,
      effectiveFreq: classified.effectiveFreq,
      crowdShare: classified.crowdShare,
      priorFreq: matched.priorFreq,
      crowdCount: matched.crowdCount + 1,
      totalPromptPlays: promptRow.totalPlays + 1,
      reason: reasonText,
      latencyMs: validation.latencyMs,
      distanceExponent: scoreToDistanceExponent(newTotalScore),
      runTotalScore: newTotalScore,
      runCompleted,
      nextIndex,
      unlockedProbes,
    } satisfies SubmitResult);
  } catch (err) {
    console.error("POST /api/runs/[runId]/submit error:", err);
    return NextResponse.json(
      { error: "Validation failed unexpectedly." },
      { status: 500 },
    );
  }
}
