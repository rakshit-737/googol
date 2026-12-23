import { asc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDbReady, getDb, getLibsqlClient } from "@/db";
import { packs, prompts } from "@/db/schema";

export async function GET() {
  try {
    await ensureDbReady();
    const db = getDb();
    const client = getLibsqlClient();
    const [packRows, promptRows, countRes] = await Promise.all([
      db.select().from(packs).orderBy(asc(packs.sortOrder)).all(),
      db.select().from(prompts).all(),
      client.execute("SELECT prompt_id, COUNT(*) AS cnt FROM answers GROUP BY prompt_id"),
    ]);

    const ansByPrompt = new Map<string, number>();
    for (const row of countRes.rows) {
      ansByPrompt.set(String(row.prompt_id), Number(row.cnt ?? 0));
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
