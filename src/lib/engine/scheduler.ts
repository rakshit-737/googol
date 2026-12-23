import { eq } from "drizzle-orm";
import { ensureDbReady, getDb } from "@/db";
import { dailySchedules, prompts } from "@/db/schema";
import { DAILY_EPOCH_UTC, RUN_PROMPT_COUNT } from "@/lib/engine/constants";

export function getTodayUtc(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getDayNumber(dateUtc: string): number {
  const epochMs = Date.parse(`${DAILY_EPOCH_UTC}T00:00:00Z`);
  const targetMs = Date.parse(`${dateUtc}T00:00:00Z`);
  const diffDays = Math.floor((targetMs - epochMs) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Picks 7 diverse prompts (one per distinct domain where possible)
 * deterministically for a given UTC date, avoiding recent days' prompts.
 */
export async function getOrCreateDailySchedule(dateUtc = getTodayUtc()): Promise<{
  dateUtc: string;
  dayNumber: number;
  promptIds: string[];
}> {
  await ensureDbReady();
  const db = getDb();
  const existing = await db
    .select()
    .from(dailySchedules)
    .where(eq(dailySchedules.dateUtc, dateUtc))
    .get();

  if (existing) {
    return {
      dateUtc: existing.dateUtc,
      dayNumber: existing.dayNumber,
      promptIds: JSON.parse(existing.promptIdsJson) as string[],
    };
  }

  const eligible = await db
    .select()
    .from(prompts)
    .where(eq(prompts.isDailyEligible, true))
    .all();

  if (eligible.length === 0) {
    throw new Error("No daily-eligible prompts seeded in the database.");
  }

  // Group by category domain for guaranteed daily diversity
  const byDomain = new Map<string, typeof eligible>();
  for (const p of eligible) {
    const arr = byDomain.get(p.categoryDomain) ?? [];
    arr.push(p);
    byDomain.set(p.categoryDomain, arr);
  }

  const rand = seededRandom(hashString(`googol-daily-${dateUtc}`));
  const domains = Array.from(byDomain.keys()).sort();
  for (let i = domains.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [domains[i], domains[j]] = [domains[j], domains[i]];
  }

  // Avoid prompts from the previous 14 scheduled days when pool permits
  const recentRows = await db.select().from(dailySchedules).all();
  const recentIds = new Set<string>();
  recentRows
    .filter((r) => r.dateUtc < dateUtc)
    .sort((a, b) => (a.dateUtc > b.dateUtc ? -1 : 1))
    .slice(0, 7)
    .forEach((r) => {
      try {
        (JSON.parse(r.promptIdsJson) as string[]).forEach((id) =>
          recentIds.add(id),
        );
      } catch {
        // ignore bad row
      }
    });

  const selected: string[] = [];
  const usedIds = new Set<string>();

  for (const domain of domains) {
    if (selected.length >= RUN_PROMPT_COUNT) break;
    const pool = (byDomain.get(domain) ?? []).slice();
    pool.sort((a, b) => a.slug.localeCompare(b.slug));
    const fresh = pool.filter((p) => !recentIds.has(p.id) && !usedIds.has(p.id));
    const candidates = fresh.length > 0 ? fresh : pool.filter((p) => !usedIds.has(p.id));
    if (candidates.length === 0) continue;
    const pick = candidates[Math.floor(rand() * candidates.length)];
    selected.push(pick.id);
    usedIds.add(pick.id);
  }

  // Fill remainder if fewer than 7 domains
  if (selected.length < RUN_PROMPT_COUNT) {
    const remaining = eligible.filter((p) => !usedIds.has(p.id));
    for (let i = remaining.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
    }
    for (const p of remaining) {
      if (selected.length >= RUN_PROMPT_COUNT) break;
      selected.push(p.id);
    }
  }

  const dayNumber = getDayNumber(dateUtc);
  await db
    .insert(dailySchedules)
    .values({
      dateUtc,
      dayNumber,
      promptIdsJson: JSON.stringify(selected),
      createdAt: Date.now(),
    })
    .onConflictDoNothing();

  return { dateUtc, dayNumber, promptIds: selected };
}

export async function pickUnlimitedPromptIds(
  excludePromptIds: Set<string>,
  packId?: string | null,
): Promise<string[]> {
  await ensureDbReady();
  const db = getDb();
  const pool = packId
    ? await db.select().from(prompts).where(eq(prompts.packId, packId)).all()
    : await db.select().from(prompts).all();

  if (pool.length === 0) return [];

  const shuffle = <T,>(arr: T[]) => {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const fresh = shuffle(pool.filter((p) => !excludePromptIds.has(p.id)));
  const seen = shuffle(pool.filter((p) => excludePromptIds.has(p.id)));

  // Balance domains first from fresh pool
  const chosen: string[] = [];
  const usedDomains = new Set<string>();
  const usedIds = new Set<string>();

  for (const p of [...fresh, ...seen]) {
    if (chosen.length >= RUN_PROMPT_COUNT) break;
    if (!usedDomains.has(p.categoryDomain) && !usedIds.has(p.id)) {
      chosen.push(p.id);
      usedDomains.add(p.categoryDomain);
      usedIds.add(p.id);
    }
  }
  for (const p of [...fresh, ...seen]) {
    if (chosen.length >= RUN_PROMPT_COUNT) break;
    if (!usedIds.has(p.id)) {
      chosen.push(p.id);
      usedIds.add(p.id);
    }
  }

  return chosen;
}
