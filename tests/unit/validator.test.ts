import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, getSqlite } from "@/db";
import { answerAliases, answers, packs, prompts } from "@/db/schema";
import { normalizeInput } from "@/lib/engine/normalize";
import { validateGuess } from "@/lib/engine/validator";

let tempDbPath = "";

beforeAll(() => {
  tempDbPath = path.join(os.tmpdir(), `googol-test-${Date.now()}.db`);
  process.env.DATABASE_URL = `file:${tempDbPath}`;
  process.env.ENABLE_LIVE_WIKIDATA = "false";

  const sqlite = getSqlite();
  sqlite.exec(`
    CREATE TABLE packs (
      id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
      description TEXT NOT NULL, icon TEXT NOT NULL, scope TEXT NOT NULL,
      region_code TEXT, is_daily_eligible INTEGER NOT NULL DEFAULT 1, sort_order INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE prompts (
      id TEXT PRIMARY KEY, pack_id TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
      prompt_text TEXT NOT NULL, category_domain TEXT NOT NULL, category_type TEXT NOT NULL,
      contract_json TEXT NOT NULL, wikidata_config_json TEXT NOT NULL,
      total_plays INTEGER NOT NULL DEFAULT 0, alpha_weight REAL NOT NULL DEFAULT 40,
      is_daily_eligible INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE answers (
      id TEXT PRIMARY KEY, prompt_id TEXT NOT NULL, wikidata_id TEXT,
      canonical_label TEXT NOT NULL, normalized_key TEXT NOT NULL,
      aliases_json TEXT NOT NULL DEFAULT '[]', baseline_pageviews INTEGER NOT NULL DEFAULT 0,
      baseline_sitelinks INTEGER NOT NULL DEFAULT 0, prior_freq REAL NOT NULL DEFAULT 0.001,
      crowd_count INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL DEFAULT 'seed',
      explanation TEXT, is_decoy_override INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
    );
    CREATE TABLE answer_aliases (
      id INTEGER PRIMARY KEY AUTOINCREMENT, prompt_id TEXT NOT NULL,
      answer_id TEXT NOT NULL, normalized_alias TEXT NOT NULL
    );
  `);

  const db = getDb();
  db.insert(packs)
    .values({
      id: "pack-t",
      slug: "test-pack",
      title: "Test Pack",
      description: "Test",
      icon: "globe",
      scope: "global",
      isDailyEligible: true,
      sortOrder: 1,
    })
    .run();

  db.insert(prompts)
    .values({
      id: "p-test",
      packId: "pack-t",
      slug: "test-mammals",
      promptText: "Name a wild mammal",
      categoryDomain: "Nature",
      categoryType: "taxon",
      contractJson: JSON.stringify({
        accepts: "Wild mammals",
        granularity: "Species or group",
        scope: "Global",
        exclusions: "No birds",
        examples: ["Lion"],
      }),
      wikidataConfigJson: JSON.stringify({
        allowedClasses: ["Q7377"],
        constraintHint: "Must be a mammal.",
      }),
      totalPlays: 50,
      alphaWeight: 40,
      isDailyEligible: true,
    })
    .run();

  const items = [
    {
      id: "a-plat",
      label: "Platypus",
      aliases: ["duckbill", "watermole"],
      prior: 0.02,
      decoy: true,
    },
    {
      id: "a-sao",
      label: "São Tomé shrew",
      aliases: ["Crocidura thomensis"],
      prior: 0.0004,
      decoy: false,
    },
    {
      id: "a-gir",
      label: "Giraffe",
      aliases: [],
      prior: 0.08,
      decoy: false,
    },
  ];

  for (const item of items) {
    db.insert(answers)
      .values({
        id: item.id,
        promptId: "p-test",
        wikidataId: "Q1",
        canonicalLabel: item.label,
        normalizedKey: normalizeInput(item.label),
        aliasesJson: JSON.stringify(item.aliases),
        baselinePageviews: 1000,
        baselineSitelinks: 10,
        priorFreq: item.prior,
        crowdCount: 0,
        source: "seed",
        isDecoyOverride: item.decoy,
        createdAt: Date.now(),
      })
      .run();

    for (const al of item.aliases) {
      db.insert(answerAliases)
        .values({
          promptId: "p-test",
          answerId: item.id,
          normalizedAlias: normalizeInput(al),
        })
        .run();
    }
  }
});

afterAll(() => {
  try {
    getSqlite().close();
    if (tempDbPath && fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  } catch {
    // ignore cleanup error
  }
});

describe("Tier 1 Hybrid Validator integration", () => {
  const promptLike = {
    id: "p-test",
    promptText: "Name a wild mammal",
    contractJson: "{}",
    wikidataConfigJson: JSON.stringify({
      allowedClasses: ["Q7377"],
      constraintHint: "Must be a mammal.",
    }),
    totalPlays: 50,
    alphaWeight: 40,
  };

  it("matches leading articles, aliases, diacritics, plurals, and typos", async () => {
    const r1 = await validateGuess(promptLike, "The Platypus");
    expect(r1.accepted).toBe(true);
    if (r1.accepted) expect(r1.answer.canonicalLabel).toBe("Platypus");

    const r2 = await validateGuess(promptLike, "duckbill");
    expect(r2.accepted).toBe(true);
    if (r2.accepted) expect(r2.answer.canonicalLabel).toBe("Platypus");

    const r3 = await validateGuess(promptLike, "sao tome shrew");
    expect(r3.accepted).toBe(true);
    if (r3.accepted) expect(r3.answer.id).toBe("a-sao");

    const r4 = await validateGuess(promptLike, "giraffes");
    expect(r4.accepted).toBe(true);
    if (r4.accepted) expect(r4.answer.id).toBe("a-gir");

    const r5 = await validateGuess(promptLike, "platipus");
    expect(r5.accepted).toBe(true);
    if (r5.accepted) {
      expect(r5.answer.canonicalLabel).toBe("Platypus");
      expect(r5.answer.wasFuzzy).toBe(true);
    }
  });

  it("rejects unknown answers cleanly with dispute option", async () => {
    const bad = await validateGuess(promptLike, "zorblaxian moonbat");
    expect(bad.accepted).toBe(false);
    if (!bad.accepted) {
      expect(bad.canDispute).toBe(true);
      expect(bad.reason).toContain("Challenge with Source");
    }
  });
});
