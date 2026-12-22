import crypto from "node:crypto";

/**
 * Zero-dependency Ably REST + SSE adapter (Vercel serverless safe — avoids
 * pulling keyv/got/UMD bundles into Next.js Webpack or Edge builds).
 */
export function isAblyConfigured(): boolean {
  const key = process.env.ABLY_API_KEY;
  return Boolean(key && key.includes(":"));
}

function parseAblyKey(): { keyName: string; keySecret: string; fullKey: string } | null {
  const fullKey = process.env.ABLY_API_KEY;
  if (!fullKey || !fullKey.includes(":")) return null;
  const idx = fullKey.indexOf(":");
  return {
    keyName: fullKey.slice(0, idx),
    keySecret: fullKey.slice(idx + 1),
    fullKey,
  };
}

export function roomChannelName(code: string): string {
  return `googol:room:${code.toUpperCase()}`;
}

export async function publishRoomEvent(
  code: string,
  eventName: string,
  payload: Record<string, unknown>,
): Promise<boolean> {
  const parsed = parseAblyKey();
  if (!parsed) return false;
  try {
    const channel = encodeURIComponent(roomChannelName(code));
    const auth = Buffer.from(parsed.fullKey).toString("base64");
    const res = await fetch(
      `https://rest.ably.io/channels/${channel}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: eventName, data: payload }),
      },
    );
    return res.ok;
  } catch (err) {
    console.warn("Ably publish failed (falling back to polling):", err);
    return false;
  }
}

export async function createRoomTokenRequest(
  code: string,
  clientId: string,
): Promise<{
  sseUrl: string;
  token: string;
  channel: string;
} | null> {
  const parsed = parseAblyKey();
  if (!parsed) return null;
  try {
    const channel = roomChannelName(code);
    const ttl = 60 * 60 * 1000;
    const timestamp = Date.now();
    const nonce = crypto.randomBytes(12).toString("hex");
    const capability = JSON.stringify({ [channel]: ["subscribe"] });
    const signStr = [
      parsed.keyName,
      String(ttl),
      capability,
      clientId,
      String(timestamp),
      nonce,
      "",
    ].join("\n");
    const mac = crypto
      .createHmac("sha256", parsed.keySecret)
      .update(signStr)
      .digest("base64");

    const res = await fetch(
      `https://rest.ably.io/keys/${encodeURIComponent(parsed.keyName)}/requestToken`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keyName: parsed.keyName,
          ttl,
          timestamp,
          capability,
          clientId,
          nonce,
          mac,
        }),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { token?: string };
    if (!data.token) return null;
    const sseUrl = `https://realtime.ably.io/sse?channels=${encodeURIComponent(channel)}&v=1.2&access_token=${encodeURIComponent(data.token)}`;
    return { sseUrl, token: data.token, channel };
  } catch {
    return null;
  }
}
