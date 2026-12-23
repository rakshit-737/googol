import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady, getDb } from "@/db";
import { authTokens, users } from "@/db/schema";
import { sendVerificationEmail } from "@/lib/auth/mailer";
import { mergeGuestIntoUser } from "@/lib/auth/migrate";
import { evaluatePasswordStrength, hashPassword } from "@/lib/auth/password";
import {
  checkRateLimit,
  generateOpaqueToken,
  getClientIp,
  normalizeEmail,
  verifySameOrigin,
} from "@/lib/auth/security";
import {
  authCookieOptions,
  createAuthSession,
  toSafeUser,
} from "@/lib/auth/session";
import { getSessionId as getGuestSessionId } from "@/lib/session";

const registerSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(180),
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(32, "Display name must be under 32 characters."),
  password: z.string().min(10).max(128),
  mergeGuest: z.boolean().optional().default(true),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = await checkRateLimit(`reg:${ip}`, 10, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many sign-up attempts. Try again in ${rl.retryAfterSec}s.` },
      { status: 429 },
    );
  }

  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration fields." },
        { status: 400 },
      );
    }

    const strength = evaluatePasswordStrength(parsed.data.password);
    if (!strength.valid) {
      return NextResponse.json(
        { error: strength.error || "Password is too weak." },
        { status: 400 },
      );
    }

    const email = normalizeEmail(parsed.data.email);
    await ensureDbReady();
    const db = getDb();
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .get();

    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists. Try signing in." },
        { status: 409 },
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const now = Date.now();
    const userId = `u_${crypto.randomUUID()}`;
    const newUser = {
      id: userId,
      email,
      displayName: parsed.data.displayName,
      passwordHash,
      emailVerifiedAt: null,
      avatarProbeId: "sputnik-seed",
      countryCode: null,
      failedLoginAttempts: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    };

    await db.insert(users).values(newUser);

    // Seamlessly merge existing anonymous guest streaks, runs & unlocked probes
    const guestSessionId = await getGuestSessionId();
    const migration = parsed.data.mergeGuest
      ? await mergeGuestIntoUser(guestSessionId, userId)
      : { migratedRuns: 0, migratedProbes: 0 };

    // Mint hashed email verification token (24h expiry)
    const verifyTok = generateOpaqueToken();
    await db.insert(authTokens).values({
      id: `tok_${crypto.randomUUID()}`,
      userId,
      type: "email_verify",
      tokenHash: verifyTok.hash,
      expiresAt: now + 24 * 60 * 60_000,
      createdAt: now,
    });

    const origin = req.headers.get("origin") || undefined;
    const mail = await sendVerificationEmail({
      to: email,
      displayName: parsed.data.displayName,
      rawToken: verifyTok.raw,
      origin,
    });

    const session = await createAuthSession(
      userId,
      req.headers.get("user-agent"),
    );

    const res = NextResponse.json(
      {
        user: toSafeUser(newUser),
        migration,
        verificationSent: true,
        // Returned only in non-prod dev console mode for easy local testing/E2E
        devVerifyUrl:
          mail.mode === "console" && process.env.NODE_ENV !== "production"
            ? `/auth/verify?token=${encodeURIComponent(verifyTok.raw)}`
            : undefined,
      },
      { status: 201 },
    );
    const cookie = authCookieOptions();
    res.cookies.set(cookie.name, session.rawToken, cookie);
    return res;
  } catch (err) {
    console.error("POST /api/auth/register error:", err);
    return NextResponse.json(
      { error: "Could not create account." },
      { status: 500 },
    );
  }
}
