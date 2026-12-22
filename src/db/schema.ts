import {
  sqliteTable,
  text,
  integer,
  real,
  uniqueIndex,
  index,
  primaryKey,
} from "drizzle-orm/sqlite-core";

export const packs = sqliteTable("packs", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  icon: text("icon").notNull(),
  scope: text("scope").notNull(), // global | regional | themed
  regionCode: text("region_code"),
  isDailyEligible: integer("is_daily_eligible", { mode: "boolean" })
    .notNull()
    .default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const prompts = sqliteTable("prompts", {
  id: text("id").primaryKey(),
  packId: text("pack_id")
    .notNull()
    .references(() => packs.id, { onDelete: "cascade" }),
  slug: text("slug").notNull().unique(),
  promptText: text("prompt_text").notNull(),
  categoryDomain: text("category_domain").notNull(),
  categoryType: text("category_type").notNull(),
  contractJson: text("contract_json").notNull(),
  wikidataConfigJson: text("wikidata_config_json").notNull(),
  totalPlays: integer("total_plays").notNull().default(0),
  alphaWeight: real("alpha_weight").notNull().default(40),
  isDailyEligible: integer("is_daily_eligible", { mode: "boolean" })
    .notNull()
    .default(true),
});

export const answers = sqliteTable(
  "answers",
  {
    id: text("id").primaryKey(),
    promptId: text("prompt_id")
      .notNull()
      .references(() => prompts.id, { onDelete: "cascade" }),
    wikidataId: text("wikidata_id"),
    canonicalLabel: text("canonical_label").notNull(),
    normalizedKey: text("normalized_key").notNull(),
    aliasesJson: text("aliases_json").notNull().default("[]"),
    baselinePageviews: integer("baseline_pageviews").notNull().default(0),
    baselineSitelinks: integer("baseline_sitelinks").notNull().default(0),
    priorFreq: real("prior_freq").notNull().default(0.001),
    crowdCount: integer("crowd_count").notNull().default(0),
    source: text("source").notNull().default("seed"), // seed | live_wikidata | dispute_approved
    explanation: text("explanation"),
    isDecoyOverride: integer("is_decoy_override", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("answers_prompt_norm_uidx").on(
      table.promptId,
      table.normalizedKey,
    ),
    index("answers_prompt_prior_idx").on(table.promptId, table.priorFreq),
    index("answers_prompt_crowd_idx").on(table.promptId, table.crowdCount),
  ],
);

export const answerAliases = sqliteTable(
  "answer_aliases",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    promptId: text("prompt_id")
      .notNull()
      .references(() => prompts.id, { onDelete: "cascade" }),
    answerId: text("answer_id")
      .notNull()
      .references(() => answers.id, { onDelete: "cascade" }),
    normalizedAlias: text("normalized_alias").notNull(),
  },
  (table) => [
    index("answer_aliases_lookup_idx").on(
      table.promptId,
      table.normalizedAlias,
    ),
  ],
);

export const dailySchedules = sqliteTable("daily_schedules", {
  dateUtc: text("date_utc").primaryKey(),
  dayNumber: integer("day_number").notNull(),
  promptIdsJson: text("prompt_ids_json").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const runs = sqliteTable(
  "runs",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    mode: text("mode").notNull(), // daily | unlimited | practice | pack
    dateUtc: text("date_utc"),
    packId: text("pack_id"),
    timerSeconds: integer("timer_seconds").notNull().default(35),
    promptIdsJson: text("prompt_ids_json").notNull(),
    totalScore: integer("total_score").notNull().default(0),
    unassisted: integer("unassisted", { mode: "boolean" })
      .notNull()
      .default(true),
    currentIndex: integer("current_index").notNull().default(0),
    startedAt: integer("started_at").notNull(),
    completedAt: integer("completed_at"),
  },
  (table) => [
    index("runs_session_idx").on(table.sessionId),
    index("runs_daily_idx").on(table.mode, table.dateUtc),
  ],
);

export const submissions = sqliteTable(
  "submissions",
  {
    id: text("id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    promptId: text("prompt_id")
      .notNull()
      .references(() => prompts.id, { onDelete: "cascade" }),
    promptIndex: integer("prompt_index").notNull(),
    rawInput: text("raw_input").notNull(),
    matchedAnswerId: text("matched_answer_id").references(() => answers.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull(), // accepted | rejected | timeout
    tier: text("tier").notNull(),
    points: integer("points").notNull().default(0),
    effectiveFreq: real("effective_freq"),
    crowdShare: real("crowd_share"),
    wasFuzzy: integer("was_fuzzy", { mode: "boolean" })
      .notNull()
      .default(false),
    isDecoy: integer("is_decoy", { mode: "boolean" }).notNull().default(false),
    isFirstDiscovery: integer("is_first_discovery", { mode: "boolean" })
      .notNull()
      .default(false),
    matchReason: text("match_reason").notNull(),
    latencyMs: integer("latency_ms").notNull().default(0),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("submissions_run_idx").on(table.runId, table.promptIndex),
    index("submissions_prompt_idx").on(table.promptId),
  ],
);

export const disputes = sqliteTable(
  "disputes",
  {
    id: text("id").primaryKey(),
    submissionId: text("submission_id").references(() => submissions.id, {
      onDelete: "set null",
    }),
    promptId: text("prompt_id")
      .notNull()
      .references(() => prompts.id, { onDelete: "cascade" }),
    sessionId: text("session_id").notNull(),
    rawInput: text("raw_input").notNull(),
    sourceUrl: text("source_url").notNull(),
    note: text("note").notNull().default(""),
    status: text("status").notNull().default("pending"), // pending | approved | rejected
    reviewerNote: text("reviewer_note"),
    resolvedAnswerId: text("resolved_answer_id"),
    createdAt: integer("created_at").notNull(),
    resolvedAt: integer("resolved_at"),
  },
  (table) => [
    index("disputes_session_idx").on(table.sessionId),
    index("disputes_status_idx").on(table.status),
  ],
);

export const playerStats = sqliteTable("player_stats", {
  sessionId: text("session_id").primaryKey(),
  currentStreak: integer("current_streak").notNull().default(0),
  maxStreak: integer("max_streak").notNull().default(0),
  lastDailyDate: text("last_daily_date"),
  totalRuns: integer("total_runs").notNull().default(0),
  totalScoreAllTime: integer("total_score_all_time").notNull().default(0),
  totalDiscoveries: integer("total_discoveries").notNull().default(0),
  bestRunScore: integer("best_run_score").notNull().default(0),
  unlockedProbesJson: text("unlocked_probes_json")
    .notNull()
    .default('["sputnik-seed"]'),
  updatedAt: integer("updated_at").notNull(),
});

export const wikidataCache = sqliteTable("wikidata_cache", {
  cacheKey: text("cache_key").primaryKey(),
  payloadJson: text("payload_json").notNull(),
  expiresAt: integer("expires_at").notNull(),
});

export const attemptTracker = sqliteTable(
  "attempt_tracker",
  {
    runId: text("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    promptIndex: integer("prompt_index").notNull(),
    attemptsCount: integer("attempts_count").notNull().default(0),
    wrongBurstCount: integer("wrong_burst_count").notNull().default(0),
    lastAttemptAt: integer("last_attempt_at").notNull().default(0),
    cooldownUntil: integer("cooldown_until").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.runId, table.promptIndex] }),
  ],
);
