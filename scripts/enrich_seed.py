#!/usr/bin/env python3
"""
Politely enriches answers in data/seed/googol_seed.json that are missing a
verified Wikidata QID (or description/sitelinks), respecting Wikimedia rate limits
(sequential requests, 0.45s pacing, Retry-After backoff, incremental checkpoints).

Usage:
  python3 scripts/enrich_seed.py
"""

from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

USER_AGENT = "GoogolTriviaSeedEnricher/1.0 (https://github.com/rakshit-737/googol)"
WIKI_API = "https://en.wikipedia.org/w/api.php"
WIKIDATA_API = "https://www.wikidata.org/w/api.php"

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEED_FILE = os.path.join(ROOT, "data", "seed", "googol_seed.json")


def http_get_json(url: str, max_retries: int = 5) -> dict[str, Any]:
    for attempt in range(max_retries):
        req = urllib.request.Request(
            url,
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code in (429, 502, 503, 504) and attempt < max_retries - 1:
                ra = exc.headers.get("Retry-After")
                wait = float(ra) if (ra and ra.isdigit()) else min(20.0, 2.0 * (2 ** attempt))
                print(f"  [backoff] HTTP {exc.code}, sleeping {wait:.1f}s...", file=sys.stderr, flush=True)
                time.sleep(wait)
                continue
            print(f"  [warn] HTTP {exc.code} for {url[:80]}", file=sys.stderr, flush=True)
            return {}
        except Exception as exc:
            if attempt < max_retries - 1:
                time.sleep(2.0 * (attempt + 1))
                continue
            print(f"  [warn] fetch failed: {exc}", file=sys.stderr, flush=True)
            return {}
    return {}


def fetch_wiki_batch(titles: list[str]) -> dict[str, dict[str, Any]]:
    params = {
        "action": "query",
        "format": "json",
        "redirects": "1",
        "prop": "pageprops|pageviews|description",
        "ppprop": "wikibase_item",
        "pvipdays": "60",
        "titles": "|".join(titles),
    }
    data = http_get_json(f"{WIKI_API}?{urllib.parse.urlencode(params)}")
    query = data.get("query", {})
    norm = {x["from"]: x["to"] for x in query.get("normalized", [])}
    redir = {x["from"]: x["to"] for x in query.get("redirects", [])}
    by_title: dict[str, dict[str, Any]] = {}
    for pg in query.get("pages", {}).values():
        if "missing" in pg:
            continue
        t = pg.get("title", "")
        qid = (pg.get("pageprops") or {}).get("wikibase_item")
        pv_vals = [v for v in (pg.get("pageviews") or {}).values() if isinstance(v, (int, float))]
        pv_annual = int(sum(pv_vals) * (365 / max(1, len(pv_vals)))) if pv_vals else 0
        by_title[t] = {
            "title": t,
            "qid": qid,
            "pageviews": pv_annual,
            "description": (pg.get("description") or "").strip(),
        }

    out: dict[str, dict[str, Any]] = {}
    for orig in titles:
        cur = redir.get(norm.get(orig, orig), norm.get(orig, orig))
        if cur in by_title:
            out[orig] = by_title[cur]
    return out


def fetch_wikidata_batch(qids: list[str]) -> dict[str, dict[str, Any]]:
    params = {
        "action": "wbgetentities",
        "format": "json",
        "ids": "|".join(qids),
        "props": "labels|descriptions|aliases|sitelinks",
        "languages": "en",
    }
    data = http_get_json(f"{WIKIDATA_API}?{urllib.parse.urlencode(params)}")
    out: dict[str, dict[str, Any]] = {}
    for qid, ent in (data.get("entities") or {}).items():
        if "missing" in ent:
            continue
        label = (ent.get("labels", {}).get("en") or {}).get("value")
        desc = (ent.get("descriptions", {}).get("en") or {}).get("value", "")
        aliases = [a.get("value", "") for a in ent.get("aliases", {}).get("en", []) if a.get("value")][:10]
        sitelinks = len(ent.get("sitelinks") or {})
        out[qid] = {
            "qid": qid,
            "label": label,
            "description": desc,
            "aliases": aliases,
            "sitelinks": sitelinks,
        }
    return out


def chunks(seq: list[str], size: int) -> list[list[str]]:
    return [seq[i : i + size] for i in range(0, len(seq), size)]


def save_seed(seed: dict[str, Any]) -> None:
    total_answers = sum(len(pr["answers"]) for pr in seed["prompts"])
    verified = sum(1 for pr in seed["prompts"] for a in pr["answers"] if a.get("wikidataId"))
    seed["generatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    seed["stats"] = {
        "packCount": len(seed["packs"]),
        "promptCount": len(seed["prompts"]),
        "answerCount": total_answers,
        "verifiedQidCount": verified,
    }
    tmp = SEED_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(seed, f, ensure_ascii=False, indent=2)
    os.replace(tmp, SEED_FILE)


def main() -> None:
    seed = json.load(open(SEED_FILE, "r", encoding="utf-8"))

    # Find all unique canonical labels lacking a verified Wikidata QID or description
    need_titles = sorted(
        {
            a["canonicalLabel"]
            for pr in seed["prompts"]
            for a in pr["answers"]
            if not a.get("wikidataId")
        }
    )
    print(f"Enriching {len(need_titles)} unique labels via polite Wikimedia batches...", flush=True)

    wiki_lookup: dict[str, dict[str, Any]] = {}
    t_batches = chunks(need_titles, 45)
    for idx, batch in enumerate(t_batches, 1):
        res = fetch_wiki_batch(batch)
        wiki_lookup.update(res)
        if idx % 10 == 0 or idx == len(t_batches):
            print(f"  Wiki: {idx}/{len(t_batches)} batches ({len(wiki_lookup)} hits)", flush=True)
        time.sleep(0.35)

    need_qids = sorted(
        {v["qid"] for v in wiki_lookup.values() if v.get("qid")}
    )
    print(f"Fetching Wikidata entities for {len(need_qids)} QIDs...", flush=True)

    wd_lookup: dict[str, dict[str, Any]] = {}
    q_batches = chunks(need_qids, 45)
    for idx, batch in enumerate(q_batches, 1):
        res = fetch_wikidata_batch(batch)
        wd_lookup.update(res)
        if idx % 10 == 0 or idx == len(q_batches):
            print(f"  Wikidata: {idx}/{len(q_batches)} batches ({len(wd_lookup)} hits)", flush=True)
        time.sleep(0.35)

    updated = 0
    for pr in seed["prompts"]:
        # Also deduplicate QIDs inside a prompt when two labels redirect to the same entity
        seen_qids = {a["wikidataId"] for a in pr["answers"] if a.get("wikidataId")}
        dedup_answers = []
        for a in pr["answers"]:
            if a.get("wikidataId"):
                dedup_answers.append(a)
                continue
            w = wiki_lookup.get(a["canonicalLabel"])
            if w:
                qid = w.get("qid")
                if qid and qid in seen_qids:
                    # Skip duplicate redirecting to an already-present entity in this prompt
                    continue
                wd = wd_lookup.get(qid) if qid else None
                a["wikidataId"] = qid
                if w["pageviews"] > 0:
                    a["baselinePageviews"] = w["pageviews"]
                if wd:
                    a["baselineSitelinks"] = wd["sitelinks"]
                    if wd["description"] and "disambiguation" not in wd["description"].lower():
                        a["explanation"] = wd["description"]
                    elif w["description"] and "disambiguation" not in w["description"].lower():
                        a["explanation"] = w["description"]
                    raw_aliases = list(a.get("aliases") or [])
                    if wd.get("label") and wd["label"].lower() != a["canonicalLabel"].lower():
                        raw_aliases.append(wd["label"])
                    raw_aliases.extend(wd.get("aliases", []))
                    seen_al = {a["canonicalLabel"].lower()}
                    clean_al = []
                    for al in raw_aliases:
                        ac = al.strip()
                        if ac and ac.lower() not in seen_al and len(ac) <= 60:
                            clean_al.append(ac)
                            seen_al.add(ac.lower())
                    a["aliases"] = clean_al[:12]
                elif w["description"] and "disambiguation" not in w["description"].lower():
                    a["explanation"] = w["description"]
                if qid:
                    seen_qids.add(qid)
                updated += 1
            dedup_answers.append(a)
        pr["answers"] = dedup_answers

    save_seed(seed)
    print(
        f"DONE! Enriched {updated} answers.\n"
        f"TOTALS: {seed['stats']['packCount']} packs, {seed['stats']['promptCount']} prompts, "
        f"{seed['stats']['answerCount']} answers ({seed['stats']['verifiedQidCount']} verified Wikidata QIDs).",
        flush=True,
    )


if __name__ == "__main__":
    main()
