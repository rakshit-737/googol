import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verifySameOrigin } from "@/lib/auth/security";
import {
  AUTH_COOKIE_NAME,
  revokeSessionByToken,
} from "@/lib/auth/session";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const store = await cookies();
  const raw = store.get(AUTH_COOKIE_NAME)?.value;
  if (raw) await revokeSessionByToken(raw);

  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
