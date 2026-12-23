/**
 * Deterministic canonicalizer & typo-tolerant matcher designed to eliminate
 * Krillion's #1 string-matching frustrations: leading articles ("The"),
 * diacritics ("Café" / "Cafe"), punctuation, plurals, and minor typos.
 */

const LEADING_ARTICLE_RE = /^(?:the|a|an)\s+/;
const COMBINING_MARKS_RE = /[\u0300-\u036f]/g;
const NON_ALNUM_RE = /[^a-z0-9\s]/g;
const MULTISPACE_RE = /\s+/g;

/** Words where stripping a trailing 's' would corrupt the proper noun */
const SINGULAR_EXCEPTIONS = new Set([
  "mars",
  "venus",
  "paris",
  "athens",
  "brussels",
  "species",
  "series",
  "cosmos",
  "chaos",
  "cactus",
  "octopus",
  "platypus",
  "hippopotamus",
  "rhinoceros",
  "albatross",
  "walrus",
  "ibis",
  "mantis",
  "loris",
  "iris",
  "lotus",
  "crocus",
  "narcissus",
  "hibiscus",
  "papyrus",
  "cypress",
  "chess",
  "glass",
  "brass",
  "swiss",
  "brie",
  "couscous",
  "hummus",
  "tapas",
  "churros",
  "noodles",
  "canvas",
  "atlas",
  "texas",
  "kansas",
  "laos",
  "bahamas",
  "cyprus",
  "mauritius",
  "honduras",
  "barbadoss",
  "barbados",
  "maldives",
  "seychelles",
  "philippines",
  "netherlands",
  "united states",
  "gas",
  "bus",
  "plus",
  "genus",
  "radius",
  "focus",
  "virus",
  "citrus",
  "fungus",
  "moss",
  "tennis",
  "golf",
  "skis",
  "news",
]);

export function normalizeInput(
  raw: string,
  options: { stripArticle?: boolean } = { stripArticle: true },
): string {
  let s = raw
    .normalize("NFKC")
    .normalize("NFD")
    .replace(COMBINING_MARKS_RE, "")
    .toLowerCase();

  s = s.replace(/&/g, " and ");
  s = s.replace(/['’`]/g, "");
  s = s.replace(/[-_–—/]/g, " ");
  s = s.replace(NON_ALNUM_RE, " ");
  s = s.replace(MULTISPACE_RE, " ").trim();

  if (options.stripArticle && s.includes(" ")) {
    const stripped = s.replace(LEADING_ARTICLE_RE, "").trim();
    // Preserve tautological titles like "the the"
    if (stripped.length > 0 && stripped !== "the" && stripped !== "a") {
      s = stripped;
    }
  }

  return s;
}

const QUALIFIER_PREFIX_RE = /^(?:mt|mount|river|lake|island of|city of)\s+/;
const QUALIFIER_SUFFIX_RE = /\s+(?:national park|wildlife sanctuary|tiger reserve|river|desert|lake|waterfall|falls|strait|mountain|volcano)$/;

/**
 * Strips unambiguous geographic qualifiers (e.g. "Mount Everest" -> "everest",
 * "Kaziranga National Park" -> "kaziranga") only when the core name stays >= 4 chars.
 */
export function stripGenericQualifier(key: string): string[] {
  const out: string[] = [];
  const p = key.replace(QUALIFIER_PREFIX_RE, "").trim();
  if (p && p !== key && p.length >= 4) out.push(p);
  const s = key.replace(QUALIFIER_SUFFIX_RE, "").trim();
  if (s && s !== key && s.length >= 4) out.push(s);
  if (p && p !== key) {
    const ps = p.replace(QUALIFIER_SUFFIX_RE, "").trim();
    if (ps && ps !== p && ps.length >= 4) out.push(ps);
  }
  return out;
}

/**
 * Generates normalized candidate keys for matching:
 * 1) stripped-article normalized key
 * 2) exact-article normalized key (handles "The The", "A Clockwork Orange")
 * 3) conservative singular/plural variants
 * 4) unambiguous qualifier variants ("Mt. Everest", "River Ganga", "... National Park")
 */
export function buildLookupVariants(raw: string): string[] {
  const variants = new Set<string>();
  const primary = normalizeInput(raw, { stripArticle: true });
  const withArticle = normalizeInput(raw, { stripArticle: false });

  if (primary) variants.add(primary);
  if (withArticle) variants.add(withArticle);

  const baseKeys = Array.from(variants);
  for (const key of baseKeys) {
    for (const v of singularizeVariants(key)) {
      variants.add(v);
    }
    for (const q of stripGenericQualifier(key)) {
      variants.add(q);
      for (const qv of singularizeVariants(q)) {
        variants.add(qv);
      }
    }
  }
  return Array.from(variants);
}

export function singularizeVariants(key: string): string[] {
  if (!key || SINGULAR_EXCEPTIONS.has(key)) return [];
  const parts = key.split(" ");
  const last = parts[parts.length - 1];
  if (last.length < 4 || SINGULAR_EXCEPTIONS.has(last)) return [];

  const out: string[] = [];
  const replaceLast = (next: string) => {
    const copy = parts.slice(0, -1);
    copy.push(next);
    return copy.join(" ");
  };

  if (last.endsWith("ies") && last.length > 4) {
    out.push(replaceLast(last.slice(0, -3) + "y"));
  } else if (last.endsWith("ves") && last.length > 4) {
    out.push(replaceLast(last.slice(0, -3) + "f"));
    out.push(replaceLast(last.slice(0, -3) + "fe"));
  } else if (
    /(ches|shes|sses|xes|zes|oes)$/.test(last) &&
    last.length > 4
  ) {
    out.push(replaceLast(last.slice(0, -2)));
    if (last.endsWith("oes")) {
      out.push(replaceLast(last.slice(0, -1)));
    }
  } else if (last.endsWith("s") && !last.endsWith("ss") && !last.endsWith("us") && !last.endsWith("is")) {
    out.push(replaceLast(last.slice(0, -1)));
  } else {
    // Also support singular input matching a plural canonical entry
    if (last.endsWith("y") && !/[aeiou]y$/.test(last)) {
      out.push(replaceLast(last.slice(0, -1) + "ies"));
    } else if (/(ch|sh|s|x|z)$/.test(last)) {
      out.push(replaceLast(last + "es"));
    } else {
      out.push(replaceLast(last + "s"));
    }
  }
  return out;
}

/** True if either string contains numeric tokens that must match exactly */
export function hasConflictingNumbers(a: string, b: string): boolean {
  const numsA = a.match(/\d+/g)?.join(",") ?? "";
  const numsB = b.match(/\d+/g)?.join(",") ?? "";
  return numsA !== numsB;
}

/** Optimal string alignment (Damerau-Levenshtein) distance */
export function damerauLevenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;

  const dp: number[][] = Array.from({ length: la + 1 }, () =>
    new Array<number>(lb + 1).fill(0),
  );

  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[la][lb];
}

export function maxAllowedEditDistance(key: string): number {
  const len = key.length;
  if (len <= 3) return 0;
  if (len <= 7) return 1;
  return 2;
}

export interface FuzzyCandidate {
  id: string;
  key: string;
  canonicalLabel: string;
  priorFreq: number;
}

export function findBestFuzzyMatch(
  normalizedQuery: string,
  candidates: FuzzyCandidate[],
): { candidate: FuzzyCandidate; distance: number } | null {
  const maxDist = maxAllowedEditDistance(normalizedQuery);
  if (maxDist === 0) return null;

  let best: { candidate: FuzzyCandidate; distance: number } | null = null;

  for (const cand of candidates) {
    if (Math.abs(cand.key.length - normalizedQuery.length) > maxDist) continue;
    if (hasConflictingNumbers(normalizedQuery, cand.key)) continue;

    // Require matching first character for short strings to prevent false swaps like "cat"->"bat"
    if (
      normalizedQuery.length <= 5 &&
      normalizedQuery[0] !== cand.key[0]
    ) {
      continue;
    }

    const d = damerauLevenshtein(normalizedQuery, cand.key);
    if (d === 0 || d > maxDist) continue;

    // Prefer smaller distance; break ties by higher familiarity prior
    if (
      !best ||
      d < best.distance ||
      (d === best.distance && cand.priorFreq > best.candidate.priorFreq)
    ) {
      best = { candidate: cand, distance: d };
    }
  }

  return best;
}
