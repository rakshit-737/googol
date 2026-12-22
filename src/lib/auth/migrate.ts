import { eq } from "drizzle-orm";
import { getDb, getSqlite } from "@/db";
import { disputes, playerStats, runs } from "@/db/schema";

/**
 * Safely merges an anonymous guest session's runs, disputes, streaks,
 * discoveries, and unlocked probes into a newly registered or logged-in account.
 */
export function mergeGuestIntoUser(
  guestSessionId: string | null,
  userId: string,
): { migratedRuns: number; migratedProbes: number } {
  if (!guestSessionId) return { migratedRuns: 0, migratedProbes: 0 };

  const db = getDb();
  const sqlite = getSqlite();
  let migratedRuns = 0;
  let migratedProbes = 0;

  const tx = sqlite.transaction(() => {
    const guestRuns = db
      .select()
      .from(runs)
      .where(eq(runs.sessionId, guestSessionId))
      .all();

    const unlinkedGuestRuns = guestRuns.filter((r) => !r.userId);
    for (const r of unlinkedGuestRuns) {
      db.update(runs)
        .set({ userId })
        .where(eq(runs.id, r.id))
        .run();
      migratedRuns++;
    }

    const guestDisputes = db
      .select()
      .from(disputes)
      .where(eq(disputes.sessionId, guestSessionId))
      .all();
    for (const d of guestDisputes) {
      if (!d.userId) {
        db.update(disputes)
          .set({ userId })
          .where(eq(disputes.id, d.id))
          .run();
      }
    }

    const guestStats = db
      .select()
      .from(playerStats)
      .where(eq(playerStats.sessionId, guestSessionId))
      .get();

    const userStatsKey = `user:${userId}`;
    const existingUserStats = db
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

        db.update(playerStats)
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
          .where(eq(playerStats.sessionId, userStatsKey))
          .run();
      } else {
        migratedProbes = guestProbes.length;
        db.insert(playerStats)
          .values({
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
          })
          .run();
      }

      db.update(playerStats)
        .set({ userId })
        .where(eq(playerStats.sessionId, guestSessionId))
        .run();
    }
  });
  tx();

  return { migratedRuns, migratedProbes };
}
