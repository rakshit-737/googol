import { NextResponse } from "next/server";
import { getIdentityContext } from "@/lib/auth/session";
import { isAblyConfigured } from "@/lib/multiplayer/ably";
import {
  buildRoomSnapshot,
  maybeAdvanceExpiredRound,
} from "@/lib/multiplayer/engine";

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const room = await maybeAdvanceExpiredRound(code.toUpperCase());
    if (!room) {
      return NextResponse.json({ error: "Room not found." }, { status: 404 });
    }
    const identity = await getIdentityContext();
    const snapshot = await buildRoomSnapshot(room, identity.identityKey);
    return NextResponse.json({
      ...snapshot,
      realtimeMode: isAblyConfigured() ? "ably" : "polling",
    });
  } catch (err) {
    console.error("GET /api/rooms/[code] error:", err);
    return NextResponse.json(
      { error: "Failed to load room." },
      { status: 500 },
    );
  }
}
