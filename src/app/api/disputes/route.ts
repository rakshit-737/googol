import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady, getDb } from "@/db";
import { disputes, prompts } from "@/db/schema";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { getOrCreateSessionId, getSessionId, SESSION_COOKIE_CONFIG } from "@/lib/session";

const createDisputeSchema = z.object({
  submissionId: z.string().min(1).optional().nullable(),
  promptId: z.string().min(1),
  rawInput: z.string().trim().min(1).max(100),
  sourceUrl: z
    .string()
    .trim()
    .url("Please provide a valid URL (https://...)")
    .refine(
      (value) => {
        try {
          const parsed = new URL(value);
          return parsed.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "Source URL must use https://" },
    ),
  note: z.string().trim().max(400).optional().default(""),
});

export async function GET() {
  try {
    const sessionId = await getSessionId();
    if (!sessionId) {
      return NextResponse.json({ disputes: [] });
    }
    await ensureDbReady();
    const db = getDb();
    const rows = await db
      .select()
      .from(disputes)
      .where(eq(disputes.sessionId, sessionId))
      .orderBy(desc(disputes.createdAt))
      .all();

    const promptMap = new Map(
      (await db.select().from(prompts).all()).map((p) => [p.id, p.promptText]),
    );

    return NextResponse.json({
      disputes: rows.map((d) => ({
        id: d.id,
        promptId: d.promptId,
        promptText: promptMap.get(d.promptId) ?? "Unknown prompt",
        rawInput: d.rawInput,
        sourceUrl: d.sourceUrl,
        note: d.note,
        status: d.status,
        reviewerNote: d.reviewerNote,
        createdAt: d.createdAt,
        resolvedAt: d.resolvedAt,
      })),
    });
  } catch (err) {
    console.error("GET /api/disputes error:", err);
    return NextResponse.json(
      { error: "Failed to load disputes." },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createDisputeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid dispute payload.",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    await ensureDbReady();
    const db = getDb();
    const prompt = await db
      .select()
      .from(prompts)
      .where(eq(prompts.id, parsed.data.promptId))
      .get();
    if (!prompt) {
      return NextResponse.json({ error: "Prompt not found." }, { status: 404 });
    }

    const { sessionId, cookieValue } = await getOrCreateSessionId();
    const auth = await getAuthenticatedUser();
    const id = `dsp_${crypto.randomUUID()}`;
    const now = Date.now();

    await db.insert(disputes).values({
      id,
      submissionId: parsed.data.submissionId ?? null,
      promptId: parsed.data.promptId,
      sessionId,
      userId: auth?.user.id ?? null,
      rawInput: parsed.data.rawInput,
      sourceUrl: parsed.data.sourceUrl,
      note: parsed.data.note,
      status: "pending",
      createdAt: now,
    });

    const res = NextResponse.json(
      {
        dispute: {
          id,
          promptId: parsed.data.promptId,
          rawInput: parsed.data.rawInput,
          sourceUrl: parsed.data.sourceUrl,
          status: "pending",
          createdAt: now,
        },
      },
      { status: 201 },
    );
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
    console.error("POST /api/disputes error:", err);
    return NextResponse.json(
      { error: "Failed to submit dispute." },
      { status: 500 },
    );
  }
}
