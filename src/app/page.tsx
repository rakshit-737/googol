import { and, eq } from "drizzle-orm";
import { ensureDbReady, getDb } from "@/db";
import { answers, packs, playerStats, prompts, runs } from "@/db/schema";
import { getDayNumber, getTodayUtc } from "@/lib/engine/scheduler";
import { getSessionId } from "@/lib/session";
import { LaunchHub } from "@/components/LaunchHub";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const dateUtc = getTodayUtc();
  const dayNumber = getDayNumber(dateUtc);

  let promptCount = 0;
  let answerCount = 0;
  let packCount = 0;
  let currentStreak = 0;
  let bestRunScore = 0;
  let totalDiscoveries = 0;
  let todayDailyDone = false;
  let todayDailyRunId: string | null = null;

  try {
    await ensureDbReady();
    const db = getDb();
    promptCount = (await db.select({ id: prompts.id }).from(prompts).all()).length;
    answerCount = (await db.select({ id: answers.id }).from(answers).all()).length;
    packCount = (await db.select({ id: packs.id }).from(packs).all()).length;

    const sessionId = await getSessionId();
    if (sessionId) {
      const stats = await db
        .select()
        .from(playerStats)
        .where(eq(playerStats.sessionId, sessionId))
        .get();
      if (stats) {
        currentStreak = stats.currentStreak;
        bestRunScore = stats.bestRunScore;
        totalDiscoveries = stats.totalDiscoveries;
      }
      const dailyRun = await db
        .select()
        .from(runs)
        .where(
          and(
            eq(runs.sessionId, sessionId),
            eq(runs.mode, "daily"),
            eq(runs.dateUtc, dateUtc),
          ),
        )
        .get();
      if (dailyRun && dailyRun.completedAt) {
        todayDailyDone = true;
        todayDailyRunId = dailyRun.id;
      }
    }
  } catch {
    // Graceful fallback before DB seed
  }

  return (
    <LaunchHub
      dayNumber={dayNumber}
      dateUtc={dateUtc}
      promptCount={promptCount}
      answerCount={answerCount}
      packCount={packCount}
      currentStreak={currentStreak}
      bestRunScore={bestRunScore}
      totalDiscoveries={totalDiscoveries}
      todayDailyDone={todayDailyDone}
      todayDailyRunId={todayDailyRunId}
    />
  );
}
