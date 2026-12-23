/**
 * Fast, non-destructive seed sync to Turso (LibSQL) or local SQLite.
 * Uses chunked batch upserts (ON CONFLICT DO UPDATE) so live users, runs,
 * submissions, crowd counts, rooms, and disputes are NEVER deleted.
 *
 * Usage:
 *   TURSO_DATABASE_URL=libsql://... TURSO_AUTH_TOKEN=... pnpm exec tsx scripts/sync_seed_to_turso.ts
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type InStatement } from "@libsql/client";
import { ensureV2Schema } from "../src/db/migrate-v2";
import { normalizeInput } from "../src/lib/engine/normalize";
import { computePoolPriorFreqs } from "../src/lib/engine/rarity";

interface SeedFile {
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

function deterministicId(prefix: string, seed: string): string {
  const hash = crypto.createHash("sha256").update(seed).digest("hex").slice(0, 14);
  return `${prefix}_${hash}`;
}

async function flushBatches(
  client: ReturnType<typeof createClient>,
  stmts: InStatement[],
  batchSize = 100,
) {
  for (let i = 0; i < stmts.length; i += batchSize) {
    await client.batch(stmts.slice(i, i + batchSize), "write");
  }
}

async function main() {
  const url = process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || "file:./data/googol.db";
  const isRemote = url.startsWith("libsql:") || url.startsWith("https:") || url.startsWith("http:");
  const client = createClient({
    url,
    authToken: isRemote ? process.env.TURSO_AUTH_TOKEN || undefined : undefined,
  });

  const seedPath = path.resolve(process.cwd(), "data/seed/googol_seed.json");
  const raw = JSON.parse(fs.readFileSync(seedPath, "utf-8")) as SeedFile;

  await ensureV2Schema(client, `sync-${url}`);

  // 1. Upsert packs
  const packStmts: InStatement[] = raw.packs.map((pk) => ({
    sql: `INSERT INTO packs (id, slug, title, description, icon, scope, region_code, is_daily_eligible, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            description = excluded.description,
            icon = excluded.icon,
            scope = excluded.scope,
            region_code = excluded.region_code,
            is_daily_eligible = excluded.is_daily_eligible,
            sort_order = excluded.sort_order`,
    args: [
      pk.id,
      pk.slug,
      pk.title,
      pk.description,
      pk.icon,
      pk.scope,
      pk.regionCode,
      pk.isDailyEligible ? 1 : 0,
      pk.sortOrder,
    ],
  }));
  await flushBatches(client, packStmts);
  console.log(`Synced ${packStmts.length} packs.`);

  // 2. Upsert prompts
  const promptStmts: InStatement[] = raw.prompts.map((pr) => ({
    sql: `INSERT INTO prompts (id, pack_id, slug, prompt_text, category_domain, category_type, contract_json, wikidata_config_json, is_daily_eligible, alpha_weight)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 40)
          ON CONFLICT(id) DO UPDATE SET
            pack_id = excluded.pack_id,
            prompt_text = excluded.prompt_text,
            category_domain = excluded.category_domain,
            category_type = excluded.category_type,
            contract_json = excluded.contract_json,
            wikidata_config_json = excluded.wikidata_config_json,
            is_daily_eligible = excluded.is_daily_eligible`,
    args: [
      pr.id,
      pr.packId,
      pr.slug,
      pr.promptText,
      pr.categoryDomain,
      pr.categoryType,
      JSON.stringify(pr.contract),
      JSON.stringify(pr.wikidataConfig),
      pr.isDailyEligible ? 1 : 0,
    ],
  }));
  await flushBatches(client, promptStmts);
  console.log(`Synced ${promptStmts.length} prompts.`);

  // 3. Upsert answers (preserving live crowd_count!) & collect alias rows
  const now = Date.now();
  const existingRes = await client.execute("SELECT id, prompt_id, normalized_key FROM answers");
  const existingIdMap = new Map<string, string>();
  for (const r of existingRes.rows) {
    existingIdMap.set(`${r.prompt_id}::${r.normalized_key}`, String(r.id));
  }

  const answerStmts: InStatement[] = [];
  const aliasStmts: InStatement[] = [];
  let totalAnswers = 0;

  for (const pr of raw.prompts) {
    const priors = computePoolPriorFreqs(
      pr.answers.map((a) => ({
        pageviews: a.baselinePageviews,
        sitelinks: a.baselineSitelinks,
      })),
    );
    const seenNormKeys = new Set<string>();
    const promptAnswerList: Array<{ id: string; normKey: string; aliases: string[] }> = [];

    for (let i = 0; i < pr.answers.length; i++) {
      const a = pr.answers[i];
      const normKey = normalizeInput(a.canonicalLabel);
      if (!normKey || seenNormKeys.has(normKey)) continue;
      seenNormKeys.add(normKey);

      const lookupKey = `${pr.id}::${normKey}`;
      const ansId = existingIdMap.get(lookupKey) ?? deterministicId("ans", `${pr.id}:${normKey}`);
      const priorFreq = priors[i] ?? 0.001;

      answerStmts.push({
        sql: `INSERT INTO answers (id, prompt_id, wikidata_id, canonical_label, normalized_key, aliases_json, baseline_pageviews, baseline_sitelinks, prior_freq, crowd_count, source, explanation, is_decoy_override, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'seed', ?, ?, ?)
              ON CONFLICT(prompt_id, normalized_key) DO UPDATE SET
                wikidata_id = excluded.wikidata_id,
                canonical_label = excluded.canonical_label,
                aliases_json = excluded.aliases_json,
                baseline_pageviews = excluded.baseline_pageviews,
                baseline_sitelinks = excluded.baseline_sitelinks,
                prior_freq = excluded.prior_freq,
                explanation = excluded.explanation,
                is_decoy_override = excluded.is_decoy_override`,
        args: [
          ansId,
          pr.id,
          a.wikidataId,
          a.canonicalLabel,
          normKey,
          JSON.stringify(a.aliases),
          a.baselinePageviews,
          a.baselineSitelinks,
          priorFreq,
          a.explanation || null,
          a.isDecoyOverride ? 1 : 0,
          now,
        ],
      });
      promptAnswerList.push({ id: ansId, normKey, aliases: a.aliases });
      totalAnswers++;
    }

    // Only rebuild alias index rows for prompts cleanly via DELETE + INSERT
    aliasStmts.push({
      sql: "DELETE FROM answer_aliases WHERE prompt_id = ?",
      args: [pr.id],
    });
    for (const row of promptAnswerList) {
      const seenAl = new Set<string>([row.normKey]);
      for (const al of row.aliases) {
        const alNorm = normalizeInput(al);
        if (!alNorm || seenAl.has(alNorm)) continue;
        seenAl.add(alNorm);
        aliasStmts.push({
          sql: "INSERT INTO answer_aliases (prompt_id, answer_id, normalized_alias) VALUES (?, ?, ?)",
          args: [pr.id, row.id, alNorm],
        });
      }
    }
  }

  console.log(`Upserting ${answerStmts.length} answers in batches of 150...`);
  await flushBatches(client, answerStmts, 150);
  console.log(`Refreshing ${aliasStmts.length} alias index statements in batches of 200...`);
  await flushBatches(client, aliasStmts, 200);

  const [pkC, prC, ansC, alC] = await Promise.all([
    client.execute("SELECT COUNT(*) AS c FROM packs"),
    client.execute("SELECT COUNT(*) AS c FROM prompts"),
    client.execute("SELECT COUNT(*) AS c FROM answers"),
    client.execute("SELECT COUNT(*) AS c FROM answer_aliases"),
  ]);
  console.log(
    `SYNC COMPLETE -> packs: ${pkC.rows[0].c}, prompts: ${prC.rows[0].c}, answers: ${ansC.rows[0].c}, aliases: ${alC.rows[0].c} (upserted ${totalAnswers}).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
