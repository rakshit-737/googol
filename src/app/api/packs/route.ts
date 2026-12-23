import { asc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDbReady, getDb } from "@/db";
import { answers, packs, prompts } from "@/db/schema";

export async function GET() {
  try {
    await ensureDbReady();
    const db = getDb();
    const packRows = await db
      .select()
      .from(packs)
      .orderBy(asc(packs.sortOrder))
      .all();

    const promptRows = await db.select().from(prompts).all();
    const answerRows = await db
      .select({ promptId: answers.promptId })
      .from(answers)
      .all();

    const ansByPrompt = new Map<string, number>();
    for (const a of answerRows) {
      ansByPrompt.set(a.promptId, (ansByPrompt.get(a.promptId) ?? 0) + 1);
    }

    const result = packRows.map((pk) => {
      const packPrompts = promptRows.filter((p) => p.packId === pk.id);
      const totalAnswers = packPrompts.reduce(
        (sum, p) => sum + (ansByPrompt.get(p.id) ?? 0),
        0,
      );
      return {
        id: pk.id,
        slug: pk.slug,
        title: pk.title,
        description: pk.description,
        icon: pk.icon,
        scope: pk.scope,
        regionCode: pk.regionCode,
        isDailyEligible: pk.isDailyEligible,
        promptCount: packPrompts.length,
        answerCount: totalAnswers,
        samplePrompts: packPrompts.slice(0, 3).map((p) => p.promptText),
      };
    });

    return NextResponse.json({ packs: result });
  } catch (err) {
    console.error("GET /api/packs error:", err);
    return NextResponse.json(
      { error: "Failed to load packs." },
      { status: 500 },
    );
  }
}
