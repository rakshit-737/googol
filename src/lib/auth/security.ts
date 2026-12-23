import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { ensureDbReady, getDb } from "@/db";
import { rateLimits } from "@/db/schema";

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("base64url");
}

export function generateOpaqueToken(): { raw: string; hash: string } {
  const raw = crypto.randomBytes(32).toString("base64url");
  return { raw, hash: sha256(raw) };
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "local";
}

/**
 * Persisted fixed-window rate limiter (LibSQL/Turso in prod & file: SQLite locally).
 */
export async function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  await ensureDbReady();
  const db = getDb();
  const now = Date.now();
  const row = await db
    .select()
    .from(rateLimits)
    .where(eq(rateLimits.bucketKey, bucketKey))
    .get();

  if (!row || row.windowEndsAt <= now) {
    await db
      .insert(rateLimits)
      .values({
        bucketKey,
        count: 1,
        windowEndsAt: now + windowMs,
      })
      .onConflictDoUpdate({
        target: rateLimits.bucketKey,
        set: {
          count: 1,
          windowEndsAt: now + windowMs,
        },
      });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (row.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((row.windowEndsAt - now) / 1000)),
    };
  }

  await db
    .update(rateLimits)
    .set({ count: row.count + 1 })
    .where(eq(rateLimits.bucketKey, bucketKey));
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Basic Origin/Host CSRF guard for cookie-authenticated mutations.
 * Permits same-origin requests and server-side/CLI calls without an Origin header.
 */
export function verifySameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!host) return true;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}
