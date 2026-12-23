import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady, getDb } from "@/db";
import { users } from "@/db/schema";
import { mergeGuestIntoUser } from "@/lib/auth/migrate";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  checkRateLimit,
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

const loginSchema = z.object({
  email: z.string().trim().email().max(180),
  password: z.string().min(1).max(128),
  mergeGuest: z.boolean().optional().default(true),
});

let cachedDummyHash: string | null = null;
async function getDummyHash(): Promise<string> {
  if (!cachedDummyHash) {
    cachedDummyHash = await hashPassword("dummy-timing-equalizer-password-123");
  }
  return cachedDummyHash;
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }

  const ip = getClientIp(req);
  const ipRl = await checkRateLimit(`login-ip:${ip}`, 25, 10 * 60_000);
  if (!ipRl.allowed) {
    return NextResponse.json(
      { error: `Too many login attempts. Wait ${ipRl.retryAfterSec}s.` },
      { status: 429 },
    );
  }

  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a valid email and password." },
        { status: 400 },
      );
    }

    const email = normalizeEmail(parsed.data.email);
    await ensureDbReady();
    const db = getDb();
    const userRow = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .get();

    const now = Date.now();
    if (!userRow) {
      // Equalize timing to avoid email enumeration
      await verifyPassword(parsed.data.password, await getDummyHash());
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 },
      );
    }

    if (userRow.lockedUntil && userRow.lockedUntil > now) {
      const waitSec = Math.ceil((userRow.lockedUntil - now) / 1000);
      return NextResponse.json(
        {
          error: `Account temporarily locked after repeated failures. Try again in ${waitSec}s.`,
        },
        { status: 429 },
      );
    }

    const ok = await verifyPassword(parsed.data.password, userRow.passwordHash);
    if (!ok) {
      const fails = userRow.failedLoginAttempts + 1;
      const lockedUntil =
        fails >= 5 ? now + Math.min(15 * 60_000, 30_000 * Math.pow(2, fails - 5)) : null;
      await db
        .update(users)
        .set({ failedLoginAttempts: fails, lockedUntil, updatedAt: now })
        .where(eq(users.id, userRow.id));
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 },
      );
    }

    // Reset failure counter on clean login
    if (userRow.failedLoginAttempts > 0 || userRow.lockedUntil) {
      await db
        .update(users)
        .set({ failedLoginAttempts: 0, lockedUntil: null, updatedAt: now })
        .where(eq(users.id, userRow.id));
    }

    const guestSessionId = await getGuestSessionId();
    const migration = parsed.data.mergeGuest
      ? await mergeGuestIntoUser(guestSessionId, userRow.id)
      : { migratedRuns: 0, migratedProbes: 0 };

    const session = await createAuthSession(
      userRow.id,
      req.headers.get("user-agent"),
    );

    const res = NextResponse.json({
      user: toSafeUser(userRow),
      migration,
    });
    const cookie = authCookieOptions();
    res.cookies.set(cookie.name, session.rawToken, cookie);
    return res;
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json({ error: "Sign in failed." }, { status: 500 });
  }
}
