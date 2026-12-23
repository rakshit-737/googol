import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDbReady, getDb } from "@/db";
import { playerStats, runs } from "@/db/schema";
import { PROBES } from "@/lib/engine/constants";
import { getCosmicZone, scoreToDistanceExponent } from "@/lib/engine/rarity";
import { getDayNumber } from "@/lib/engine/scheduler";
import { getSessionId } from "@/lib/session";

export async function GET() {
  try {
    const sessionId = await getSessionId();
    if (!sessionId) {
      return NextResponse.json({
        stats: {
          currentStreak: 0,
          maxStreak: 0,
          totalRuns: 0,
          bestRunScore: 0,
          totalScoreAllTime: 0,
          totalDiscoveries: 0,
          unlockedProbes: ["sputnik-seed"],
        },
        probes: PROBES,
        recentRuns: [],
      });
    }

    await ensureDbReady();
    const db = getDb();
    const row = await db
      .select()
      .from(playerStats)
      .where(eq(playerStats.sessionId, sessionId))
      .get();

    const userRuns = (
      await db
        .select()
        .from(runs)
        .where(eq(runs.sessionId, sessionId))
        .orderBy(desc(runs.startedAt))
        .limit(20)
        .all()
    ).filter((r) => Boolean(r.completedAt));

    return NextResponse.json({
      stats: row
        ? {
            currentStreak: row.currentStreak,
            maxStreak: row.maxStreak,
            totalRuns: row.totalRuns,
            bestRunScore: row.bestRunScore,
            totalScoreAllTime: row.totalScoreAllTime,
            totalDiscoveries: row.totalDiscoveries,
            unlockedProbes: JSON.parse(row.unlockedProbesJson) as string[],
          }
        : {
            currentStreak: 0,
            maxStreak: 0,
            totalRuns: 0,
            bestRunScore: 0,
            totalScoreAllTime: 0,
            totalDiscoveries: 0,
            unlockedProbes: ["sputnik-seed"],
          },
      probes: PROBES,
      recentRuns: userRuns.map((r) => ({
        id: r.id,
        mode: r.mode,
        dateUtc: r.dateUtc,
        dayNumber: r.dateUtc ? getDayNumber(r.dateUtc) : null,
        totalScore: r.totalScore,
        unassisted: r.unassisted,
        exponent: scoreToDistanceExponent(r.totalScore),
        cosmicZone: getCosmicZone(r.totalScore).label,
        completedAt: r.completedAt,
      })),
    });
  } catch (err) {
    console.error("GET /api/stats error:", err);
    return NextResponse.json(
      { error: "Failed to load stats." },
      { status: 500 },
    );
  }
}
