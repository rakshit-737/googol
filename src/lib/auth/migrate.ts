import { eq } from "drizzle-orm";
import { ensureDbReady, getDb } from "@/db";
import { disputes, playerStats, runs } from "@/db/schema";

/**
 * Safely merges an anonymous guest session's runs, disputes, streaks,
 * discoveries, and unlocked probes into a newly registered or logged-in account.
 */
export async function mergeGuestIntoUser(
  guestSessionId: string | null,
  userId: string,
): Promise<{ migratedRuns: number; migratedProbes: number }> {
  if (!guestSessionId) return { migratedRuns: 0, migratedProbes: 0 };

  await ensureDbReady();
  const db = getDb();
  let migratedRuns = 0;
  let migratedProbes = 0;

  await db.transaction(async (tx) => {
    const guestRuns = await tx
      .select()
      .from(runs)
      .where(eq(runs.sessionId, guestSessionId))
      .all();

    const unlinkedGuestRuns = guestRuns.filter((r) => !r.userId);
    for (const r of unlinkedGuestRuns) {
      await tx.update(runs).set({ userId }).where(eq(runs.id, r.id));
      migratedRuns++;
    }

    const guestDisputes = await tx
      .select()
      .from(disputes)
      .where(eq(disputes.sessionId, guestSessionId))
      .all();
    for (const d of guestDisputes) {
      if (!d.userId) {
        await tx.update(disputes).set({ userId }).where(eq(disputes.id, d.id));
      }
    }

    const guestStats = await tx
      .select()
      .from(playerStats)
      .where(eq(playerStats.sessionId, guestSessionId))
      .get();

    const userStatsKey = `user:${userId}`;
    const existingUserStats = await tx
      .select()
      .from(playerStats)
      .where(eq(playerStats.sessionId, userStatsKey))
      .get();

    if (guestStats && !guestStats.userId) {
      const guestProbes = JSON.parse(guestStats.unlockedProbesJson) as string[];
      if (existingUserStats) {
        const userProbes = JSON.parse(
          existingUserStats.unlockedProbesJson,
        ) as string[];
        const merged = Array.from(new Set([...userProbes, ...guestProbes]));
        migratedProbes = merged.length - userProbes.length;
        const latestDaily =
          (existingUserStats.lastDailyDate ?? "") >=
          (guestStats.lastDailyDate ?? "")
            ? existingUserStats.lastDailyDate
            : guestStats.lastDailyDate;

        await tx
          .update(playerStats)
          .set({
            userId,
            currentStreak: Math.max(
              existingUserStats.currentStreak,
              guestStats.currentStreak,
            ),
            maxStreak: Math.max(
              existingUserStats.maxStreak,
              guestStats.maxStreak,
            ),
            lastDailyDate: latestDaily,
            totalRuns: existingUserStats.totalRuns + guestStats.totalRuns,
            totalScoreAllTime:
              existingUserStats.totalScoreAllTime + guestStats.totalScoreAllTime,
            totalDiscoveries:
              existingUserStats.totalDiscoveries + guestStats.totalDiscoveries,
            bestRunScore: Math.max(
              existingUserStats.bestRunScore,
              guestStats.bestRunScore,
            ),
            unlockedProbesJson: JSON.stringify(merged),
            updatedAt: Date.now(),
          })
          .where(eq(playerStats.sessionId, userStatsKey));
      } else {
        migratedProbes = guestProbes.length;
        await tx.insert(playerStats).values({
          sessionId: userStatsKey,
          userId,
          currentStreak: guestStats.currentStreak,
          maxStreak: guestStats.maxStreak,
          lastDailyDate: guestStats.lastDailyDate,
          totalRuns: guestStats.totalRuns,
          totalScoreAllTime: guestStats.totalScoreAllTime,
          totalDiscoveries: guestStats.totalDiscoveries,
          bestRunScore: guestStats.bestRunScore,
          unlockedProbesJson: guestStats.unlockedProbesJson,
          updatedAt: Date.now(),
        });
      }

      await tx
        .update(playerStats)
        .set({ userId })
        .where(eq(playerStats.sessionId, guestSessionId));
    }
  });

  return { migratedRuns, migratedProbes };
}
