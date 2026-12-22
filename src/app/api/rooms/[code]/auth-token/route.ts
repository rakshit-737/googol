import { NextResponse } from "next/server";
import { getIdentityContext } from "@/lib/auth/session";
import { createRoomTokenRequest, isAblyConfigured } from "@/lib/multiplayer/ably";

export async function POST(
  _req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  if (!isAblyConfigured()) {
    return NextResponse.json({ mode: "polling", tokenRequest: null });
  }
  const identity = await getIdentityContext();
  if (!identity.identityKey) {
    return NextResponse.json({ error: "Join room first." }, { status: 401 });
  }
  const tokenRequest = await createRoomTokenRequest(
    code.toUpperCase(),
    identity.identityKey,
  );
  return NextResponse.json({ mode: "ably", tokenRequest });
}
