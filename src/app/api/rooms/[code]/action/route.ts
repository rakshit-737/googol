import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady, getDb } from "@/db";
import { prompts, roomPlayers, rooms, roomSubmissions } from "@/db/schema";
import { getIdentityContext } from "@/lib/auth/session";
import { validateGuess } from "@/lib/engine/validator";
import { publishRoomEvent } from "@/lib/multiplayer/ably";
import {
  buildRoomSnapshot,
  classifyRoomGuess,
  finalizeRoomRound,
  maybeAdvanceExpiredRound,
  selectRoomPrompts,
  type RoomSettings,
} from "@/lib/multiplayer/engine";
import { getOrCreateSessionId, SESSION_COOKIE_CONFIG } from "@/lib/session";

const actionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("join"),
    displayName: z.string().trim().min(2).max(24),
    avatarProbeId: z.string().trim().min(1).max(40).optional(),
  }),
  z.object({
    type: z.literal("ready"),
    ready: z.boolean(),
  }),
  z.object({
    type: z.literal("settings"),
    settings: z.object({
      rounds: z.union([z.literal(5), z.literal(7), z.literal(10)]).optional(),
      timerSeconds: z
        .union([z.literal(20), z.literal(30), z.literal(45)])
        .optional(),
      packId: z.string().nullable().optional(),
      collisionMode: z.enum(["penalty", "unique_only", "classic"]).optional(),
    }),
  }),
  z.object({ type: z.literal("start") }),
  z.object({ type: z.literal("typing"), active: z.boolean() }),
  z.object({
    type: z.literal("submit"),
    roundIndex: z.number().int().min(0).max(20),
    rawInput: z.string().max(120),
  }),
  z.object({
    type: z.literal("skip"),
    roundIndex: z.number().int().min(0).max(20),
  }),
  z.object({ type: z.literal("next_round") }),
  z.object({ type: z.literal("rematch") }),
  z.object({
    type: z.literal("react"),
    emoji: z.enum(["🚀", "🔥", "💀", "🧠", "💥", "🤯"]),
  }),
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const upperCode = code.toUpperCase();
    const body = await req.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid action." },
        { status: 400 },
      );
    }

    await ensureDbReady();
    const db = getDb();
    let room = await maybeAdvanceExpiredRound(upperCode);
    if (!room) {
      return NextResponse.json({ error: "Room not found." }, { status: 404 });
    }

    const identity = await getIdentityContext();
    let identityKey = identity.identityKey;
    let cookieValue: string | undefined;
    if (!identityKey) {
      const guest = await getOrCreateSessionId();
      identityKey = `guest:${guest.sessionId}`;
      cookieValue = guest.cookieValue;
    }

    const now = Date.now();
    const action = parsed.data;
    const attachCookie = (res: NextResponse) => {
      if (cookieValue) {
        res.cookies.set(SESSION_COOKIE_CONFIG.name, cookieValue, {
          httpOnly: SESSION_COOKIE_CONFIG.httpOnly,
          sameSite: SESSION_COOKIE_CONFIG.sameSite,
          path: SESSION_COOKIE_CONFIG.path,
          maxAge: SESSION_COOKIE_CONFIG.maxAge,
        });
      }
      return res;
    };

    const player = await db
      .select()
      .from(roomPlayers)
      .where(
        and(
          eq(roomPlayers.roomId, room.id),
          eq(roomPlayers.identityKey, identityKey),
        ),
      )
      .get();

    const bump = async () => {
      await db
        .update(rooms)
        .set({ version: room!.version + 1, updatedAt: now })
        .where(eq(rooms.id, room!.id));
      room = (await db.select().from(rooms).where(eq(rooms.id, room!.id)).get())!;
    };

    if (action.type === "join") {
      if (player) {
        await db
          .update(roomPlayers)
          .set({
            displayName: action.displayName,
            avatarProbeId: action.avatarProbeId ?? player.avatarProbeId,
            lastSeenAt: now,
          })
          .where(
            and(
              eq(roomPlayers.roomId, room.id),
              eq(roomPlayers.identityKey, identityKey),
            ),
          );
      } else {
        const allPlayers = await db
          .select()
          .from(roomPlayers)
          .where(eq(roomPlayers.roomId, room.id))
          .all();
        if (allPlayers.length >= 16) {
          return attachCookie(
            NextResponse.json(
              { error: "Room is full (max 16 pilots)." },
              { status: 409 },
            ),
          );
        }
        const isSpectator = room.status !== "lobby";
        await db.insert(roomPlayers).values({
          roomId: room.id,
          identityKey,
          userId: identity.user?.id ?? null,
          displayName: action.displayName,
          avatarProbeId:
            action.avatarProbeId ||
            identity.user?.avatarProbeId ||
            "sputnik-seed",
          isHost: false,
          isReady: false,
          isSpectator,
          statusLabel: "idle",
          score: 0,
          lastRank: allPlayers.length + 1,
          lastSeenAt: now,
          joinedAt: now,
        });
      }
      await bump();
      await publishRoomEvent(upperCode, "room:update", { version: room.version });
      return attachCookie(
        NextResponse.json(await buildRoomSnapshot(room, identityKey)),
      );
    }

    if (!player) {
      return attachCookie(
        NextResponse.json({ error: "Join the room first." }, { status: 403 }),
      );
    }

    await db
      .update(roomPlayers)
      .set({ lastSeenAt: now })
      .where(
        and(
          eq(roomPlayers.roomId, room.id),
          eq(roomPlayers.identityKey, identityKey),
        ),
      );

    if (action.type === "ready") {
      await db
        .update(roomPlayers)
        .set({ isReady: action.ready })
        .where(
          and(
            eq(roomPlayers.roomId, room.id),
            eq(roomPlayers.identityKey, identityKey),
          ),
        );
      await bump();
      await publishRoomEvent(upperCode, "room:update", { version: room.version });
      return attachCookie(
        NextResponse.json(await buildRoomSnapshot(room, identityKey)),
      );
    }

    if (action.type === "react") {
      await publishRoomEvent(upperCode, "room:react", {
        identityKey,
        displayName: player.displayName,
        emoji: action.emoji,
        at: now,
      });
      return attachCookie(
        NextResponse.json({
          ok: true,
          reaction: {
            identityKey,
            displayName: player.displayName,
            emoji: action.emoji,
            at: now,
          },
        }),
      );
    }

    if (action.type === "settings") {
      if (room.hostIdentityKey !== identityKey || room.status !== "lobby") {
        return attachCookie(
          NextResponse.json(
            { error: "Only host can change settings." },
            { status: 403 },
          ),
        );
      }
      const prev = JSON.parse(room.settingsJson) as RoomSettings;
      const merged: RoomSettings = { ...prev, ...action.settings };
      await db
        .update(rooms)
        .set({
          settingsJson: JSON.stringify(merged),
          version: room.version + 1,
          updatedAt: now,
        })
        .where(eq(rooms.id, room.id));
      room = (await db.select().from(rooms).where(eq(rooms.id, room.id)).get())!;
      await publishRoomEvent(upperCode, "room:update", { version: room.version });
      return attachCookie(
        NextResponse.json(await buildRoomSnapshot(room, identityKey)),
      );
    }

    if (action.type === "start") {
      if (room.hostIdentityKey !== identityKey) {
        return attachCookie(
          NextResponse.json({ error: "Only host can start." }, { status: 403 }),
        );
      }
      const settings = JSON.parse(room.settingsJson) as RoomSettings;
      const promptIds = await selectRoomPrompts(settings);
      await db
        .update(roomPlayers)
        .set({ score: 0, lastRank: 1, statusLabel: "idle", isSpectator: false })
        .where(eq(roomPlayers.roomId, room.id));
      await db
        .delete(roomSubmissions)
        .where(eq(roomSubmissions.roomId, room.id));
      await db
        .update(rooms)
        .set({
          status: "playing",
          promptIdsJson: JSON.stringify(promptIds),
          currentRound: 0,
          roundEndsAt: now + settings.timerSeconds * 1000,
          revealEndsAt: null,
          version: room.version + 1,
          updatedAt: now,
        })
        .where(eq(rooms.id, room.id));
      room = (await db.select().from(rooms).where(eq(rooms.id, room.id)).get())!;
      await publishRoomEvent(upperCode, "room:update", { version: room.version });
      return attachCookie(
        NextResponse.json(await buildRoomSnapshot(room, identityKey)),
      );
    }

    if (action.type === "typing") {
      if (room.status === "playing" && player.statusLabel !== "locked") {
        await db
          .update(roomPlayers)
          .set({ statusLabel: action.active ? "typing" : "idle" })
          .where(
            and(
              eq(roomPlayers.roomId, room.id),
              eq(roomPlayers.identityKey, identityKey),
            ),
          );
        await publishRoomEvent(upperCode, "room:status", {
          identityKey,
          statusLabel: action.active ? "typing" : "idle",
        });
      }
      return attachCookie(NextResponse.json({ ok: true }));
    }

    if (action.type === "submit" || action.type === "skip") {
      if (room.status !== "playing" || action.roundIndex !== room.currentRound) {
        return attachCookie(
          NextResponse.json({
            ...(await buildRoomSnapshot(room, identityKey)),
            feedback: { accepted: false, reason: "Round already moved on." },
          }),
        );
      }
      if (player.isSpectator) {
        return attachCookie(
          NextResponse.json(
            { error: "Spectators cannot submit." },
            { status: 403 },
          ),
        );
      }

      const existingFinal = (
        await db
          .select()
          .from(roomSubmissions)
          .where(
            and(
              eq(roomSubmissions.roomId, room.id),
              eq(roomSubmissions.roundIndex, room.currentRound),
              eq(roomSubmissions.identityKey, identityKey),
            ),
          )
          .all()
      ).find((s) => s.status === "accepted" || s.status === "timeout");

      if (existingFinal) {
        return attachCookie(
          NextResponse.json(await buildRoomSnapshot(room, identityKey)),
        );
      }

      const promptIds = JSON.parse(room.promptIdsJson) as string[];
      const promptId = promptIds[room.currentRound];
      const promptRow = await db
        .select()
        .from(prompts)
        .where(eq(prompts.id, promptId))
        .get();
      if (!promptRow) {
        return attachCookie(
          NextResponse.json({ error: "Prompt missing." }, { status: 404 }),
        );
      }

      if (action.type === "skip") {
        await db.insert(roomSubmissions).values({
          id: `rsub_${crypto.randomUUID()}`,
          roomId: room.id,
          roundIndex: room.currentRound,
          promptId,
          identityKey,
          rawInput: "",
          status: "timeout",
          baseTier: "stall",
          finalTier: "stall",
          basePoints: 0,
          finalPoints: 0,
          isCollision: false,
          isFirstDiscovery: false,
          wasFuzzy: false,
          matchReason: "Skipped round.",
          submittedAt: now,
        });
        await db
          .update(roomPlayers)
          .set({ statusLabel: "timeout" })
          .where(
            and(
              eq(roomPlayers.roomId, room.id),
              eq(roomPlayers.identityKey, identityKey),
            ),
          );
      } else {
        const trimmed = action.rawInput.trim();
        if (!trimmed) {
          return attachCookie(
            NextResponse.json(
              { error: "Type an answer first." },
              { status: 400 },
            ),
          );
        }

        await db
          .update(roomPlayers)
          .set({ statusLabel: "verifying" })
          .where(
            and(
              eq(roomPlayers.roomId, room.id),
              eq(roomPlayers.identityKey, identityKey),
            ),
          );
        await publishRoomEvent(upperCode, "room:status", {
          identityKey,
          statusLabel: "verifying",
        });

        const outcome = await validateGuess(promptRow, trimmed);
        if (!outcome.accepted) {
          await db
            .update(roomPlayers)
            .set({ statusLabel: "idle" })
            .where(
              and(
                eq(roomPlayers.roomId, room.id),
                eq(roomPlayers.identityKey, identityKey),
              ),
            );
          return attachCookie(
            NextResponse.json({
              ...(await buildRoomSnapshot(room, identityKey)),
              feedback: { accepted: false, reason: outcome.reason },
            }),
          );
        }

        const matched = outcome.answer;
        const cls = classifyRoomGuess({
          priorFreq: matched.priorFreq,
          crowdCount: matched.crowdCount,
          totalPromptPlays: promptRow.totalPlays,
          alphaWeight: promptRow.alphaWeight,
          isDecoyOverride: matched.isDecoyOverride,
          isLiveDiscovery: matched.isLiveDiscovery,
        });

        await db.insert(roomSubmissions).values({
          id: `rsub_${crypto.randomUUID()}`,
          roomId: room.id,
          roundIndex: room.currentRound,
          promptId,
          identityKey,
          rawInput: trimmed,
          matchedAnswerId: matched.id,
          matchedLabel: matched.canonicalLabel,
          status: "accepted",
          baseTier: cls.tier,
          finalTier: cls.tier,
          basePoints: cls.points,
          finalPoints: cls.points,
          isCollision: false,
          isFirstDiscovery: cls.isFirstDiscovery,
          effectiveFreq: cls.effectiveFreq,
          wasFuzzy: matched.wasFuzzy,
          matchReason: matched.wasFuzzy
            ? `${matched.matchNote} ${cls.reason}`
            : cls.reason,
          submittedAt: now,
        });

        await db
          .update(roomPlayers)
          .set({ statusLabel: "locked" })
          .where(
            and(
              eq(roomPlayers.roomId, room.id),
              eq(roomPlayers.identityKey, identityKey),
            ),
          );
      }

      const activePlayers = (
        await db
          .select()
          .from(roomPlayers)
          .where(eq(roomPlayers.roomId, room.id))
          .all()
      ).filter((p) => !p.isSpectator);

      const allLocked = activePlayers.every(
        (p) => p.statusLabel === "locked" || p.statusLabel === "timeout",
      );

      if (allLocked) {
        await finalizeRoomRound(room);
      } else {
        await bump();
      }

      room = (await db.select().from(rooms).where(eq(rooms.id, room.id)).get())!;
      await publishRoomEvent(upperCode, "room:update", { version: room.version });
      return attachCookie(
        NextResponse.json(await buildRoomSnapshot(room, identityKey)),
      );
    }

    if (action.type === "next_round") {
      if (room.hostIdentityKey !== identityKey) {
        return attachCookie(
          NextResponse.json({ error: "Only host can advance." }, { status: 403 }),
        );
      }
      const settings = JSON.parse(room.settingsJson) as RoomSettings;
      const nextRound = room.currentRound + 1;

      if (nextRound >= settings.rounds) {
        await db
          .update(rooms)
          .set({
            status: "finished",
            roundEndsAt: null,
            revealEndsAt: null,
            version: room.version + 1,
            updatedAt: now,
          })
          .where(eq(rooms.id, room.id));
      } else {
        await db
          .update(roomPlayers)
          .set({ statusLabel: "idle" })
          .where(eq(roomPlayers.roomId, room.id));
        await db
          .update(rooms)
          .set({
            status: "playing",
            currentRound: nextRound,
            roundEndsAt: now + settings.timerSeconds * 1000,
            revealEndsAt: null,
            version: room.version + 1,
            updatedAt: now,
          })
          .where(eq(rooms.id, room.id));
      }
      room = (await db.select().from(rooms).where(eq(rooms.id, room.id)).get())!;
      await publishRoomEvent(upperCode, "room:update", { version: room.version });
      return attachCookie(
        NextResponse.json(await buildRoomSnapshot(room, identityKey)),
      );
    }

    if (action.type === "rematch") {
      if (room.hostIdentityKey !== identityKey) {
        return attachCookie(
          NextResponse.json(
            { error: "Only host can trigger rematch." },
            { status: 403 },
          ),
        );
      }
      await db
        .update(roomPlayers)
        .set({
          score: 0,
          lastRank: 1,
          isReady: false,
          statusLabel: "idle",
          isSpectator: false,
        })
        .where(eq(roomPlayers.roomId, room.id));
      await db
        .delete(roomSubmissions)
        .where(eq(roomSubmissions.roomId, room.id));
      await db
        .update(rooms)
        .set({
          status: "lobby",
          promptIdsJson: "[]",
          currentRound: 0,
          roundEndsAt: null,
          revealEndsAt: null,
          version: room.version + 1,
          updatedAt: now,
        })
        .where(eq(rooms.id, room.id));
      room = (await db.select().from(rooms).where(eq(rooms.id, room.id)).get())!;
      await publishRoomEvent(upperCode, "room:update", { version: room.version });
      return attachCookie(
        NextResponse.json(await buildRoomSnapshot(room, identityKey)),
      );
    }

    return attachCookie(NextResponse.json({ ok: true }));
  } catch (err) {
    console.error("POST /api/rooms/[code]/action error:", err);
    return NextResponse.json(
      { error: "Room action failed." },
      { status: 500 },
    );
  }
}
