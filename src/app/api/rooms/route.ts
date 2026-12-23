import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady, getDb } from "@/db";
import { roomPlayers, rooms } from "@/db/schema";
import { getIdentityContext } from "@/lib/auth/session";
import {
  DEFAULT_ROOM_SETTINGS,
  generateRoomCode,
  type RoomSettings,
} from "@/lib/multiplayer/engine";
import {
  getOrCreateSessionId,
  SESSION_COOKIE_CONFIG,
} from "@/lib/session";

const createRoomSchema = z.object({
  displayName: z.string().trim().min(2).max(24).optional(),
  avatarProbeId: z.string().trim().min(1).max(40).optional(),
  isPublic: z.boolean().optional().default(false),
  settings: z
    .object({
      rounds: z.union([z.literal(5), z.literal(7), z.literal(10)]).optional(),
      timerSeconds: z
        .union([z.literal(20), z.literal(30), z.literal(45)])
        .optional(),
      packId: z.string().nullable().optional(),
      collisionMode: z.enum(["penalty", "unique_only", "classic"]).optional(),
      allowSpectators: z.boolean().optional(),
    })
    .optional(),
});

export async function GET() {
  try {
    await ensureDbReady();
    const db = getDb();
    const publicRooms = (
      await db
        .select()
        .from(rooms)
        .where(eq(rooms.isPublic, true))
        .orderBy(desc(rooms.createdAt))
        .limit(20)
        .all()
    ).filter((r) => r.status === "lobby");

    const list = [];
    for (const r of publicRooms) {
      const players = await db
        .select()
        .from(roomPlayers)
        .where(eq(roomPlayers.roomId, r.id))
        .all();
      const settings = JSON.parse(r.settingsJson) as RoomSettings;
      list.push({
        code: r.code,
        playerCount: players.length,
        hostName: players.find((p) => p.isHost)?.displayName ?? "Host",
        rounds: settings.rounds,
        timerSeconds: settings.timerSeconds,
        collisionMode: settings.collisionMode,
      });
    }

    return NextResponse.json({ rooms: list });
  } catch (err) {
    console.error("GET /api/rooms error:", err);
    return NextResponse.json({ rooms: [] });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = createRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid room settings." },
        { status: 400 },
      );
    }

    const identity = await getIdentityContext();
    let cookieValue: string | undefined;
    let hostKey = identity.identityKey;
    if (!hostKey) {
      const guest = await getOrCreateSessionId();
      hostKey = `guest:${guest.sessionId}`;
      cookieValue = guest.cookieValue;
    }

    await ensureDbReady();
    const db = getDb();
    const settings: RoomSettings = {
      rounds: parsed.data.settings?.rounds ?? DEFAULT_ROOM_SETTINGS.rounds,
      timerSeconds:
        parsed.data.settings?.timerSeconds ??
        DEFAULT_ROOM_SETTINGS.timerSeconds,
      packId: parsed.data.settings?.packId ?? null,
      collisionMode:
        parsed.data.settings?.collisionMode ??
        DEFAULT_ROOM_SETTINGS.collisionMode,
      allowSpectators:
        parsed.data.settings?.allowSpectators ??
        DEFAULT_ROOM_SETTINGS.allowSpectators,
    };

    let code = generateRoomCode();
    for (let i = 0; i < 6; i++) {
      const exists = await db
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.code, code))
        .get();
      if (!exists) break;
      code = generateRoomCode();
    }

    const now = Date.now();
    const roomId = `rm_${crypto.randomUUID()}`;
    await db.insert(rooms).values({
      id: roomId,
      code,
      hostIdentityKey: hostKey,
      status: "lobby",
      isPublic: parsed.data.isPublic,
      settingsJson: JSON.stringify(settings),
      promptIdsJson: "[]",
      currentRound: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });

    const displayName =
      identity.user?.displayName ||
      parsed.data.displayName ||
      `Pilot-${code.slice(0, 3)}`;
    const avatarProbeId =
      identity.user?.avatarProbeId ||
      parsed.data.avatarProbeId ||
      "sputnik-seed";

    await db.insert(roomPlayers).values({
      roomId,
      identityKey: hostKey,
      userId: identity.user?.id ?? null,
      displayName,
      avatarProbeId,
      isHost: true,
      isReady: true,
      isSpectator: false,
      statusLabel: "idle",
      score: 0,
      lastRank: 1,
      lastSeenAt: now,
      joinedAt: now,
    });

    const res = NextResponse.json({ code, roomId, settings }, { status: 201 });
    if (cookieValue) {
      res.cookies.set(SESSION_COOKIE_CONFIG.name, cookieValue, {
        httpOnly: SESSION_COOKIE_CONFIG.httpOnly,
        sameSite: SESSION_COOKIE_CONFIG.sameSite,
        path: SESSION_COOKIE_CONFIG.path,
        maxAge: SESSION_COOKIE_CONFIG.maxAge,
      });
    }
    return res;
  } catch (err) {
    console.error("POST /api/rooms error:", err);
    return NextResponse.json(
      { error: "Failed to create room." },
      { status: 500 },
    );
  }
}
