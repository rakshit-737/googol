import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady, getDb } from "@/db";
import { authTokens, users } from "@/db/schema";
import { sendPasswordResetEmail } from "@/lib/auth/mailer";
import {
  checkRateLimit,
  generateOpaqueToken,
  getClientIp,
  normalizeEmail,
  verifySameOrigin,
} from "@/lib/auth/security";

const schema = z.object({ email: z.string().trim().email().max(180) });

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = await checkRateLimit(`forgot:${ip}`, 8, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Please wait ${rl.retryAfterSec}s before requesting another link.` },
      { status: 429 },
    );
  }

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: true });
  }

  const email = normalizeEmail(parsed.data.email);
  await ensureDbReady();
  const db = getDb();
  const user = await db.select().from(users).where(eq(users.email, email)).get();

  // Always return generic 200 to prevent account enumeration
  if (!user) {
    return NextResponse.json({
      ok: true,
      message: "If that email is registered, a reset link is on its way.",
    });
  }

  const tok = generateOpaqueToken();
  const now = Date.now();
  await db.insert(authTokens).values({
    id: `tok_${crypto.randomUUID()}`,
    userId: user.id,
    type: "password_reset",
    tokenHash: tok.hash,
    expiresAt: now + 60 * 60_000, // 1 hour
    createdAt: now,
  });

  const mail = await sendPasswordResetEmail({
    to: user.email,
    displayName: user.displayName,
    rawToken: tok.raw,
    origin: req.headers.get("origin") || undefined,
  });

  return NextResponse.json({
    ok: true,
    message: "If that email is registered, a reset link is on its way.",
    devResetUrl:
      mail.mode === "console" && process.env.NODE_ENV !== "production"
        ? `/auth/reset?token=${encodeURIComponent(tok.raw)}`
        : undefined,
  });
}
