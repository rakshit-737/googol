import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDbReady, getDb } from "@/db";
import { runs } from "@/db/schema";
import { getSessionId } from "@/lib/session";

export async function POST(
  _req: Request,
  context: { params: Promise<{ runId: string }> },
) {
  try {
    const { runId } = await context.params;
    const sessionId = await getSessionId();
    if (!sessionId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    await ensureDbReady();
    const db = getDb();
    const runRow = await db.select().from(runs).where(eq(runs.id, runId)).get();
    if (!runRow || runRow.sessionId !== sessionId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (!runRow.completedAt && runRow.unassisted) {
      await db
        .update(runs)
        .set({ unassisted: false })
        .where(eq(runs.id, runId));
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
