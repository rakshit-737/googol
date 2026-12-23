import { NextResponse } from "next/server";
import { ensureDbReady, getLibsqlClient, isRemoteDbUrl, resolveDbUrl } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureDbReady();
    const client = getLibsqlClient();
    const url = resolveDbUrl();
    const [packsRes, promptsRes, answersRes] = await Promise.all([
      client.execute("SELECT COUNT(*) AS c FROM packs"),
      client.execute("SELECT COUNT(*) AS c FROM prompts"),
      client.execute("SELECT COUNT(*) AS c FROM answers"),
    ]);

    return NextResponse.json({
      ok: true,
      driver: "libsql",
      mode: isRemoteDbUrl(url) ? "turso-remote" : "local-file",
      counts: {
        packs: Number(packsRes.rows[0]?.c ?? 0),
        prompts: Number(promptsRes.rows[0]?.c ?? 0),
        answers: Number(answersRes.rows[0]?.c ?? 0),
      },
      realtimeConfigured: Boolean(process.env.ABLY_API_KEY),
      emailConfigured: Boolean(process.env.RESEND_API_KEY),
    });
  } catch (err) {
    console.error("GET /api/health error:", err);
    return NextResponse.json(
      { ok: false, error: "Database unavailable or unseeded." },
      { status: 500 },
    );
  }
}
