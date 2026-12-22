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
    userId: text("user_id"),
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
    index("runs_user_idx").on(table.userId),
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
    userId: text("user_id"),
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
  userId: text("user_id"),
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

/* ── v2: Authentication & Security Tables ───────────────────────── */

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  emailVerifiedAt: integer("email_verified_at"),
  avatarProbeId: text("avatar_probe_id").notNull().default("sputnik-seed"),
  countryCode: text("country_code"),
  failedLoginAttempts: integer("failed_login_attempts").notNull().default(0),
  lockedUntil: integer("locked_until"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const authSessions = sqliteTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    userAgent: text("user_agent"),
    expiresAt: integer("expires_at").notNull(),
    createdAt: integer("created_at").notNull(),
    lastSeenAt: integer("last_seen_at").notNull(),
  },
  (table) => [index("auth_sessions_user_idx").on(table.userId)],
);

export const authTokens = sqliteTable(
  "auth_tokens",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // email_verify | password_reset
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: integer("expires_at").notNull(),
    usedAt: integer("used_at"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("auth_tokens_user_idx").on(table.userId)],
);

export const rateLimits = sqliteTable("rate_limits", {
  bucketKey: text("bucket_key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowEndsAt: integer("window_ends_at").notNull(),
});

/* ── v2: Supernova Rooms (Simultaneous Multiplayer) ─────────────── */

export const rooms = sqliteTable("rooms", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  hostIdentityKey: text("host_identity_key").notNull(),
  status: text("status").notNull().default("lobby"), // lobby | playing | revealing | finished
  isPublic: integer("is_public", { mode: "boolean" }).notNull().default(false),
  settingsJson: text("settings_json").notNull(),
  promptIdsJson: text("prompt_ids_json").notNull().default("[]"),
  currentRound: integer("current_round").notNull().default(0),
  roundEndsAt: integer("round_ends_at"),
  revealEndsAt: integer("reveal_ends_at"),
  version: integer("version").notNull().default(1),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const roomPlayers = sqliteTable(
  "room_players",
  {
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    identityKey: text("identity_key").notNull(),
    userId: text("user_id"),
    displayName: text("display_name").notNull(),
    avatarProbeId: text("avatar_probe_id").notNull().default("sputnik-seed"),
    isHost: integer("is_host", { mode: "boolean" }).notNull().default(false),
    isReady: integer("is_ready", { mode: "boolean" }).notNull().default(false),
    isSpectator: integer("is_spectator", { mode: "boolean" })
      .notNull()
      .default(false),
    statusLabel: text("status_label").notNull().default("idle"), // idle | typing | verifying | locked | timeout
    score: integer("score").notNull().default(0),
    lastRank: integer("last_rank").notNull().default(1),
    lastSeenAt: integer("last_seen_at").notNull(),
    joinedAt: integer("joined_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.roomId, table.identityKey] })],
);

export const roomSubmissions = sqliteTable(
  "room_submissions",
  {
    id: text("id").primaryKey(),
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    roundIndex: integer("round_index").notNull(),
    promptId: text("prompt_id")
      .notNull()
      .references(() => prompts.id, { onDelete: "cascade" }),
    identityKey: text("identity_key").notNull(),
    rawInput: text("raw_input").notNull(),
    matchedAnswerId: text("matched_answer_id"),
    matchedLabel: text("matched_label"),
    status: text("status").notNull(), // accepted | rejected | timeout
    baseTier: text("base_tier").notNull().default("stall"),
    finalTier: text("final_tier").notNull().default("stall"),
    basePoints: integer("base_points").notNull().default(0),
    finalPoints: integer("final_points").notNull().default(0),
    isCollision: integer("is_collision", { mode: "boolean" })
      .notNull()
      .default(false),
    isFirstDiscovery: integer("is_first_discovery", { mode: "boolean" })
      .notNull()
      .default(false),
    effectiveFreq: real("effective_freq"),
    wasFuzzy: integer("was_fuzzy", { mode: "boolean" })
      .notNull()
      .default(false),
    matchReason: text("match_reason").notNull(),
    submittedAt: integer("submitted_at").notNull(),
  },
  (table) => [
    index("room_subs_room_round_idx").on(table.roomId, table.roundIndex),
  ],
);
