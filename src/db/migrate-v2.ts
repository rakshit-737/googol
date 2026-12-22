import type Database from "better-sqlite3";

const globalMigration = globalThis as unknown as {
  googolV2Migrated?: boolean;
};

function hasColumn(sqlite: Database.Database, table: string, col: string): boolean {
  const rows = sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return rows.some((r) => r.name === col);
}

/**
 * Idempotently upgrades an existing v1 SQLite database to the v2 schema
 * (auth, rate limits, Supernova Rooms, and nullable userId links).
 */
export function ensureV2Schema(sqlite: Database.Database): void {
  if (globalMigration.googolV2Migrated) return;

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      email_verified_at INTEGER,
      avatar_probe_id TEXT NOT NULL DEFAULT 'sputnik-seed',
      country_code TEXT,
      failed_login_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      user_agent TEXT,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      last_seen_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions(user_id);

    CREATE TABLE IF NOT EXISTS auth_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS auth_tokens_user_idx ON auth_tokens(user_id);

    CREATE TABLE IF NOT EXISTS rate_limits (
      bucket_key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      window_ends_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      host_identity_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'lobby',
      is_public INTEGER NOT NULL DEFAULT 0,
      settings_json TEXT NOT NULL,
      prompt_ids_json TEXT NOT NULL DEFAULT '[]',
      current_round INTEGER NOT NULL DEFAULT 0,
      round_ends_at INTEGER,
      reveal_ends_at INTEGER,
      version INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS room_players (
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      identity_key TEXT NOT NULL,
      user_id TEXT,
      display_name TEXT NOT NULL,
      avatar_probe_id TEXT NOT NULL DEFAULT 'sputnik-seed',
      is_host INTEGER NOT NULL DEFAULT 0,
      is_ready INTEGER NOT NULL DEFAULT 0,
      is_spectator INTEGER NOT NULL DEFAULT 0,
      status_label TEXT NOT NULL DEFAULT 'idle',
      score INTEGER NOT NULL DEFAULT 0,
      last_rank INTEGER NOT NULL DEFAULT 1,
      last_seen_at INTEGER NOT NULL,
      joined_at INTEGER NOT NULL,
      PRIMARY KEY (room_id, identity_key)
    );

    CREATE TABLE IF NOT EXISTS room_submissions (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      round_index INTEGER NOT NULL,
      prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
      identity_key TEXT NOT NULL,
      raw_input TEXT NOT NULL,
      matched_answer_id TEXT,
      matched_label TEXT,
      status TEXT NOT NULL,
      base_tier TEXT NOT NULL DEFAULT 'stall',
      final_tier TEXT NOT NULL DEFAULT 'stall',
      base_points INTEGER NOT NULL DEFAULT 0,
      final_points INTEGER NOT NULL DEFAULT 0,
      is_collision INTEGER NOT NULL DEFAULT 0,
      is_first_discovery INTEGER NOT NULL DEFAULT 0,
      effective_freq REAL,
      was_fuzzy INTEGER NOT NULL DEFAULT 0,
      match_reason TEXT NOT NULL,
      submitted_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS room_subs_room_round_idx ON room_submissions(room_id, round_index);
  `);

  // Add nullable user_id columns cleanly to existing v1 tables
  if (hasColumn(sqlite, "runs", "id") && !hasColumn(sqlite, "runs", "user_id")) {
    sqlite.exec(`ALTER TABLE runs ADD COLUMN user_id TEXT;`);
    sqlite.exec(`CREATE INDEX IF NOT EXISTS runs_user_idx ON runs(user_id);`);
  }
  if (hasColumn(sqlite, "disputes", "id") && !hasColumn(sqlite, "disputes", "user_id")) {
    sqlite.exec(`ALTER TABLE disputes ADD COLUMN user_id TEXT;`);
  }
  if (
    hasColumn(sqlite, "player_stats", "session_id") &&
    !hasColumn(sqlite, "player_stats", "user_id")
  ) {
    sqlite.exec(`ALTER TABLE player_stats ADD COLUMN user_id TEXT;`);
  }

  globalMigration.googolV2Migrated = true;
}
