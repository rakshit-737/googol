import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { ensureDbReady, getDb, getLibsqlClient } from "../src/db";
import { ensureV2Schema } from "../src/db/migrate-v2";
import { answerAliases, answers, packs, prompts } from "../src/db/schema";
import { normalizeInput } from "../src/lib/engine/normalize";
import { computePoolPriorFreqs } from "../src/lib/engine/rarity";
import { getOrCreateDailySchedule } from "../src/lib/engine/scheduler";

interface SeedFile {
  generatedAt: string;
  packs: Array<{
    id: string;
    slug: string;
    title: string;
    description: string;
    icon: string;
    scope: string;
    regionCode: string | null;
    isDailyEligible: boolean;
    sortOrder: number;
  }>;
  prompts: Array<{
    id: string;
    packId: string;
    slug: string;
    promptText: string;
    categoryDomain: string;
    categoryType: string;
    contract: Record<string, unknown>;
    wikidataConfig: Record<string, unknown>;
    isDailyEligible: boolean;
    answers: Array<{
      wikidataId: string | null;
      canonicalLabel: string;
      aliases: string[];
      baselinePageviews: number;
      baselineSitelinks: number;
      explanation: string;
      isDecoyOverride: boolean;
    }>;
  }>;
}

async function ensureTables() {
  const client = getLibsqlClient();
  const ddl = [
    `CREATE TABLE IF NOT EXISTS packs (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      icon TEXT NOT NULL,
      scope TEXT NOT NULL,
      region_code TEXT,
      is_daily_eligible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS prompts (
      id TEXT PRIMARY KEY,
      pack_id TEXT NOT NULL REFERENCES packs(id) ON DELETE CASCADE,
      slug TEXT NOT NULL UNIQUE,
      prompt_text TEXT NOT NULL,
      category_domain TEXT NOT NULL,
      category_type TEXT NOT NULL,
      contract_json TEXT NOT NULL,
      wikidata_config_json TEXT NOT NULL,
      total_plays INTEGER NOT NULL DEFAULT 0,
      alpha_weight REAL NOT NULL DEFAULT 40,
      is_daily_eligible INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS answers (
      id TEXT PRIMARY KEY,
      prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
      wikidata_id TEXT,
      canonical_label TEXT NOT NULL,
      normalized_key TEXT NOT NULL,
      aliases_json TEXT NOT NULL DEFAULT '[]',
      baseline_pageviews INTEGER NOT NULL DEFAULT 0,
      baseline_sitelinks INTEGER NOT NULL DEFAULT 0,
      prior_freq REAL NOT NULL DEFAULT 0.001,
      crowd_count INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'seed',
      explanation TEXT,
      is_decoy_override INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS answers_prompt_norm_uidx ON answers(prompt_id, normalized_key)`,
    `CREATE INDEX IF NOT EXISTS answers_prompt_prior_idx ON answers(prompt_id, prior_freq)`,
    `CREATE INDEX IF NOT EXISTS answers_prompt_crowd_idx ON answers(prompt_id, crowd_count)`,
    `CREATE TABLE IF NOT EXISTS answer_aliases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
      answer_id TEXT NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
      normalized_alias TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS answer_aliases_lookup_idx ON answer_aliases(prompt_id, normalized_alias)`,
    `CREATE TABLE IF NOT EXISTS daily_schedules (
      date_utc TEXT PRIMARY KEY,
      day_number INTEGER NOT NULL,
      prompt_ids_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS runs (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      user_id TEXT,
      mode TEXT NOT NULL,
      date_utc TEXT,
      pack_id TEXT,
      timer_seconds INTEGER NOT NULL DEFAULT 35,
      prompt_ids_json TEXT NOT NULL,
      total_score INTEGER NOT NULL DEFAULT 0,
      unassisted INTEGER NOT NULL DEFAULT 1,
      current_index INTEGER NOT NULL DEFAULT 0,
      started_at INTEGER NOT NULL,
      completed_at INTEGER
    )`,
    `CREATE INDEX IF NOT EXISTS runs_session_idx ON runs(session_id)`,
    `CREATE INDEX IF NOT EXISTS runs_user_idx ON runs(user_id)`,
    `CREATE INDEX IF NOT EXISTS runs_daily_idx ON runs(mode, date_utc)`,
    `CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
      prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
      prompt_index INTEGER NOT NULL,
      raw_input TEXT NOT NULL,
      matched_answer_id TEXT REFERENCES answers(id) ON DELETE SET NULL,
      status TEXT NOT NULL,
      tier TEXT NOT NULL,
      points INTEGER NOT NULL DEFAULT 0,
      effective_freq REAL,
      crowd_share REAL,
      was_fuzzy INTEGER NOT NULL DEFAULT 0,
      is_decoy INTEGER NOT NULL DEFAULT 0,
      is_first_discovery INTEGER NOT NULL DEFAULT 0,
      match_reason TEXT NOT NULL,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS submissions_run_idx ON submissions(run_id, prompt_index)`,
    `CREATE INDEX IF NOT EXISTS submissions_prompt_idx ON submissions(prompt_id)`,
    `CREATE TABLE IF NOT EXISTS disputes (
      id TEXT PRIMARY KEY,
      submission_id TEXT REFERENCES submissions(id) ON DELETE SET NULL,
      prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL,
      user_id TEXT,
      raw_input TEXT NOT NULL,
      source_url TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      reviewer_note TEXT,
      resolved_answer_id TEXT,
      created_at INTEGER NOT NULL,
      resolved_at INTEGER
    )`,
    `CREATE INDEX IF NOT EXISTS disputes_session_idx ON disputes(session_id)`,
    `CREATE INDEX IF NOT EXISTS disputes_status_idx ON disputes(status)`,
    `CREATE TABLE IF NOT EXISTS player_stats (
      session_id TEXT PRIMARY KEY,
      user_id TEXT,
      current_streak INTEGER NOT NULL DEFAULT 0,
      max_streak INTEGER NOT NULL DEFAULT 0,
      last_daily_date TEXT,
      total_runs INTEGER NOT NULL DEFAULT 0,
      total_score_all_time INTEGER NOT NULL DEFAULT 0,
      total_discoveries INTEGER NOT NULL DEFAULT 0,
      best_run_score INTEGER NOT NULL DEFAULT 0,
      unlocked_probes_json TEXT NOT NULL DEFAULT '["sputnik-seed"]',
      updated_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS wikidata_cache (
      cache_key TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS attempt_tracker (
      run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
      prompt_index INTEGER NOT NULL,
      attempts_count INTEGER NOT NULL DEFAULT 0,
      wrong_burst_count INTEGER NOT NULL DEFAULT 0,
      last_attempt_at INTEGER NOT NULL DEFAULT 0,
      cooldown_until INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (run_id, prompt_index)
    )`,
  ];

  for (const sql of ddl) {
    await client.execute(sql);
  }
  await ensureV2Schema(client, "seed-script");
  await ensureDbReady();
}

function deterministicId(prefix: string, seed: string): string {
  const hash = crypto.createHash("sha256").update(seed).digest("hex").slice(0, 14);
  return `${prefix}_${hash}`;
}

async function main() {
  const seedPath = path.resolve(process.cwd(), "data/seed/googol_seed.json");
  if (!fs.existsSync(seedPath)) {
    throw new Error(`Seed file not found at ${seedPath}. Run pnpm seed:build first.`);
  }

  const raw = JSON.parse(fs.readFileSync(seedPath, "utf-8")) as SeedFile;
  await ensureTables();
  const db = getDb();

  let insertedPacks = 0;
  let insertedPrompts = 0;
  let insertedAnswers = 0;
  let insertedAliases = 0;

  await db.transaction(async (tx) => {
    for (const pack of raw.packs) {
      await tx
        .insert(packs)
        .values({
          id: pack.id,
          slug: pack.slug,
          title: pack.title,
          description: pack.description,
          icon: pack.icon,
          scope: pack.scope,
          regionCode: pack.regionCode,
          isDailyEligible: pack.isDailyEligible,
          sortOrder: pack.sortOrder,
        })
        .onConflictDoUpdate({
          target: packs.id,
          set: {
            title: pack.title,
            description: pack.description,
            icon: pack.icon,
            scope: pack.scope,
            regionCode: pack.regionCode,
            isDailyEligible: pack.isDailyEligible,
            sortOrder: pack.sortOrder,
          },
        });
      insertedPacks++;
    }

    const now = Date.now();
    for (const prompt of raw.prompts) {
      await tx
        .insert(prompts)
        .values({
          id: prompt.id,
          packId: prompt.packId,
          slug: prompt.slug,
          promptText: prompt.promptText,
          categoryDomain: prompt.categoryDomain,
          categoryType: prompt.categoryType,
          contractJson: JSON.stringify(prompt.contract),
          wikidataConfigJson: JSON.stringify(prompt.wikidataConfig),
          isDailyEligible: prompt.isDailyEligible,
          alphaWeight: 40,
        })
        .onConflictDoUpdate({
          target: prompts.id,
          set: {
            packId: prompt.packId,
            promptText: prompt.promptText,
            categoryDomain: prompt.categoryDomain,
            categoryType: prompt.categoryType,
            contractJson: JSON.stringify(prompt.contract),
            wikidataConfigJson: JSON.stringify(prompt.wikidataConfig),
            isDailyEligible: prompt.isDailyEligible,
          },
        });
      insertedPrompts++;

      const priors = computePoolPriorFreqs(
        prompt.answers.map((a) => ({
          pageviews: a.baselinePageviews,
          sitelinks: a.baselineSitelinks,
        })),
      );

      await tx.delete(answerAliases).where(eq(answerAliases.promptId, prompt.id));

      const seenNormKeys = new Set<string>();
      for (let i = 0; i < prompt.answers.length; i++) {
        const a = prompt.answers[i];
        const normKey = normalizeInput(a.canonicalLabel);
        if (!normKey || seenNormKeys.has(normKey)) continue;
        seenNormKeys.add(normKey);

        const ansId = deterministicId("ans", `${prompt.id}:${normKey}`);
        const priorFreq = priors[i] ?? 0.001;

        await tx
          .insert(answers)
          .values({
            id: ansId,
            promptId: prompt.id,
            wikidataId: a.wikidataId,
            canonicalLabel: a.canonicalLabel,
            normalizedKey: normKey,
            aliasesJson: JSON.stringify(a.aliases),
            baselinePageviews: a.baselinePageviews,
            baselineSitelinks: a.baselineSitelinks,
            priorFreq,
            crowdCount: 0,
            source: "seed",
            explanation: a.explanation || null,
            isDecoyOverride: a.isDecoyOverride,
            createdAt: now,
          })
          .onConflictDoUpdate({
            target: [answers.promptId, answers.normalizedKey],
            set: {
              wikidataId: a.wikidataId,
              canonicalLabel: a.canonicalLabel,
              aliasesJson: JSON.stringify(a.aliases),
              baselinePageviews: a.baselinePageviews,
              baselineSitelinks: a.baselineSitelinks,
              priorFreq,
              explanation: a.explanation || null,
              isDecoyOverride: a.isDecoyOverride,
            },
          });
        insertedAnswers++;
      }

      const allPromptAnswers = await tx
        .select()
        .from(answers)
        .where(eq(answers.promptId, prompt.id))
        .all();

      for (const row of allPromptAnswers) {
        let alList: string[] = [];
        try {
          alList = JSON.parse(row.aliasesJson) as string[];
        } catch {
          alList = [];
        }
        const seenAl = new Set<string>([row.normalizedKey]);
        for (const al of alList) {
          const alNorm = normalizeInput(al);
          if (!alNorm || seenAl.has(alNorm)) continue;
          seenAl.add(alNorm);
          await tx.insert(answerAliases).values({
            promptId: prompt.id,
            answerId: row.id,
            normalizedAlias: alNorm,
          });
          insertedAliases++;
        }
      }
    }
  });

  const daily = await getOrCreateDailySchedule();
  console.log(
    `Seeded ${insertedPacks} packs, ${insertedPrompts} prompts, ${insertedAnswers} answers, ${insertedAliases} aliases. Daily #${daily.dayNumber} (${daily.dateUtc}) ready.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
