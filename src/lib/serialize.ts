import type { prompts } from "@/db/schema";
import type { CategoryType, PromptContract, PublicPrompt } from "@/lib/types";

export function serializePrompt(
  p: typeof prompts.$inferSelect,
  answerCount: number,
): PublicPrompt {
  return {
    id: p.id,
    slug: p.slug,
    packId: p.packId,
    promptText: p.promptText,
    categoryDomain: p.categoryDomain,
    categoryType: p.categoryType as CategoryType,
    contract: JSON.parse(p.contractJson) as PromptContract,
    totalPlays: p.totalPlays,
    answerCount,
  };
}
