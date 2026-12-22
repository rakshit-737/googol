import type { PromptContract } from "@/lib/types";

export interface JudgeVerdict {
  status: "accepted" | "rejected" | "inconclusive";
  reason: string;
  canonicalLabel?: string;
}

export interface GroundedJudgeInput {
  promptText: string;
  contract: PromptContract;
  userGuess: string;
  wikipediaSummary?: string;
}

/**
 * Tier 3 Grounded Verification Adapter Interface.
 *
 * By design, Googol NEVER asks an LLM to hallucinate facts from bare memory.
 * Any future provider must receive a fetched Wikipedia/Wikidata snippet as
 * grounding evidence alongside the prompt contract.
 *
 * Default v1 ships with `noopJudge` ($0 runtime cost, 100% deterministic).
 */
export interface GroundedJudgeAdapter {
  readonly name: string;
  verify(input: GroundedJudgeInput): Promise<JudgeVerdict>;
}

export const noopJudge: GroundedJudgeAdapter = {
  name: "none",
  async verify(): Promise<JudgeVerdict> {
    return {
      status: "inconclusive",
      reason: "Optional Tier 3 verifier is disabled.",
    };
  },
};

export function getJudgeAdapter(): GroundedJudgeAdapter {
  // Future opt-in providers (e.g. "gemini" | "openai") plug in here cleanly.
  return noopJudge;
}
