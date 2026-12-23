import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady, getDb } from "@/db";
import { authTokens, users } from "@/db/schema";
import { evaluatePasswordStrength, hashPassword } from "@/lib/auth/password";
import { sha256, verifySameOrigin } from "@/lib/auth/security";
import {
  AUTH_COOKIE_NAME,
  revokeAllUserSessions,
} from "@/lib/auth/session";

const schema = z.object({
  token: z.string().min(10).max(200),
  password: z.string().min(10).max(128),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid reset request." },
      { status: 400 },
    );
  }

  const strength = evaluatePasswordStrength(parsed.data.password);
  if (!strength.valid) {
    return NextResponse.json(
      { error: strength.error || "Password too weak." },
      { status: 400 },
    );
  }

  await ensureDbReady();
  const db = getDb();
  const now = Date.now();
  const tok = await db
    .select()
    .from(authTokens)
    .where(
      and(
        eq(authTokens.tokenHash, sha256(parsed.data.token)),
        eq(authTokens.type, "password_reset"),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, now),
      ),
    )
    .get();

  if (!tok) {
    return NextResponse.json(
      { error: "Reset link is invalid or expired." },
      { status: 400 },
    );
  }

  const newHash = await hashPassword(parsed.data.password);
  await db
    .update(authTokens)
    .set({ usedAt: now })
    .where(eq(authTokens.id, tok.id));

  await db
    .update(users)
    .set({
      passwordHash: newHash,
      failedLoginAttempts: 0,
      lockedUntil: null,
      updatedAt: now,
    })
    .where(eq(users.id, tok.userId));

  // Security best practice: revoke all existing sessions on password reset
  await revokeAllUserSessions(tok.userId);

  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
