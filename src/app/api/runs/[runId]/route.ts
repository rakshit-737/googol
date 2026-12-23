import { eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDbReady, getDb, getLibsqlClient } from "@/db";
import { prompts, runs, submissions } from "@/db/schema";
import { getDayNumber } from "@/lib/engine/scheduler";
import { getSessionId } from "@/lib/session";
import { serializePrompt } from "@/lib/serialize";

export async function GET(
  _req: Request,
  context: { params: Promise<{ runId: string }> },
) {
  try {
    const { runId } = await context.params;
    const sessionId = await getSessionId();
    await ensureDbReady();
    const db = getDb();

    const runRow = await db.select().from(runs).where(eq(runs.id, runId)).get();
    if (!runRow) {
      return NextResponse.json({ error: "Run not found." }, { status: 404 });
    }
    if (!sessionId || runRow.sessionId !== sessionId) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const promptIds = JSON.parse(runRow.promptIdsJson) as string[];
    const promptRows = await db
      .select()
      .from(prompts)
      .where(inArray(prompts.id, promptIds))
      .all();
    const promptMap = new Map(promptRows.map((p) => [p.id, p]));

    const client = getLibsqlClient();
    const placeholders = promptIds.map(() => "?").join(", ");
    const countRes = promptIds.length
      ? await client.execute({
          sql: `SELECT prompt_id, COUNT(*) AS cnt FROM answers WHERE prompt_id IN (${placeholders}) GROUP BY prompt_id`,
          args: promptIds,
        })
      : { rows: [] };
    const ansCounts = new Map<string, number>();
    for (const r of countRes.rows) {
      ansCounts.set(String(r.prompt_id), Number(r.cnt ?? 0));
    }

    const finalizedSubs = (
      await db
        .select()
        .from(submissions)
        .where(eq(submissions.runId, runRow.id))
        .all()
    ).filter((s) => s.status === "accepted" || s.status === "timeout");

    return NextResponse.json({
      run: {
        id: runRow.id,
        mode: runRow.mode,
        dateUtc: runRow.dateUtc,
        dayNumber: runRow.dateUtc ? getDayNumber(runRow.dateUtc) : null,
        timerSeconds: runRow.timerSeconds,
        totalScore: runRow.totalScore,
        unassisted: runRow.unassisted,
        currentIndex: runRow.currentIndex,
        completedAt: runRow.completedAt,
      },
      prompts: promptIds
        .map((pid) => promptMap.get(pid))
        .filter((p): p is typeof prompts.$inferSelect => Boolean(p))
        .map((p) => serializePrompt(p, ansCounts.get(p.id) ?? 0)),
      completedSteps: finalizedSubs.map((s) => ({
        promptIndex: s.promptIndex,
        promptId: s.promptId,
        tier: s.tier,
        points: s.points,
        status: s.status,
      })),
    });
  } catch (err) {
    console.error("GET /api/runs/[runId] error:", err);
    return NextResponse.json(
      { error: "Failed to load run." },
      { status: 500 },
    );
  }
}
