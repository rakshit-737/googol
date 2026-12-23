import crypto from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { ensureDbReady, getDb } from "@/db";
import {
  answers,
  prompts,
  roomPlayers,
  rooms,
  roomSubmissions,
} from "@/db/schema";
import { TIERS } from "@/lib/engine/constants";
import { classifyTier } from "@/lib/engine/rarity";
import { pickUnlimitedPromptIds } from "@/lib/engine/scheduler";
import { serializePrompt } from "@/lib/serialize";
import type { PublicPrompt, TierId } from "@/lib/types";

export type CollisionMode = "penalty" | "unique_only" | "classic";

export interface RoomSettings {
  rounds: number; // 5 | 7 | 10
  timerSeconds: number; // 20 | 30 | 45
  packId: string | null;
  collisionMode: CollisionMode;
  allowSpectators: boolean;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  rounds: 5,
  timerSeconds: 30,
  packId: null,
  collisionMode: "penalty", // ON by default per user choice!
  allowSpectators: true,
};

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(): string {
  const bytes = crypto.randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return out;
}

export function applyCollisionRule(
  basePoints: number,
  isCollision: boolean,
  collisionMode: CollisionMode,
): { finalPoints: number; finalTier: TierId } {
  if (!isCollision || collisionMode === "classic") {
    return {
      finalPoints: basePoints,
      finalTier:
        basePoints >= 100
          ? "googol"
          : basePoints >= 85
            ? "nebula"
            : basePoints >= 60
              ? "comet"
              : basePoints >= 35
                ? "drifter"
                : basePoints >= 20
                  ? "decoy"
                  : basePoints >= 10
                    ? "echo"
                    : "stall",
    };
  }
  if (collisionMode === "unique_only") {
    return { finalPoints: 0, finalTier: "stall" };
  }
  // penalty mode: -50%, floored at 10 pts
  const halved = Math.max(10, Math.round(basePoints * 0.5));
  return { finalPoints: halved, finalTier: "decoy" };
}

/**
 * Resolves a round: detects matching answers (Collision Mode!), computes final
 * scores, updates player ranks & transitions room -> `revealing`.
 */
export async function finalizeRoomRound(
  roomRow: typeof rooms.$inferSelect,
): Promise<void> {
  await ensureDbReady();
  const db = getDb();
  const now = Date.now();
  const roundIdx = roomRow.currentRound;
  const settings = JSON.parse(roomRow.settingsJson) as RoomSettings;
  const promptIds = JSON.parse(roomRow.promptIdsJson) as string[];
  const promptId = promptIds[roundIdx];

  const activePlayers = (
    await db
      .select()
      .from(roomPlayers)
      .where(eq(roomPlayers.roomId, roomRow.id))
      .all()
  ).filter((p) => !p.isSpectator);

  await db.transaction(async (tx) => {
    // Re-check status inside transaction for idempotency across concurrent submits
    const freshRoom = await tx
      .select()
      .from(rooms)
      .where(eq(rooms.id, roomRow.id))
      .get();
    if (!freshRoom || freshRoom.status !== "playing" || freshRoom.currentRound !== roundIdx) {
      return;
    }

    const roundSubs = await tx
      .select()
      .from(roomSubmissions)
      .where(
        and(
          eq(roomSubmissions.roomId, roomRow.id),
          eq(roomSubmissions.roundIndex, roundIdx),
        ),
      )
      .all();

    // Mark players who didn't submit in time as timeout
    const finalizedByPlayer = new Map<string, typeof roomSubmissions.$inferSelect>();
    for (const s of roundSubs) {
      if (s.status === "accepted" || s.status === "timeout") {
        finalizedByPlayer.set(s.identityKey, s);
      }
    }

    for (const player of activePlayers) {
      if (!finalizedByPlayer.has(player.identityKey)) {
        const subId = `rsub_${crypto.randomUUID()}`;
        const timeoutRow = {
          id: subId,
          roomId: roomRow.id,
          roundIndex: roundIdx,
          promptId,
          identityKey: player.identityKey,
          rawInput: "",
          matchedAnswerId: null,
          matchedLabel: null,
          status: "timeout",
          baseTier: "stall",
          finalTier: "stall",
          basePoints: 0,
          finalPoints: 0,
          isCollision: false,
          isFirstDiscovery: false,
          effectiveFreq: null,
          wasFuzzy: false,
          matchReason: "Time expired before locking an answer.",
          submittedAt: now,
        };
        await tx.insert(roomSubmissions).values(timeoutRow);
        finalizedByPlayer.set(player.identityKey, timeoutRow);
        await tx
          .update(roomPlayers)
          .set({ statusLabel: "timeout" })
          .where(
            and(
              eq(roomPlayers.roomId, roomRow.id),
              eq(roomPlayers.identityKey, player.identityKey),
            ),
          );
      }
    }

    // Group accepted answers by matchedAnswerId to catch Collisions!
    const countByAnswer = new Map<string, number>();
    for (const sub of finalizedByPlayer.values()) {
      if (sub.status === "accepted" && sub.matchedAnswerId) {
        countByAnswer.set(
          sub.matchedAnswerId,
          (countByAnswer.get(sub.matchedAnswerId) ?? 0) + 1,
        );
      }
    }

    // Snapshot previous ranks
    const sortedBefore = activePlayers
      .slice()
      .sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
    const prevRankMap = new Map<string, number>();
    sortedBefore.forEach((p, idx) => prevRankMap.set(p.identityKey, idx + 1));

    for (const sub of finalizedByPlayer.values()) {
      if (sub.status !== "accepted" || !sub.matchedAnswerId) continue;
      const hitCount = countByAnswer.get(sub.matchedAnswerId) ?? 1;
      const isCollision =
        hitCount >= 2 && settings.collisionMode !== "classic";
      const adjusted = applyCollisionRule(
        sub.basePoints,
        isCollision,
        settings.collisionMode,
      );

      await tx
        .update(roomSubmissions)
        .set({
          isCollision,
          finalPoints: adjusted.finalPoints,
          finalTier: adjusted.finalTier,
        })
        .where(eq(roomSubmissions.id, sub.id));

      const p = activePlayers.find((x) => x.identityKey === sub.identityKey);
      if (p) {
        await tx
          .update(roomPlayers)
          .set({
            score: p.score + adjusted.finalPoints,
            lastRank: prevRankMap.get(p.identityKey) ?? 1,
          })
          .where(
            and(
              eq(roomPlayers.roomId, roomRow.id),
              eq(roomPlayers.identityKey, p.identityKey),
            ),
          );
      }
    }

    // Update prompt crowd counts atomically once per round
    const promptRow = await tx
      .select()
      .from(prompts)
      .where(eq(prompts.id, promptId))
      .get();
    if (promptRow) {
      await tx
        .update(prompts)
        .set({ totalPlays: promptRow.totalPlays + activePlayers.length })
        .where(eq(prompts.id, promptId));
      for (const [ansId, c] of countByAnswer.entries()) {
        const a = await tx
          .select()
          .from(answers)
          .where(eq(answers.id, ansId))
          .get();
        if (a) {
          await tx
            .update(answers)
            .set({ crowdCount: a.crowdCount + c })
            .where(eq(answers.id, ansId));
        }
      }
    }

    await tx
      .update(rooms)
      .set({
        status: "revealing",
        revealEndsAt: now + 12_000,
        version: freshRoom.version + 1,
        updatedAt: now,
      })
      .where(eq(rooms.id, roomRow.id));
  });
}

export async function maybeAdvanceExpiredRound(
  roomCode: string,
): Promise<typeof rooms.$inferSelect | null> {
  await ensureDbReady();
  const db = getDb();
  const room = await db
    .select()
    .from(rooms)
    .where(eq(rooms.code, roomCode.toUpperCase()))
    .get();
  if (!room) return null;
  const now = Date.now();

  // Give 2.5s grace buffer past roundEndsAt for in-flight Tier 2 Wikidata checks
  if (room.status === "playing" && room.roundEndsAt && now >= room.roundEndsAt + 2500) {
    await finalizeRoomRound(room);
    return (
      (await db.select().from(rooms).where(eq(rooms.id, room.id)).get()) ?? room
    );
  }

  return room;
}

export async function buildRoomSnapshot(
  roomRow: typeof rooms.$inferSelect,
  viewerIdentityKey: string | null,
) {
  await ensureDbReady();
  const db = getDb();
  const settings = JSON.parse(roomRow.settingsJson) as RoomSettings;
  const promptIds = JSON.parse(roomRow.promptIdsJson) as string[];

  const players = (
    await db
      .select()
      .from(roomPlayers)
      .where(eq(roomPlayers.roomId, roomRow.id))
      .all()
  ).sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);

  const playerMap = new Map(players.map((p) => [p.identityKey, p]));

  let currentPrompt: PublicPrompt | null = null;
  if (
    (roomRow.status === "playing" || roomRow.status === "revealing") &&
    promptIds[roomRow.currentRound]
  ) {
    const pid = promptIds[roomRow.currentRound];
    const pRow = await db.select().from(prompts).where(eq(prompts.id, pid)).get();
    if (pRow) {
      const count = (
        await db
          .select({ id: answers.id })
          .from(answers)
          .where(eq(answers.promptId, pid))
          .all()
      ).length;
      currentPrompt = serializePrompt(pRow, count);
    }
  }

  // Spoiler-free: ONLY send reveal results when status is `revealing` or `finished`
  let revealResults: Array<{
    identityKey: string;
    displayName: string;
    avatarProbeId: string;
    matchedLabel: string | null;
    rawInput: string;
    status: string;
    baseTier: TierId;
    finalTier: TierId;
    tierLabel: string;
    basePoints: number;
    finalPoints: number;
    isCollision: boolean;
    isFirstDiscovery: boolean;
    effectiveFreq: number | null;
    wasFuzzy: boolean;
    matchReason: string;
  }> = [];

  if (roomRow.status === "revealing") {
    const rSubs = (
      await db
        .select()
        .from(roomSubmissions)
        .where(
          and(
            eq(roomSubmissions.roomId, roomRow.id),
            eq(roomSubmissions.roundIndex, roomRow.currentRound),
          ),
        )
        .all()
    ).filter((s) => s.status === "accepted" || s.status === "timeout");

    // Reveal from most common (lowest pts) -> rarest (highest pts) for drama!
    rSubs.sort(
      (a, b) =>
        a.finalPoints - b.finalPoints ||
        (b.effectiveFreq ?? 1) - (a.effectiveFreq ?? 1),
    );

    revealResults = rSubs.map((s) => {
      const p = playerMap.get(s.identityKey);
      const ft = s.finalTier as TierId;
      return {
        identityKey: s.identityKey,
        displayName: p?.displayName ?? "Explorer",
        avatarProbeId: p?.avatarProbeId ?? "sputnik-seed",
        matchedLabel: s.matchedLabel,
        rawInput: s.rawInput,
        status: s.status,
        baseTier: s.baseTier as TierId,
        finalTier: ft,
        tierLabel: s.isCollision
          ? settings.collisionMode === "unique_only"
            ? "Collision (0)"
            : "Collision!"
          : TIERS[ft].label,
        basePoints: s.basePoints,
        finalPoints: s.finalPoints,
        isCollision: s.isCollision,
        isFirstDiscovery: s.isFirstDiscovery,
        effectiveFreq: s.effectiveFreq,
        wasFuzzy: s.wasFuzzy,
        matchReason: s.matchReason,
      };
    });
  }

  // Own finalized status during playing phase (no leaking other players' text!)
  let myRoundSubmission: {
    status: string;
    matchedLabel: string | null;
    basePoints: number;
    tierLabel: string;
  } | null = null;
  if (viewerIdentityKey && roomRow.status === "playing") {
    const mine = (
      await db
        .select()
        .from(roomSubmissions)
        .where(
          and(
            eq(roomSubmissions.roomId, roomRow.id),
            eq(roomSubmissions.roundIndex, roomRow.currentRound),
            eq(roomSubmissions.identityKey, viewerIdentityKey),
          ),
        )
        .all()
    ).find((s) => s.status === "accepted" || s.status === "timeout");

    if (mine) {
      const bt = mine.baseTier as TierId;
      myRoundSubmission = {
        status: mine.status,
        matchedLabel: mine.matchedLabel,
        basePoints: mine.basePoints,
        tierLabel: TIERS[bt].label,
      };
    }
  }

  // Match awards when finished
  let awards: {
    mvpDeepCut: {
      displayName: string;
      label: string;
      effectiveFreq: number | null;
      points: number;
    } | null;
    collisionCount: number;
    promptRecap: Array<{ promptId: string; promptText: string }>;
  } | null = null;

  if (roomRow.status === "finished") {
    const allSubs = (
      await db
        .select()
        .from(roomSubmissions)
        .where(eq(roomSubmissions.roomId, roomRow.id))
        .all()
    ).filter((s) => s.status === "accepted");

    const rarest = allSubs
      .slice()
      .sort((a, b) => (a.effectiveFreq ?? 1) - (b.effectiveFreq ?? 1))[0];
    const promptRows =
      promptIds.length > 0
        ? await db
            .select({ id: prompts.id, promptText: prompts.promptText })
            .from(prompts)
            .where(inArray(prompts.id, promptIds))
            .all()
        : [];
    const pTextMap = new Map(promptRows.map((p) => [p.id, p.promptText]));

    awards = {
      mvpDeepCut: rarest
        ? {
            displayName:
              playerMap.get(rarest.identityKey)?.displayName ?? "Explorer",
            label: rarest.matchedLabel || rarest.rawInput,
            effectiveFreq: rarest.effectiveFreq,
            points: rarest.finalPoints,
          }
        : null,
      collisionCount: allSubs.filter((s) => s.isCollision).length,
      promptRecap: promptIds.map((pid) => ({
        promptId: pid,
        promptText: pTextMap.get(pid) ?? "Prompt",
      })),
    };
  }

  const ranked = players.map((p, idx) => ({
    identityKey: p.identityKey,
    displayName: p.displayName,
    avatarProbeId: p.avatarProbeId,
    isHost: p.isHost,
    isReady: p.isReady,
    isSpectator: p.isSpectator,
    statusLabel: p.statusLabel,
    score: p.score,
    rank: idx + 1,
    rankDelta: p.score === 0 && roomRow.currentRound === 0 ? 0 : p.lastRank - (idx + 1),
    isMe: p.identityKey === viewerIdentityKey,
  }));

  return {
    serverNow: Date.now(),
    room: {
      id: roomRow.id,
      code: roomRow.code,
      status: roomRow.status,
      isPublic: roomRow.isPublic,
      settings,
      currentRound: roomRow.currentRound,
      totalRounds: settings.rounds,
      roundEndsAt: roomRow.roundEndsAt,
      revealEndsAt: roomRow.revealEndsAt,
      version: roomRow.version,
    },
    viewerJoined: Boolean(
      viewerIdentityKey && playerMap.has(viewerIdentityKey),
    ),
    viewerIsHost: Boolean(
      viewerIdentityKey && roomRow.hostIdentityKey === viewerIdentityKey,
    ),
    players: ranked,
    currentPrompt,
    myRoundSubmission,
    revealResults,
    awards,
  };
}

export async function selectRoomPrompts(settings: RoomSettings): Promise<string[]> {
  const chosen = await pickUnlimitedPromptIds(new Set(), settings.packId);
  // If host picked 10 rounds and pack/pool has >=10, top up cleanly
  if (chosen.length >= settings.rounds) {
    return chosen.slice(0, settings.rounds);
  }
  const extra = await pickUnlimitedPromptIds(new Set(chosen), settings.packId);
  return [...chosen, ...extra].slice(0, settings.rounds);
}

export function classifyRoomGuess(params: {
  priorFreq: number;
  crowdCount: number;
  totalPromptPlays: number;
  alphaWeight: number;
  isDecoyOverride: boolean;
  isLiveDiscovery: boolean;
}) {
  return classifyTier({
    priorFreq: params.priorFreq,
    crowdCount: params.crowdCount,
    totalPromptPlays: params.totalPromptPlays,
    alphaWeight: params.alphaWeight,
    isDecoyOverride: params.isDecoyOverride,
    isLiveDiscovery: params.isLiveDiscovery,
    isFirstDiscovery: params.crowdCount === 0,
  });
}
