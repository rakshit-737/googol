/**
 * One-command helper to push the local SQLite schema and seeded dataset to Turso
 * (LibSQL) for persistent Vercel production hosting.
 *
 * Usage:
 *   TURSO_DATABASE_URL=libsql://... TURSO_AUTH_TOKEN=... tsx scripts/migrate_sqlite_to_turso.ts
 */
import Database from "better-sqlite3";
import { createClient } from "@libsql/client";
import { resolveDbPath } from "../src/db";

const TABLES = [
  "packs",
  "prompts",
  "answers",
  "answer_aliases",
  "daily_schedules",
  "users",
  "auth_sessions",
  "auth_tokens",
  "rate_limits",
  "runs",
  "submissions",
  "disputes",
  "player_stats",
  "rooms",
  "room_players",
  "room_submissions",
];

async function main() {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) {
    throw new Error("Missing TURSO_DATABASE_URL env var.");
  }
  const sqlite = new Database(resolveDbPath(), { readonly: true });
  const turso = createClient({
    url,
    authToken: process.env.TURSO_AUTH_TOKEN || undefined,
  });

  // Push table DDL directly from local SQLite schema
  const ddlRows = sqlite
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type IN ('table','index') AND sql IS NOT NULL AND name NOT LIKE 'sqlite_%'",
    )
    .all() as Array<{ sql: string }>;

  for (const row of ddlRows) {
    const stmt = row.sql.replace(/^CREATE TABLE /i, "CREATE TABLE IF NOT EXISTS ").replace(/^CREATE (UNIQUE )?INDEX /i, "CREATE $1INDEX IF NOT EXISTS ");
    await turso.execute(stmt);
  }

  // Copy rows in batches of 100
  for (const table of TABLES) {
    const exists = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?")
      .get(table);
    if (!exists) continue;
    const rows = sqlite.prepare(`SELECT * FROM ${table}`).all() as Array<
      Record<string, unknown>
    >;
    if (rows.length === 0) continue;

    const cols = Object.keys(rows[0]);
    const placeholders = cols.map(() => "?").join(", ");
    const sql = `INSERT OR IGNORE INTO ${table} (${cols.join(", ")}) VALUES (${placeholders})`;

    for (let i = 0; i < rows.length; i += 100) {
      const batch = rows.slice(i, i + 100).map((r) => ({
        sql,
        args: cols.map((c) => r[c] as string | number | null),
      }));
      await turso.batch(batch, "write");
    }
    console.log(`Copied ${rows.length} rows -> ${table}`);
  }
  console.log("Turso migration complete!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
