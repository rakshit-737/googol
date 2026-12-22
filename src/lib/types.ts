export type TierId =
  | "stall"
  | "echo"
  | "decoy"
  | "drifter"
  | "comet"
  | "nebula"
  | "googol";

export type GameMode = "daily" | "unlimited" | "practice" | "pack";

export type SubmissionStatus = "accepted" | "rejected" | "timeout";

export type PackScope = "global" | "regional" | "themed";

export type CategoryType =
  | "entity"
  | "taxon"
  | "work"
  | "place"
  | "concept"
  | "word";

export interface PromptContract {
  accepts: string;
  granularity: string;
  scope: string;
  exclusions: string;
  examples: string[];
}

export interface WikidataVerificationConfig {
  /** Allowed Wikidata class QIDs reachable via P31 (instance of), P279 (subclass of), or P171 (parent taxon) */
  allowedClasses: string[];
  /** Explicitly rejected QIDs (e.g. Q5 human, Q15632617 fictional character, etc.) */
  blockedClasses?: string[];
  /** Property checks: e.g. { property: "P17", allowedValues: ["Q145"] } or { property: "P106", allowedValues: [...] } */
  requiredProperties?: Array<{
    property: string;
    allowedValues?: string[];
    mustExist?: boolean;
    label?: string;
  }>;
  /** Optional minimum/maximum numeric rank or label check */
  requireTaxonRank?: string[];
  /** Human-readable explanation when an entity is real but misses the prompt constraint */
  constraintHint: string;
  /** Keyword fallback hint checked against Wikipedia/Wikidata description if claim traversal is sparse */
  descriptionMustMatchAny?: string[];
  descriptionMustNotMatchAny?: string[];
  /** Whether to traverse parent taxons (P171) */
  traverseTaxon?: boolean;
  /** Optional maximum entity label length in words */
  maxWords?: number;
}

export interface TierMeta {
  id: TierId;
  label: string;
  points: number;
  zone: string;
  emoji: string;
  color: string;
  badgeBg: string;
  description: string;
}

export interface ProbeDef {
  id: string;
  name: string;
  tagline: string;
  requirement: string;
  accent: string;
  icon: "satellite" | "sparkles" | "orbit" | "telescope" | "flame" | "crown";
}

export interface PublicPrompt {
  id: string;
  slug: string;
  packId: string;
  promptText: string;
  categoryDomain: string;
  categoryType: CategoryType;
  contract: PromptContract;
  totalPlays: number;
  answerCount: number;
}

export interface SubmitResult {
  submissionId: string;
  promptId: string;
  promptIndex: number;
  status: SubmissionStatus;
  accepted: boolean;
  tier: TierId;
  tierLabel: string;
  points: number;
  zone: string;
  matchedLabel: string | null;
  wikidataId: string | null;
  wasFuzzy: boolean;
  isDecoy: boolean;
  isFirstDiscovery: boolean;
  source: "seed" | "live_wikidata" | "dispute_approved" | null;
  effectiveFreq: number | null;
  crowdShare: number | null;
  priorFreq: number | null;
  crowdCount: number | null;
  totalPromptPlays: number;
  reason: string;
  latencyMs: number;
  distanceExponent: number;
  runTotalScore: number;
  runCompleted: boolean;
  nextIndex: number;
  cooldownMs?: number;
  unlockedProbes?: string[];
}
