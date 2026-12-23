import crypto from "node:crypto";
import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { ensureDbReady, getDb } from "@/db";
import { authSessions, users } from "@/db/schema";
import { generateOpaqueToken, sha256 } from "@/lib/auth/security";
import { getSessionId as getGuestSessionId } from "@/lib/session";

export const AUTH_COOKIE_NAME = "googol_auth";
const AUTH_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days
const AUTH_MAX_AGE_MS = AUTH_MAX_AGE_SEC * 1000;

export interface SafeUser {
  id: string;
  email: string;
  displayName: string;
  avatarProbeId: string;
  countryCode: string | null;
  emailVerified: boolean;
  createdAt: number;
}

export function toSafeUser(row: typeof users.$inferSelect): SafeUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    avatarProbeId: row.avatarProbeId,
    countryCode: row.countryCode,
    emailVerified: Boolean(row.emailVerifiedAt),
    createdAt: row.createdAt,
  };
}

export async function createAuthSession(
  userId: string,
  userAgent: string | null,
): Promise<{ rawToken: string; sessionId: string; expiresAt: number }> {
  await ensureDbReady();
  const db = getDb();
  const { raw, hash } = generateOpaqueToken();
  const now = Date.now();
  const expiresAt = now + AUTH_MAX_AGE_MS;
  const sessionId = `ses_${crypto.randomUUID()}`;

  await db.insert(authSessions).values({
    id: sessionId,
    userId,
    tokenHash: hash,
    userAgent: userAgent ? userAgent.slice(0, 200) : null,
    expiresAt,
    createdAt: now,
    lastSeenAt: now,
  });

  return { rawToken: raw, sessionId, expiresAt };
}

export function authCookieOptions(isHttps?: boolean) {
  const secure =
    isHttps !== undefined
      ? isHttps
      : Boolean(process.env.VERCEL) || process.env.FORCE_SECURE_COOKIES === "true";
  return {
    name: AUTH_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: AUTH_MAX_AGE_SEC,
  };
}

export async function getAuthenticatedUser(): Promise<{
  user: SafeUser;
  authSessionId: string;
} | null> {
  const store = await cookies();
  const raw = store.get(AUTH_COOKIE_NAME)?.value;
  if (!raw) return null;

  await ensureDbReady();
  const db = getDb();
  const tokenHash = sha256(raw);
  const now = Date.now();
  const session = await db
    .select()
    .from(authSessions)
    .where(
      and(
        eq(authSessions.tokenHash, tokenHash),
        gt(authSessions.expiresAt, now),
      ),
    )
    .get();

  if (!session) return null;

  const userRow = await db
    .select()
    .from(users)
    .where(eq(users.id, session.userId))
    .get();
  if (!userRow) return null;

  // Touch lastSeenAt gently if older than 5 minutes
  if (now - session.lastSeenAt > 5 * 60_000) {
    await db
      .update(authSessions)
      .set({ lastSeenAt: now })
      .where(eq(authSessions.id, session.id));
  }

  return { user: toSafeUser(userRow), authSessionId: session.id };
}

export async function revokeSessionByToken(rawToken: string): Promise<void> {
  await ensureDbReady();
  const db = getDb();
  await db
    .delete(authSessions)
    .where(eq(authSessions.tokenHash, sha256(rawToken)));
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await ensureDbReady();
  const db = getDb();
  await db.delete(authSessions).where(eq(authSessions.userId, userId));
}

/**
 * Unified identity helper used by Multiplayer Rooms, Solo Runs & Leaderboards.
 * Authenticated users use `user:<id>`, guests seamlessly use `guest:<sessionId>`.
 */
export async function getIdentityContext(): Promise<{
  identityKey: string | null;
  user: SafeUser | null;
  guestSessionId: string | null;
}> {
  const auth = await getAuthenticatedUser();
  const guestSessionId = await getGuestSessionId();
  if (auth) {
    return {
      identityKey: `user:${auth.user.id}`,
      user: auth.user,
      guestSessionId,
    };
  }
  if (guestSessionId) {
    return {
      identityKey: `guest:${guestSessionId}`,
      user: null,
      guestSessionId,
    };
  }
  return { identityKey: null, user: null, guestSessionId: null };
}
