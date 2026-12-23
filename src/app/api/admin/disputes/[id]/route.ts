import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady, getDb } from "@/db";
import {
  answers,
  disputes,
  playerStats,
  prompts,
  runs,
  submissions,
} from "@/db/schema";
import { normalizeInput } from "@/lib/engine/normalize";
import { classifyTier } from "@/lib/engine/rarity";
import { evaluateProbeUnlocks } from "@/lib/engine/stats";

const reviewSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  canonicalLabel: z.string().trim().min(1).max(100).optional(),
  wikidataId: z.string().trim().regex(/^Q\d+$/).optional(),
  explanation: z.string().trim().max(300).optional(),
  reviewerNote: z.string().trim().max(400).optional(),
});

function isAuthorized(req: Request): boolean {
  const token = process.env.ADMIN_REVIEW_TOKEN;
  if (!token) return false;
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return false;
  const provided = auth.slice(7);
  try {
    const a = Buffer.from(provided);
    const b = Buffer.from(token);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid review payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    await ensureDbReady();
    const db = getDb();
    const dispute = await db.select().from(disputes).where(eq(disputes.id, id)).get();
    if (!dispute) {
      return NextResponse.json({ error: "Dispute not found." }, { status: 404 });
    }
    if (dispute.status !== "pending") {
      return NextResponse.json(
        { error: `Dispute already ${dispute.status}.` },
        { status: 409 },
      );
    }

    const now = Date.now();
    if (parsed.data.status === "rejected") {
      await db
        .update(disputes)
        .set({
          status: "rejected",
          reviewerNote: parsed.data.reviewerNote ?? "Did not meet prompt rules.",
          resolvedAt: now,
        })
        .where(eq(disputes.id, id));
      return NextResponse.json({ id, status: "rejected" });
    }

    const prompt = await db
      .select()
      .from(prompts)
      .where(eq(prompts.id, dispute.promptId))
      .get();
    if (!prompt) {
      return NextResponse.json({ error: "Prompt missing." }, { status: 404 });
    }

    const label = parsed.data.canonicalLabel || dispute.rawInput;
    const normKey = normalizeInput(label);
    let resolvedAnswerId = "";
    let retroactiveDelta = 0;

    await db.transaction(async (tx) => {
      let existing = await tx
        .select()
        .from(answers)
        .where(
          and(
            eq(answers.promptId, prompt.id),
            eq(answers.normalizedKey, normKey),
          ),
        )
        .get();

      if (!existing) {
        resolvedAnswerId = `ans_${crypto.randomUUID()}`;
        const newAnswer = {
          id: resolvedAnswerId,
          promptId: prompt.id,
          wikidataId: parsed.data.wikidataId ?? null,
          canonicalLabel: label,
          normalizedKey: normKey,
          aliasesJson: JSON.stringify(
            label === dispute.rawInput ? [] : [dispute.rawInput],
          ),
          baselinePageviews: 1500,
          baselineSitelinks: 5,
          priorFreq: 0.0005,
          crowdCount: 0,
          source: "dispute_approved",
          explanation:
            parsed.data.explanation ||
            `Community-verified via ${dispute.sourceUrl}`,
          isDecoyOverride: false,
          createdAt: now,
        };
        await tx.insert(answers).values(newAnswer);
        existing = newAnswer;
      } else {
        resolvedAnswerId = existing.id;
      }

      // Retroactively award points if tied to a rejected/timeout submission
      if (dispute.submissionId) {
        const sub = await tx
          .select()
          .from(submissions)
          .where(eq(submissions.id, dispute.submissionId))
          .get();

        if (sub && (sub.status === "rejected" || sub.status === "timeout")) {
          const cls = classifyTier({
            priorFreq: existing.priorFreq,
            crowdCount: existing.crowdCount,
            totalPromptPlays: prompt.totalPlays,
            alphaWeight: prompt.alphaWeight,
            isFirstDiscovery: existing.crowdCount === 0,
          });

          const oldPoints = sub.points;
          retroactiveDelta = Math.max(0, cls.points - oldPoints);

          await tx
            .update(submissions)
            .set({
              matchedAnswerId: existing.id,
              status: "accepted",
              tier: cls.tier,
              points: cls.points,
              effectiveFreq: cls.effectiveFreq,
              crowdShare: cls.crowdShare,
              isDecoy: cls.isDecoy,
              isFirstDiscovery: cls.isFirstDiscovery,
              matchReason: `Retroactively approved via dispute! ${cls.reason}`,
            })
            .where(eq(submissions.id, sub.id));

          await tx
            .update(answers)
            .set({ crowdCount: existing.crowdCount + 1 })
            .where(eq(answers.id, existing.id));

          const runRow = await tx
            .select()
            .from(runs)
            .where(eq(runs.id, sub.runId))
            .get();
          if (runRow) {
            const newTotal = runRow.totalScore + retroactiveDelta;
            await tx
              .update(runs)
              .set({ totalScore: newTotal })
              .where(eq(runs.id, runRow.id));

            const stats = await tx
              .select()
              .from(playerStats)
              .where(eq(playerStats.sessionId, runRow.sessionId))
              .get();
            if (stats) {
              const best = Math.max(stats.bestRunScore, newTotal);
              const totalDisc =
                stats.totalDiscoveries + (cls.isFirstDiscovery ? 1 : 0);
              const unlocked = evaluateProbeUnlocks({
                existing: JSON.parse(stats.unlockedProbesJson) as string[],
                totalRuns: stats.totalRuns,
                currentStreak: stats.currentStreak,
                bestRunScore: best,
                totalDiscoveries: totalDisc,
                hitGoogol: cls.tier === "googol",
              });
              await tx
                .update(playerStats)
                .set({
                  bestRunScore: best,
                  totalScoreAllTime: stats.totalScoreAllTime + retroactiveDelta,
                  totalDiscoveries: totalDisc,
                  unlockedProbesJson: JSON.stringify(unlocked),
                  updatedAt: now,
                })
                .where(eq(playerStats.sessionId, runRow.sessionId));
            }
          }
        }
      }

      await tx
        .update(disputes)
        .set({
          status: "approved",
          resolvedAnswerId,
          reviewerNote:
            parsed.data.reviewerNote ??
            "Verified source and added permanently to the Atlas.",
          resolvedAt: now,
        })
        .where(eq(disputes.id, id));
    });

    return NextResponse.json({
      id,
      status: "approved",
      resolvedAnswerId,
      retroactiveDelta,
    });
  } catch (err) {
    console.error("PATCH /api/admin/disputes/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to resolve dispute." },
      { status: 500 },
    );
  }
}
