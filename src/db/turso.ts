import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/**
 * Optional Turso (LibSQL) cloud database client for Vercel production hosting.
 * Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel environment variables.
 */
export function getTursoClient() {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) {
    throw new Error("TURSO_DATABASE_URL is not configured.");
  }
  return createClient({
    url,
    authToken: process.env.TURSO_AUTH_TOKEN || undefined,
  });
}

export function getTursoDb() {
  return drizzle(getTursoClient(), { schema });
}
