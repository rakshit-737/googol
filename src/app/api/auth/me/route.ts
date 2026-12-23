import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady, getDb } from "@/db";
import { authSessions, playerStats, users } from "@/db/schema";
import { verifySameOrigin } from "@/lib/auth/security";
import { getAuthenticatedUser, toSafeUser } from "@/lib/auth/session";
import { PROBES } from "@/lib/engine/constants";
import { getSessionId as getGuestSessionId } from "@/lib/session";

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(32).optional(),
  avatarProbeId: z.string().min(1).max(40).optional(),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/)
    .nullable()
    .optional(),
});

export async function GET() {
  const auth = await getAuthenticatedUser();
  await ensureDbReady();
  const db = getDb();

  if (!auth) {
    // Provide optional guest summary so /auth can show merge preview banner
    const guestSessionId = await getGuestSessionId();
    const guestStats = guestSessionId
      ? await db
          .select()
          .from(playerStats)
          .where(eq(playerStats.sessionId, guestSessionId))
          .get()
      : null;

    return NextResponse.json({
      user: null,
      guestPreview:
        guestStats && guestStats.totalRuns > 0
          ? {
              currentStreak: guestStats.currentStreak,
              bestRunScore: guestStats.bestRunScore,
              totalRuns: guestStats.totalRuns,
            }
          : null,
    });
  }

  const sessions = (
    await db
      .select({
        id: authSessions.id,
        userAgent: authSessions.userAgent,
        createdAt: authSessions.createdAt,
        lastSeenAt: authSessions.lastSeenAt,
        expiresAt: authSessions.expiresAt,
      })
      .from(authSessions)
      .where(eq(authSessions.userId, auth.user.id))
      .orderBy(desc(authSessions.lastSeenAt))
      .all()
  ).map((s) => ({
    ...s,
    isCurrent: s.id === auth.authSessionId,
  }));

  const statsRow = await db
    .select()
    .from(playerStats)
    .where(eq(playerStats.sessionId, `user:${auth.user.id}`))
    .get();

  return NextResponse.json({
    user: auth.user,
    sessions,
    unlockedProbes: statsRow
      ? (JSON.parse(statsRow.unlockedProbesJson) as string[])
      : ["sputnik-seed"],
  });
}

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid profile update." },
      { status: 400 },
    );
  }

  await ensureDbReady();
  const db = getDb();
  const validProbeIds = new Set(PROBES.map((p) => p.id));
  const nextAvatar =
    parsed.data.avatarProbeId && validProbeIds.has(parsed.data.avatarProbeId)
      ? parsed.data.avatarProbeId
      : auth.user.avatarProbeId;

  await db
    .update(users)
    .set({
      displayName: parsed.data.displayName ?? auth.user.displayName,
      avatarProbeId: nextAvatar,
      countryCode:
        parsed.data.countryCode !== undefined
          ? parsed.data.countryCode
          : auth.user.countryCode,
      updatedAt: Date.now(),
    })
    .where(eq(users.id, auth.user.id));

  const updated = await db
    .select()
    .from(users)
    .where(eq(users.id, auth.user.id))
    .get();

  return NextResponse.json({ user: updated ? toSafeUser(updated) : auth.user });
}
