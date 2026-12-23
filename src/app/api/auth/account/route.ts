import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady, getDb } from "@/db";
import { users } from "@/db/schema";
import { verifyPassword } from "@/lib/auth/password";
import { verifySameOrigin } from "@/lib/auth/security";
import { AUTH_COOKIE_NAME, getAuthenticatedUser } from "@/lib/auth/session";

const schema = z.object({ password: z.string().min(1).max(128) });

export async function DELETE(req: Request) {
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
    return NextResponse.json({ error: "Confirm your password." }, { status: 400 });
  }

  await ensureDbReady();
  const db = getDb();
  const row = await db.select().from(users).where(eq(users.id, auth.user.id)).get();
  if (!row) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const ok = await verifyPassword(parsed.data.password, row.passwordHash);
  if (!ok) {
    return NextResponse.json(
      { error: "Password is incorrect." },
      { status: 401 },
    );
  }

  await db.delete(users).where(eq(users.id, row.id));
  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
