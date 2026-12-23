import { eq } from "drizzle-orm";
import { ensureDbReady, getDb } from "@/db";
import { wikidataCache } from "@/db/schema";
import type { WikidataVerificationConfig } from "@/lib/types";

const WIKIDATA_API = "https://www.wikidata.org/w/api.php";
const WIKI_SUMMARY_API = "https://en.wikipedia.org/api/rest_v1/page/summary";
const PAGEVIEWS_API =
  "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user";
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 2200;

function getUserAgent(): string {
  return (
    process.env.WIKIDATA_USER_AGENT ||
    "GoogolTrivia/1.0 (https://github.com/googol-trivia/googol)"
  );
}

interface WikidataClaim {
  mainsnak?: {
    datavalue?: {
      type?: string;
      value?: { id?: string } | string;
    };
  };
}

export interface WikidataEntity {
  id: string;
  label: string;
  description: string;
  aliases: string[];
  sitelinks: number;
  enWikiTitle: string | null;
  claims: Record<string, WikidataClaim[]>;
}

export interface LiveVerificationOutcome {
  matched: boolean;
  entity?: WikidataEntity;
  pageviews?: number;
  wikipediaSummary?: string;
  reason: string;
  entityFoundButWrongCategory?: boolean;
}

async function readCache<T>(key: string): Promise<T | null> {
  try {
    await ensureDbReady();
    const db = getDb();
    const row = await db
      .select()
      .from(wikidataCache)
      .where(eq(wikidataCache.cacheKey, key))
      .get();
    if (!row) return null;
    if (row.expiresAt < Date.now()) return null;
    return JSON.parse(row.payloadJson) as T;
  } catch {
    return null;
  }
}

async function writeCache(
  key: string,
  payload: unknown,
  ttlMs = CACHE_TTL_MS,
): Promise<void> {
  try {
    await ensureDbReady();
    const db = getDb();
    await db
      .insert(wikidataCache)
      .values({
        cacheKey: key,
        payloadJson: JSON.stringify(payload),
        expiresAt: Date.now() + ttlMs,
      })
      .onConflictDoUpdate({
        target: wikidataCache.cacheKey,
        set: {
          payloadJson: JSON.stringify(payload),
          expiresAt: Date.now() + ttlMs,
        },
      });
  } catch {
    // Non-fatal cache error
  }
}

async function fetchJsonWithTimeout<T>(url: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": getUserAgent(),
        Accept: "application/json",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractClaimIds(
  entity: WikidataEntity,
  property: string,
): string[] {
  const list = entity.claims[property] ?? [];
  const ids: string[] = [];
  for (const claim of list) {
    const val = claim.mainsnak?.datavalue?.value;
    if (val && typeof val === "object" && "id" in val && val.id) {
      ids.push(val.id);
    }
  }
  return ids;
}

export async function searchWikidataCandidates(
  query: string,
  limit = 5,
): Promise<Array<{ id: string; label: string; description: string }>> {
  const cacheKey = `search:${query.toLowerCase().trim()}:${limit}`;
  const cached = await readCache<
    Array<{ id: string; label: string; description: string }>
  >(cacheKey);
  if (cached) return cached;

  const url = `${WIKIDATA_API}?action=wbsearchentities&search=${encodeURIComponent(
    query,
  )}&language=en&format=json&limit=${limit}&uselang=en`;

  const data = await fetchJsonWithTimeout<{
    search?: Array<{ id: string; label?: string; description?: string }>;
  }>(url);
  if (!data?.search) return [];

  const results = data.search
    .filter((item) => Boolean(item.id && item.label))
    .map((item) => ({
      id: item.id,
      label: item.label ?? item.id,
      description: item.description ?? "",
    }));

  await writeCache(cacheKey, results);
  return results;
}

export async function fetchWikidataEntities(
  ids: string[],
): Promise<Record<string, WikidataEntity>> {
  const unique = Array.from(new Set(ids)).filter((id) => /^Q\d+$/.test(id));
  if (unique.length === 0) return {};

  const out: Record<string, WikidataEntity> = {};
  const missing: string[] = [];

  for (const id of unique) {
    const cached = await readCache<WikidataEntity>(`entity:${id}`);
    if (cached) {
      out[id] = cached;
    } else {
      missing.push(id);
    }
  }

  // Batch up to 40 IDs per request
  for (let i = 0; i < missing.length; i += 40) {
    const chunk = missing.slice(i, i + 40);
    const url = `${WIKIDATA_API}?action=wbgetentities&ids=${encodeURIComponent(
      chunk.join("|"),
    )}&props=labels|descriptions|aliases|claims|sitelinks&languages=en&format=json`;

    const data = await fetchJsonWithTimeout<{
      entities?: Record<
        string,
        {
          id?: string;
          missing?: string;
          labels?: { en?: { value: string } };
          descriptions?: { en?: { value: string } };
          aliases?: { en?: Array<{ value: string }> };
          sitelinks?: Record<string, { title: string }>;
          claims?: Record<string, WikidataClaim[]>;
        }
      >;
    }>(url);

    if (!data?.entities) continue;
    for (const raw of Object.values(data.entities)) {
      if (!raw.id || raw.missing !== undefined) continue;
      const entity: WikidataEntity = {
        id: raw.id,
        label: raw.labels?.en?.value ?? raw.id,
        description: raw.descriptions?.en?.value ?? "",
        aliases: (raw.aliases?.en ?? []).map((a) => a.value).slice(0, 12),
        sitelinks: raw.sitelinks ? Object.keys(raw.sitelinks).length : 0,
        enWikiTitle: raw.sitelinks?.enwiki?.title ?? null,
        claims: raw.claims ?? {},
      };
      out[entity.id] = entity;
      await writeCache(`entity:${entity.id}`, entity);
    }
  }

  return out;
}

export async function fetchWikipediaSummary(
  title: string,
): Promise<{ wikidataId: string | null; extract: string } | null> {
  const clean = title.trim().replace(/\s+/g, "_");
  const cacheKey = `summary:${clean.toLowerCase()}`;
  const cached = await readCache<{ wikidataId: string | null; extract: string }>(
    cacheKey,
  );
  if (cached) return cached;

  const url = `${WIKI_SUMMARY_API}/${encodeURIComponent(clean)}`;
  const data = await fetchJsonWithTimeout<{
    wikibase_item?: string;
    extract?: string;
    type?: string;
  }>(url);
  if (!data || data.type === "disambiguation") return null;

  const result = {
    wikidataId: data.wikibase_item ?? null,
    extract: data.extract ?? "",
  };
  await writeCache(cacheKey, result);
  return result;
}

export async function fetchTrailingPageviews(
  enWikiTitle: string | null,
): Promise<number> {
  if (!enWikiTitle) return 0;
  const article = encodeURIComponent(enWikiTitle.replace(/\s+/g, "_"));
  const cacheKey = `pv:${article.toLowerCase()}`;
  const cached = await readCache<number>(cacheKey);
  if (cached !== null) return cached;

  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const start = new Date(
    Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), 1),
  );
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}01`;

  const url = `${PAGEVIEWS_API}/${article}/monthly/${fmt(start)}/${fmt(end)}`;
  const data = await fetchJsonWithTimeout<{
    items?: Array<{ views?: number }>;
  }>(url);
  const total = (data?.items ?? []).reduce(
    (sum, item) => sum + (item.views ?? 0),
    0,
  );
  await writeCache(cacheKey, total);
  return total;
}

/**
 * Checks if `entity` reaches any target class QID via P31 (instance of),
 * P279 (subclass of), and optionally P171 (parent taxon) up to `maxDepth` hops.
 */
async function collectAncestorClasses(
  entity: WikidataEntity,
  traverseTaxon: boolean,
  maxDepth = 3,
): Promise<Set<string>> {
  const visited = new Set<string>();
  let frontier: string[] = [
    ...extractClaimIds(entity, "P31"),
    ...extractClaimIds(entity, "P279"),
    ...(traverseTaxon ? extractClaimIds(entity, "P171") : []),
  ];

  // Filter out huge noisy meta-classes so BFS stays tight and fast
  const skip = new Set(["Q35120", "Q16889133", "Q104098715", "Q488383"]);

  for (let depth = 0; depth < maxDepth && frontier.length > 0; depth++) {
    const nextBatch: string[] = [];
    for (const id of frontier) {
      if (!visited.has(id) && !skip.has(id)) {
        visited.add(id);
        nextBatch.push(id);
      }
    }
    if (nextBatch.length === 0 || depth === maxDepth - 1) break;

    const entities = await fetchWikidataEntities(nextBatch.slice(0, 25));
    const expanded: string[] = [];
    for (const parent of Object.values(entities)) {
      expanded.push(...extractClaimIds(parent, "P279"));
      if (traverseTaxon) {
        expanded.push(...extractClaimIds(parent, "P171"));
      }
    }
    frontier = expanded;
  }

  return visited;
}

export async function verifyEntityWithWikidata(
  rawInput: string,
  config: WikidataVerificationConfig,
): Promise<LiveVerificationOutcome> {
  if (process.env.ENABLE_LIVE_WIKIDATA === "false") {
    return {
      matched: false,
      reason: "Live Wikidata lookup is disabled in this environment.",
    };
  }

  if (
    config.allowedClasses.length === 0 &&
    (!config.descriptionMustMatchAny ||
      config.descriptionMustMatchAny.length === 0)
  ) {
    return {
      matched: false,
      reason: "No live verification rule configured for this prompt.",
    };
  }

  // Gather candidate QIDs via wbsearchentities + Wikipedia summary title lookup
  const [searchHits, summaryHit] = await Promise.all([
    searchWikidataCandidates(rawInput, 4),
    fetchWikipediaSummary(rawInput),
  ]);

  const candidateIds = new Set<string>(searchHits.map((h) => h.id));
  if (summaryHit?.wikidataId) candidateIds.add(summaryHit.wikidataId);

  if (candidateIds.size === 0) {
    return {
      matched: false,
      reason: `Couldn't find "${rawInput}" in Wikidata or Wikipedia.`,
    };
  }

  const entities = await fetchWikidataEntities(Array.from(candidateIds));
  const ordered = Array.from(candidateIds)
    .map((id) => entities[id])
    .filter((e): e is WikidataEntity => Boolean(e));

  const allowedSet = new Set(config.allowedClasses);
  const blockedSet = new Set(config.blockedClasses ?? []);
  let sawWrongCategoryEntity: WikidataEntity | null = null;

  for (const entity of ordered) {
    if (
      config.maxWords &&
      entity.label.trim().split(/\s+/).length > config.maxWords
    ) {
      continue;
    }

    const descLower = entity.description.toLowerCase();
    if (
      config.descriptionMustNotMatchAny?.some((kw) =>
        descLower.includes(kw.toLowerCase()),
      )
    ) {
      sawWrongCategoryEntity = sawWrongCategoryEntity ?? entity;
      continue;
    }

    // Check required taxon rank (P105) if specified (e.g. species Q7432)
    if (config.requireTaxonRank && config.requireTaxonRank.length > 0) {
      const ranks = extractClaimIds(entity, "P105");
      if (!ranks.some((r) => config.requireTaxonRank!.includes(r))) {
        sawWrongCategoryEntity = sawWrongCategoryEntity ?? entity;
        continue;
      }
    }

    // Check required property claims (e.g. country P17, continent P30, etc.)
    let propsOk = true;
    if (config.requiredProperties) {
      for (const req of config.requiredProperties) {
        const vals = extractClaimIds(entity, req.property);
        if (req.mustExist && vals.length === 0) {
          propsOk = false;
          break;
        }
        if (
          req.allowedValues &&
          req.allowedValues.length > 0 &&
          !vals.some((v) => req.allowedValues!.includes(v))
        ) {
          propsOk = false;
          break;
        }
      }
    }
    if (!propsOk) {
      sawWrongCategoryEntity = sawWrongCategoryEntity ?? entity;
      continue;
    }

    const ancestors = await collectAncestorClasses(
      entity,
      Boolean(config.traverseTaxon),
      3,
    );

    if (Array.from(ancestors).some((id) => blockedSet.has(id))) {
      sawWrongCategoryEntity = sawWrongCategoryEntity ?? entity;
      continue;
    }

    const classMatched =
      allowedSet.size > 0 &&
      (allowedSet.has(entity.id) ||
        Array.from(ancestors).some((id) => allowedSet.has(id)));

    const descMatched =
      !classMatched &&
      Boolean(
        config.descriptionMustMatchAny?.some((kw) =>
          descLower.includes(kw.toLowerCase()),
        ),
      );

    if (classMatched || descMatched) {
      const pageviews = await fetchTrailingPageviews(entity.enWikiTitle);
      return {
        matched: true,
        entity,
        pageviews,
        wikipediaSummary: summaryHit?.extract,
        reason: `Verified live via Wikidata (${entity.id}).`,
      };
    }

    sawWrongCategoryEntity = sawWrongCategoryEntity ?? entity;
  }

  if (sawWrongCategoryEntity) {
    const descSuffix = sawWrongCategoryEntity.description
      ? ` (${sawWrongCategoryEntity.description})`
      : "";
    return {
      matched: false,
      entityFoundButWrongCategory: true,
      reason: `Found "${sawWrongCategoryEntity.label}"${descSuffix}, but it doesn't fit: ${config.constraintHint}`,
    };
  }

  return {
    matched: false,
    reason: `No verified match for "${rawInput}". ${config.constraintHint}`,
  };
}
