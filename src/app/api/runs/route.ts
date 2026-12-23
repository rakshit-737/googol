import crypto from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady, getDb, getLibsqlClient } from "@/db";
import { prompts, runs, submissions } from "@/db/schema";
import {
  DEFAULT_TIMER_SECONDS,
  HARDCORE_TIMER_SECONDS,
} from "@/lib/engine/constants";
import {
  getDayNumber,
  getOrCreateDailySchedule,
  getTodayUtc,
  pickUnlimitedPromptIds,
} from "@/lib/engine/scheduler";
import { getAuthenticatedUser } from "@/lib/auth/session";
import {
  getOrCreateSessionId,
  SESSION_COOKIE_CONFIG,
} from "@/lib/session";
import { serializePrompt } from "@/lib/serialize";

const createRunSchema = z.object({
  mode: z.enum(["daily", "unlimited", "practice", "pack"]),
  packId: z.string().min(1).optional(),
  hardcore: z.boolean().optional(),
  restart: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createRunSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid run parameters", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { sessionId, cookieValue } = await getOrCreateSessionId();
    const auth = await getAuthenticatedUser();
    const userId = auth?.user.id ?? null;
    await ensureDbReady();
    const db = getDb();
    const { mode, packId, hardcore } = parsed.data;
    const dateUtc = mode === "daily" ? getTodayUtc() : null;
    const timerSeconds =
      mode === "practice"
        ? 0
        : hardcore
          ? HARDCORE_TIMER_SECONDS
          : DEFAULT_TIMER_SECONDS;

    let runRow: typeof runs.$inferSelect | undefined;
    let dayNumber: number | null = null;

    if (mode === "daily" && dateUtc) {
      const schedule = await getOrCreateDailySchedule(dateUtc);
      dayNumber = schedule.dayNumber;

      // Resume existing daily run for this session if already started
      const existing = await db
        .select()
        .from(runs)
        .where(
          and(
            eq(runs.sessionId, sessionId),
            eq(runs.mode, "daily"),
            eq(runs.dateUtc, dateUtc),
          ),
        )
        .orderBy(desc(runs.startedAt))
        .get();

      if (existing) {
        runRow = existing;
      } else {
        const id = `run_${crypto.randomUUID()}`;
        const newRun = {
          id,
          sessionId,
          userId,
          mode: "daily",
          dateUtc,
          packId: null,
          timerSeconds,
          promptIdsJson: JSON.stringify(schedule.promptIds),
          totalScore: 0,
          unassisted: true,
          currentIndex: 0,
          startedAt: Date.now(),
          completedAt: null,
        };
        await db.insert(runs).values(newRun);
        runRow = newRun;
      }
    } else {
      // Avoid repeating prompts from the player's last 3 runs
      const recentRuns = await db
        .select()
        .from(runs)
        .where(eq(runs.sessionId, sessionId))
        .orderBy(desc(runs.startedAt))
        .limit(3)
        .all();

      const excludeIds = new Set<string>();
      for (const r of recentRuns) {
        try {
          (JSON.parse(r.promptIdsJson) as string[]).forEach((pid) =>
            excludeIds.add(pid),
          );
        } catch {
          // ignore
        }
      }

      const chosen = await pickUnlimitedPromptIds(
        excludeIds,
        mode === "pack" ? packId : null,
      );
      if (chosen.length === 0) {
        return NextResponse.json(
          { error: "No prompts available for that selection." },
          { status: 404 },
        );
      }

      const id = `run_${crypto.randomUUID()}`;
      const newRun = {
        id,
        sessionId,
        userId,
        mode,
        dateUtc: null,
        packId: mode === "pack" ? (packId ?? null) : null,
        timerSeconds,
        promptIdsJson: JSON.stringify(chosen),
        totalScore: 0,
        unassisted: true,
        currentIndex: 0,
        startedAt: Date.now(),
        completedAt: null,
      };
      await db.insert(runs).values(newRun);
      runRow = newRun;
      if (dateUtc) dayNumber = getDayNumber(dateUtc);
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

    const orderedPrompts = promptIds
      .map((pid) => promptMap.get(pid))
      .filter((p): p is typeof prompts.$inferSelect => Boolean(p))
      .map((p) => serializePrompt(p, ansCounts.get(p.id) ?? 0));

    const res = NextResponse.json({
      run: {
        id: runRow.id,
        mode: runRow.mode,
        dateUtc: runRow.dateUtc,
        dayNumber,
        timerSeconds: runRow.timerSeconds,
        totalScore: runRow.totalScore,
        unassisted: runRow.unassisted,
        currentIndex: runRow.currentIndex,
        completedAt: runRow.completedAt,
      },
      prompts: orderedPrompts,
      completedSteps: finalizedSubs.map((s) => ({
        promptIndex: s.promptIndex,
        promptId: s.promptId,
        tier: s.tier,
        points: s.points,
        status: s.status,
      })),
    });

    if (cookieValue) {
      res.cookies.set(SESSION_COOKIE_CONFIG.name, cookieValue, {
        httpOnly: SESSION_COOKIE_CONFIG.httpOnly,
        sameSite: SESSION_COOKIE_CONFIG.sameSite,
        path: SESSION_COOKIE_CONFIG.path,
        maxAge: SESSION_COOKIE_CONFIG.maxAge,
      });
    }
    return res;
  } catch (err) {
    console.error("POST /api/runs error:", err);
    return NextResponse.json(
      { error: "Failed to initialize run." },
      { status: 500 },
    );
  }
}
