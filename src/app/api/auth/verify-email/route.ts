import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { authTokens, users } from "@/db/schema";
import { sha256, verifySameOrigin } from "@/lib/auth/security";

const schema = z.object({ token: z.string().min(10).max(200) });

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid token." }, { status: 400 });
  }

  const db = getDb();
  const now = Date.now();
  const tok = db
    .select()
    .from(authTokens)
    .where(
      and(
        eq(authTokens.tokenHash, sha256(parsed.data.token)),
        eq(authTokens.type, "email_verify"),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, now),
      ),
    )
    .get();

  if (!tok) {
    return NextResponse.json(
      { error: "Verification link is invalid or expired." },
      { status: 400 },
    );
  }

  db.update(authTokens)
    .set({ usedAt: now })
    .where(eq(authTokens.id, tok.id))
    .run();

  db.update(users)
    .set({ emailVerifiedAt: now, updatedAt: now })
    .where(eq(users.id, tok.userId))
    .run();

  return NextResponse.json({ ok: true });
}
