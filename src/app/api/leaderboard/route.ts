import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDbReady, getDb } from "@/db";
import { playerStats, runs, users } from "@/db/schema";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { getCosmicZone, scoreToDistanceExponent } from "@/lib/engine/rarity";
import { getDayNumber, getTodayUtc } from "@/lib/engine/scheduler";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const board = url.searchParams.get("board") || "daily"; // daily | best | streak | discoveries
    const unassistedOnly = url.searchParams.get("unassisted") === "true";
    const dateUtc = getTodayUtc();
    const dayNumber = getDayNumber(dateUtc);

    await ensureDbReady();
    const db = getDb();
    const auth = await getAuthenticatedUser();
    const currentUserId = auth?.user.id ?? null;

    const allUsers = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        avatarProbeId: users.avatarProbeId,
        countryCode: users.countryCode,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(users)
      .all();
    const userMap = new Map(allUsers.map((u) => [u.id, u]));

    if (board === "daily") {
      const completed = (
        await db
          .select()
          .from(runs)
          .where(eq(runs.mode, "daily"))
          .all()
      )
        .filter((r) => r.completedAt && r.dateUtc === dateUtc)
        .filter((r) => (!unassistedOnly ? true : r.unassisted));

      // Keep each user/guest's highest score for the day
      const bestByKey = new Map<string, typeof completed[number]>();
      for (const r of completed) {
        const key = r.userId ? `u:${r.userId}` : `g:${r.sessionId}`;
        const prev = bestByKey.get(key);
        if (!prev || r.totalScore > prev.totalScore) bestByKey.set(key, r);
      }

      const rows = Array.from(bestByKey.values())
        .sort((a, b) => b.totalScore - a.totalScore || (a.completedAt ?? 0) - (b.completedAt ?? 0))
        .slice(0, 50)
        .map((r, i) => {
          const u = r.userId ? userMap.get(r.userId) : undefined;
          return {
            rank: i + 1,
            displayName: u?.displayName ?? `Guest-${r.sessionId.slice(-4).toUpperCase()}`,
            avatarProbeId: u?.avatarProbeId ?? "sputnik-seed",
            countryCode: u?.countryCode ?? null,
            verified: Boolean(u?.emailVerifiedAt),
            isAccount: Boolean(u),
            isMe: Boolean(currentUserId && r.userId === currentUserId),
            value: r.totalScore,
            valueLabel: `${r.totalScore}/700`,
            secondary: `${getCosmicZone(r.totalScore).label} (10^${scoreToDistanceExponent(r.totalScore)})`,
            unassisted: r.unassisted,
          };
        });

      return NextResponse.json({ board, dayNumber, dateUtc, rows });
    }

    const statsRows = await db.select().from(playerStats).all();
    const sorted = statsRows
      .filter((s) => s.totalRuns > 0)
      .sort((a, b) => {
        if (board === "streak") return b.maxStreak - a.maxStreak || b.currentStreak - a.currentStreak;
        if (board === "discoveries") return b.totalDiscoveries - a.totalDiscoveries || b.bestRunScore - a.bestRunScore;
        return b.bestRunScore - a.bestRunScore || b.totalScoreAllTime - a.totalScoreAllTime;
      })
      .slice(0, 50);

    const rows = sorted.map((s, i) => {
      const u = s.userId ? userMap.get(s.userId) : undefined;
      const val =
        board === "streak"
          ? s.maxStreak
          : board === "discoveries"
            ? s.totalDiscoveries
            : s.bestRunScore;
      const valueLabel =
        board === "streak"
          ? `${s.maxStreak}d`
          : board === "discoveries"
            ? `${s.totalDiscoveries}`
            : `${s.bestRunScore}/700`;
      const secondary =
        board === "streak"
          ? `Current: ${s.currentStreak}d`
          : board === "discoveries"
            ? `${s.totalRuns} runs`
            : `${getCosmicZone(s.bestRunScore).label}`;
      return {
        rank: i + 1,
        displayName: u?.displayName ?? `Guest-${s.sessionId.slice(-4).toUpperCase()}`,
        avatarProbeId: u?.avatarProbeId ?? "sputnik-seed",
        countryCode: u?.countryCode ?? null,
        verified: Boolean(u?.emailVerifiedAt),
        isAccount: Boolean(u),
        isMe: Boolean(currentUserId && s.userId === currentUserId),
        value: val,
        valueLabel,
        secondary,
        unassisted: false,
      };
    });

    return NextResponse.json({ board, dayNumber, dateUtc, rows });
  } catch (err) {
    console.error("GET /api/leaderboard error:", err);
    return NextResponse.json({ error: "Failed to load leaderboard." }, { status: 500 });
  }
}
