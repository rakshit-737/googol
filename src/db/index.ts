import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";
import { ensureV2Schema } from "./migrate-v2";

const globalForDb = globalThis as unknown as {
  libsqlClient?: Client;
  libsqlUrl?: string;
  db?: LibSQLDatabase<typeof schema>;
  readyPromise?: Promise<void>;
};

export function resolveDbPath(): string {
  const raw = process.env.DATABASE_URL || "file:./data/googol.db";
  const cleaned = raw.replace(/^file:/, "");
  return path.isAbsolute(cleaned)
    ? cleaned
    : path.resolve(process.cwd(), cleaned);
}

/**
 * Resolves database URL seamlessly across Vercel (Turso LibSQL) and local dev/E2E (file: SQLite).
 */
export function resolveDbUrl(): string {
  const turso = process.env.TURSO_DATABASE_URL?.trim();
  if (turso) return turso;
  const raw = process.env.DATABASE_URL?.trim();
  if (raw && (raw.startsWith("libsql:") || raw.startsWith("https:") || raw.startsWith("http:"))) {
    return raw;
  }
  return `file:${resolveDbPath()}`;
}

export function isRemoteDbUrl(url: string): boolean {
  return (
    url.startsWith("libsql:") ||
    url.startsWith("https:") ||
    url.startsWith("http:")
  );
}

export function getLibsqlClient(): Client {
  const url = resolveDbUrl();
  if (globalForDb.libsqlClient && globalForDb.libsqlUrl === url) {
    return globalForDb.libsqlClient;
  }

  if (!isRemoteDbUrl(url)) {
    const filePath = url.replace(/^file:/, "");
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const client = createClient({
    url,
    authToken: isRemoteDbUrl(url)
      ? process.env.TURSO_AUTH_TOKEN || undefined
      : undefined,
  });

  globalForDb.libsqlClient = client;
  globalForDb.libsqlUrl = url;
  globalForDb.db = drizzle(client, { schema });
  globalForDb.readyPromise = undefined;
  return client;
}

export function getDb(): LibSQLDatabase<typeof schema> {
  const url = resolveDbUrl();
  if (!globalForDb.db || globalForDb.libsqlUrl !== url) {
    getLibsqlClient();
  }
  return globalForDb.db!;
}

/**
 * Ensures foreign keys and v2 tables/columns are initialized once per cold start.
 */
export async function ensureDbReady(): Promise<void> {
  const client = getLibsqlClient();
  const url = globalForDb.libsqlUrl || resolveDbUrl();
  if (!globalForDb.readyPromise) {
    globalForDb.readyPromise = (async () => {
      await client.execute("PRAGMA foreign_keys = ON").catch(() => {});
      if (!isRemoteDbUrl(url)) {
        await client.execute("PRAGMA busy_timeout = 5000").catch(() => {});
      }
      const check = await client.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='prompts'",
      );
      if (check.rows.length > 0) {
        await ensureV2Schema(client, url);
      }
    })().catch((err) => {
      globalForDb.readyPromise = undefined;
      throw err;
    });
  }
  return globalForDb.readyPromise;
}

export const db = new Proxy({} as LibSQLDatabase<typeof schema>, {
  get(_target, prop, receiver) {
    return Reflect.get(getDb(), prop, receiver);
  },
});
