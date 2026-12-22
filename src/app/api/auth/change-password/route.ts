import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import {
  evaluatePasswordStrength,
  hashPassword,
  verifyPassword,
} from "@/lib/auth/password";
import { verifySameOrigin } from "@/lib/auth/security";
import {
  authCookieOptions,
  createAuthSession,
  getAuthenticatedUser,
  revokeAllUserSessions,
} from "@/lib/auth/session";

const schema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(10).max(128),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide current and new passwords." },
      { status: 400 },
    );
  }

  const strength = evaluatePasswordStrength(parsed.data.newPassword);
  if (!strength.valid) {
    return NextResponse.json(
      { error: strength.error || "New password is too weak." },
      { status: 400 },
    );
  }

  const db = getDb();
  const row = db.select().from(users).where(eq(users.id, auth.user.id)).get();
  if (!row) {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }

  const ok = await verifyPassword(parsed.data.currentPassword, row.passwordHash);
  if (!ok) {
    return NextResponse.json(
      { error: "Current password is incorrect." },
      { status: 401 },
    );
  }

  const nextHash = await hashPassword(parsed.data.newPassword);
  db.update(users)
    .set({ passwordHash: nextHash, updatedAt: Date.now() })
    .where(eq(users.id, row.id))
    .run();

  // Revoke all old sessions and issue a fresh one for this device
  revokeAllUserSessions(row.id);
  const nextSession = createAuthSession(row.id, req.headers.get("user-agent"));
  const res = NextResponse.json({ ok: true });
  const cookie = authCookieOptions();
  res.cookies.set(cookie.name, nextSession.rawToken, cookie);
  return res;
}
