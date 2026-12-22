import type { ProbeDef, TierId, TierMeta } from "@/lib/types";

export const RUN_PROMPT_COUNT = 7;
export const MAX_SCORE_PER_PROMPT = 100;
export const MAX_RUN_SCORE = RUN_PROMPT_COUNT * MAX_SCORE_PER_PROMPT;
export const DEFAULT_TIMER_SECONDS = 35;
export const HARDCORE_TIMER_SECONDS = 20;
export const MAX_ATTEMPTS_PER_PROMPT = 12;

export const TIERS: Record<TierId, TierMeta> = {
  stall: {
    id: "stall",
    label: "Stall",
    points: 0,
    zone: "Launch Pad",
    emoji: "⬛",
    color: "#64748B",
    badgeBg: "bg-slate-500/15 text-slate-300 border-slate-500/30",
    description: "No valid answer locked before launch window closed.",
  },
  echo: {
    id: "echo",
    label: "Echo",
    points: 10,
    zone: "Low Orbit",
    emoji: "🟦",
    color: "#60A5FA",
    badgeBg: "bg-blue-500/15 text-blue-300 border-blue-500/30",
    description: "High-familiarity answer everyone reaches for first.",
  },
  decoy: {
    id: "decoy",
    label: "Decoy",
    points: 20,
    zone: "Lunar Trap",
    emoji: "🟥",
    color: "#F43F5E",
    badgeBg: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    description:
      "Feels clever, yet spiked far above baseline because everyone tried the same trick.",
  },
  drifter: {
    id: "drifter",
    label: "Drifter",
    points: 35,
    zone: "Asteroid Belt",
    emoji: "🟩",
    color: "#34D399",
    badgeBg: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    description: "Solid pull that escapes the obvious surface crowd.",
  },
  comet: {
    id: "comet",
    label: "Comet",
    points: 60,
    zone: "Kuiper Rim",
    emoji: "🟪",
    color: "#A78BFA",
    badgeBg: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    description: "Genuinely rare pick beyond the inner system.",
  },
  nebula: {
    id: "nebula",
    label: "Nebula",
    points: 85,
    zone: "Deep Space",
    emoji: "🟧",
    color: "#FB923C",
    badgeBg: "bg-orange-500/15 text-orange-300 border-orange-500/30",
    description: "True deep cut that almost nobody pulled.",
  },
  googol: {
    id: "googol",
    label: "One in a Googol",
    points: 100,
    zone: "Googol Horizon",
    emoji: "🟨",
    color: "#F59E0B",
    badgeBg: "bg-amber-500/20 text-amber-300 border-amber-400/50",
    description:
      "Ultra-rare verified knowledge or a genuine First Discovery in the database.",
  },
};

export const TIER_ORDER: TierId[] = [
  "googol",
  "nebula",
  "comet",
  "drifter",
  "decoy",
  "echo",
  "stall",
];

export const COSMIC_ZONES: Array<{
  minScore: number;
  label: string;
  exponentLabel: string;
}> = [
  { minScore: 0, label: "Launch Pad", exponentLabel: "10⁰ m" },
  { minScore: 70, label: "Low Earth Orbit", exponentLabel: "10⁶ m" },
  { minScore: 150, label: "Lunar Orbit", exponentLabel: "10⁸ m" },
  { minScore: 240, label: "Asteroid Belt", exponentLabel: "10¹¹ m" },
  { minScore: 340, label: "Kuiper Rim", exponentLabel: "10¹³ m" },
  { minScore: 440, label: "Oort Cloud", exponentLabel: "10¹⁶ m" },
  { minScore: 530, label: "Milky Way Arm", exponentLabel: "10²¹ m" },
  { minScore: 615, label: "Observable Universe", exponentLabel: "10²⁷ m" },
  { minScore: 675, label: "Googol Horizon", exponentLabel: "10¹⁰⁰" },
];

export const PROBES: ProbeDef[] = [
  {
    id: "sputnik-seed",
    name: "Sputnik Seed",
    tagline: "Every deep-space telemetry log begins with one ping.",
    requirement: "Starter probe",
    accent: "#60A5FA",
    icon: "satellite",
  },
  {
    id: "voyager-spark",
    name: "Voyager Spark",
    tagline: "Cleared the inner gravity well.",
    requirement: "Complete 1 run or score 300+ pts",
    accent: "#34D399",
    icon: "sparkles",
  },
  {
    id: "cassini-halo",
    name: "Cassini Halo",
    tagline: "Steady orbital cadence across days.",
    requirement: "Reach a 3-day Daily streak",
    accent: "#A78BFA",
    icon: "orbit",
  },
  {
    id: "jwst-prism",
    name: "JWST Prism",
    tagline: "Spotted something faint in the noise.",
    requirement: "Hit your first One in a Googol (100 pts)",
    accent: "#F59E0B",
    icon: "telescope",
  },
  {
    id: "event-horizon",
    name: "Event Horizon",
    tagline: "Relentless weekly deep-space explorer.",
    requirement: "Reach a 7-day Daily streak",
    accent: "#F43F5E",
    icon: "flame",
  },
  {
    id: "googolplex",
    name: "Googolplex",
    tagline: "Charted territory beyond the known catalog.",
    requirement: "Score 600+ in a run or earn 5 First Discoveries",
    accent: "#22D3EE",
    icon: "crown",
  },
];

export const DAILY_EPOCH_UTC = "2026-12-01";
