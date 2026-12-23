import { describe, expect, it } from "vitest";
import {
  buildLookupVariants,
  damerauLevenshtein,
  findBestFuzzyMatch,
  normalizeInput,
} from "@/lib/engine/normalize";
import {
  classifyTier,
  computeFamiliarityIndex,
  computePoolPriorFreqs,
  getCosmicZone,
  scoreToDistanceExponent,
} from "@/lib/engine/rarity";
import { buildShareText, evaluateProbeUnlocks } from "@/lib/engine/stats";

describe("normalize & fuzzy matching", () => {
  it("strips leading articles, diacritics, punctuation, and normalizes ampersands", () => {
    expect(normalizeInput("The Platypus")).toBe("platypus");
    expect(normalizeInput("Café au lait")).toBe("cafe au lait");
    expect(normalizeInput("São Tomé & Príncipe")).toBe("sao tome and principe");
    expect(normalizeInput("  A  New   York-Times! ")).toBe("new york times");
  });

  it("preserves tautological titles like 'The The'", () => {
    expect(normalizeInput("The The")).toBe("the the");
  });

  it("builds safe singular/plural lookup variants without mangling proper nouns", () => {
    expect(buildLookupVariants("giraffes")).toContain("giraffe");
    expect(buildLookupVariants("countries")).toContain("country");
    expect(buildLookupVariants("wolves")).toContain("wolf");
    // Exceptions stay uncorrupted
    expect(buildLookupVariants("Mars")).toEqual(["mars"]);
    expect(buildLookupVariants("Platypus")).toEqual(["platypus"]);
    expect(buildLookupVariants("Species")).toEqual(["species"]);
  });

  it("strips unambiguous geographic qualifiers while preserving short core nouns", () => {
    expect(buildLookupVariants("Mt. Everest")).toContain("everest");
    expect(buildLookupVariants("River Ganga")).toContain("ganga");
    expect(buildLookupVariants("Kaziranga National Park")).toContain("kaziranga");
    expect(buildLookupVariants("Gobi Desert")).toContain("gobi");
    // Short remaining names stay intact ("Red Fort" must not become "red")
    expect(buildLookupVariants("Red Fort")).not.toContain("red");
  });

  it("recovers typos via Damerau-Levenshtein while protecting short strings and numbers", () => {
    expect(damerauLevenshtein("platipus", "platypus")).toBe(1);
    expect(damerauLevenshtein("platyups", "platypus")).toBe(1); // transposition

    const pool = [
      { id: "1", key: "platypus", canonicalLabel: "Platypus", priorFreq: 0.02 },
      { id: "2", key: "apollo 11", canonicalLabel: "Apollo 11", priorFreq: 0.1 },
      { id: "3", key: "cat", canonicalLabel: "Cat", priorFreq: 0.2 },
    ];

    expect(findBestFuzzyMatch("platipus", pool)?.candidate.id).toBe("1");
    // Never fuzzy-match Apollo 13 to Apollo 11
    expect(findBestFuzzyMatch("apollo 13", pool)).toBeNull();
    // Never fuzzy-match 3-letter words
    expect(findBestFuzzyMatch("bat", pool)).toBeNull();
  });
});

describe("Empirical Bayes rarity & cosmic tiers", () => {
  it("imputes missing pageviews from global Wikidata sitelinks", () => {
    const franceMissingPv = computeFamiliarityIndex(0, 428);
    const obscureItem = computeFamiliarityIndex(500, 3);
    expect(franceMissingPv).toBeGreaterThan(obscureItem + 3);
  });

  it("produces Zipf-calibrated priors spanning Echo to Googol", () => {
    const priors = computePoolPriorFreqs([
      { pageviews: 5_000_000, sitelinks: 400 },
      { pageviews: 1_500_000, sitelinks: 250 },
      { pageviews: 250_000, sitelinks: 120 },
      { pageviews: 40_000, sitelinks: 60 },
      { pageviews: 6_000, sitelinks: 25 },
      { pageviews: 800, sitelinks: 8 },
      { pageviews: 200, sitelinks: 3 },
      { pageviews: 50, sitelinks: 2 },
    ]);
    expect(priors[0]).toBeGreaterThan(priors[3] * 3);
    expect(priors[0]).toBeGreaterThan(priors[7] * 30);
  });

  it("detects crowd Decoy spikes transparently", () => {
    const res = classifyTier({
      priorFreq: 0.015,
      crowdCount: 12,
      totalPromptPlays: 100,
      alphaWeight: 40,
    });
    expect(res.tier).toBe("decoy");
    expect(res.isDecoy).toBe(true);
    expect(res.points).toBe(20);
    expect(res.reason).toContain("Crowd spike");
  });

  it("awards First Discovery (100 pts) on obscure unpicked valid answers", () => {
    const res = classifyTier({
      priorFreq: 0.0005,
      crowdCount: 0,
      totalPromptPlays: 200,
      alphaWeight: 40,
      isLiveDiscovery: true,
      isFirstDiscovery: true,
    });
    expect(res.tier).toBe("googol");
    expect(res.points).toBe(100);
    expect(res.isFirstDiscovery).toBe(true);
  });

  it("maps scores to cosmic zones and share text", () => {
    expect(scoreToDistanceExponent(0)).toBe(0);
    expect(scoreToDistanceExponent(700)).toBe(100);
    expect(getCosmicZone(690).label).toBe("Googol Horizon");

    const text = buildShareText({
      dayNumber: 42,
      mode: "daily",
      totalScore: 520,
      unassisted: true,
      tiers: ["googol", "nebula", "comet", "drifter", "decoy", "echo", "stall"],
      streak: 5,
    });
    expect(text).toContain("GOOGOL #42 — 520/700");
    expect(text).toContain("✓ Unassisted");
    expect(text).toContain("🔥 5d");
  });

  it("unlocks cosmic probes properly", () => {
    const unlocked = evaluateProbeUnlocks({
      existing: ["sputnik-seed"],
      totalRuns: 3,
      currentStreak: 3,
      bestRunScore: 610,
      totalDiscoveries: 1,
      hitGoogol: true,
    });
    expect(unlocked).toContain("voyager-spark");
    expect(unlocked).toContain("cassini-halo");
    expect(unlocked).toContain("jwst-prism");
    expect(unlocked).toContain("googolplex");
  });
});
