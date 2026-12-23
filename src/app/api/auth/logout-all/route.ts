import { NextResponse } from "next/server";
import { verifySameOrigin } from "@/lib/auth/security";
import {
  AUTH_COOKIE_NAME,
  getAuthenticatedUser,
  revokeAllUserSessions,
} from "@/lib/auth/session";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await revokeAllUserSessions(auth.user.id);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
