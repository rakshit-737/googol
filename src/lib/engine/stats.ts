import { eq } from "drizzle-orm";
import { ensureDbReady, getDb } from "@/db";
import { playerStats } from "@/db/schema";
import { TIERS } from "@/lib/engine/constants";
import { getCosmicZone, scoreToDistanceExponent } from "@/lib/engine/rarity";
import type { TierId } from "@/lib/types";

export function previousUtcDate(dateUtc: string): string {
  const d = new Date(`${dateUtc}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function evaluateProbeUnlocks(params: {
  existing: string[];
  totalRuns: number;
  currentStreak: number;
  bestRunScore: number;
  totalDiscoveries: number;
  hitGoogol: boolean;
}): string[] {
  const set = new Set<string>(["sputnik-seed", ...params.existing]);
  if (params.totalRuns >= 1 || params.bestRunScore >= 300) {
    set.add("voyager-spark");
  }
  if (params.currentStreak >= 3) {
    set.add("cassini-halo");
  }
  if (params.hitGoogol) {
    set.add("jwst-prism");
  }
  if (params.currentStreak >= 7) {
    set.add("event-horizon");
  }
  if (params.bestRunScore >= 600 || params.totalDiscoveries >= 5) {
    set.add("googolplex");
  }
  return Array.from(set);
}

export async function updatePlayerStatsOnRunComplete(params: {
  sessionId: string;
  mode: string;
  dateUtc: string | null;
  totalScore: number;
  discoveriesCount: number;
  hitGoogol: boolean;
}): Promise<string[]> {
  await ensureDbReady();
  const db = getDb();
  const now = Date.now();
  const existing = await db
    .select()
    .from(playerStats)
    .where(eq(playerStats.sessionId, params.sessionId))
    .get();

  const prevProbes: string[] = existing
    ? (JSON.parse(existing.unlockedProbesJson) as string[])
    : ["sputnik-seed"];

  let currentStreak = existing?.currentStreak ?? 0;
  let maxStreak = existing?.maxStreak ?? 0;
  let lastDailyDate = existing?.lastDailyDate ?? null;

  if (params.mode === "daily" && params.dateUtc) {
    if (lastDailyDate === params.dateUtc) {
      // already counted today
    } else if (lastDailyDate === previousUtcDate(params.dateUtc)) {
      currentStreak += 1;
      lastDailyDate = params.dateUtc;
    } else {
      currentStreak = 1;
      lastDailyDate = params.dateUtc;
    }
    maxStreak = Math.max(maxStreak, currentStreak);
  }

  const totalRuns = (existing?.totalRuns ?? 0) + 1;
  const totalScoreAllTime =
    (existing?.totalScoreAllTime ?? 0) + params.totalScore;
  const totalDiscoveries =
    (existing?.totalDiscoveries ?? 0) + params.discoveriesCount;
  const bestRunScore = Math.max(existing?.bestRunScore ?? 0, params.totalScore);

  const unlocked = evaluateProbeUnlocks({
    existing: prevProbes,
    totalRuns,
    currentStreak,
    bestRunScore,
    totalDiscoveries,
    hitGoogol: params.hitGoogol,
  });

  const newlyUnlocked = unlocked.filter((p) => !prevProbes.includes(p));

  if (existing) {
    await db
      .update(playerStats)
      .set({
        currentStreak,
        maxStreak,
        lastDailyDate,
        totalRuns,
        totalScoreAllTime,
        totalDiscoveries,
        bestRunScore,
        unlockedProbesJson: JSON.stringify(unlocked),
        updatedAt: now,
      })
      .where(eq(playerStats.sessionId, params.sessionId));
  } else {
    await db.insert(playerStats).values({
      sessionId: params.sessionId,
      currentStreak,
      maxStreak,
      lastDailyDate,
      totalRuns,
      totalScoreAllTime,
      totalDiscoveries,
      bestRunScore,
      unlockedProbesJson: JSON.stringify(unlocked),
      updatedAt: now,
    });
  }

  return newlyUnlocked;
}

export function buildShareText(params: {
  dayNumber?: number | null;
  mode: string;
  totalScore: number;
  unassisted: boolean;
  tiers: TierId[];
  streak?: number;
}): string {
  const header =
    params.mode === "daily" && params.dayNumber
      ? `GOOGOL #${params.dayNumber}`
      : `GOOGOL (${params.mode.toUpperCase()})`;
  const exp = scoreToDistanceExponent(params.totalScore);
  const zone = getCosmicZone(params.totalScore);
  const emojis = params.tiers.map((t) => TIERS[t].emoji).join("");
  const verified = params.unassisted ? " · ✓ Unassisted" : "";
  const streakLine =
    params.streak && params.streak > 1 ? ` · 🔥 ${params.streak}d` : "";

  return [
    `${header} — ${params.totalScore}/700 (10^${exp})${verified}`,
    `${emojis}`,
    `${zone.label}${streakLine}`,
    `Zero ads. Free Unlimited. Verified rarity.`,
  ].join("\n");
}
