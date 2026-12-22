import crypto from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "googol_session";
const MAX_AGE_SEC = 60 * 60 * 24 * 365;

function getSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    "googol-local-dev-secret-change-in-production-v1"
  );
}

function sign(value: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(value)
    .digest("base64url");
}

function verify(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [sessionId, sig] = parts;
  if (!sessionId || !sig) return null;
  const expected = sign(sessionId);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return null;
    if (!crypto.timingSafeEqual(a, b)) return null;
    return sessionId;
  } catch {
    return null;
  }
}

export async function getSessionId(): Promise<string | null> {
  const store = await cookies();
  const raw = store.get(COOKIE_NAME)?.value;
  if (!raw) return null;
  return verify(raw);
}

export async function getOrCreateSessionId(): Promise<{
  sessionId: string;
  cookieValue?: string;
}> {
  const existing = await getSessionId();
  if (existing) return { sessionId: existing };

  const sessionId = `usr_${crypto.randomUUID()}`;
  return {
    sessionId,
    cookieValue: `${sessionId}.${sign(sessionId)}`,
  };
}

export const SESSION_COOKIE_CONFIG = {
  name: COOKIE_NAME,
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: MAX_AGE_SEC,
};
