# Googol (`10¹⁰⁰`) — Rarity Trivia, Without the Broken Lists

A free, ad-free daily and unlimited rarity trivia web game engineered to solve the core frustrations players report with Krillion: missing obscure answers, opaque AI-vibe rarity, fragile string matching, US-centric bias, ambiguous category rules, intrusive ads, and paywalled unlimited play.

## Quick Start

```bash
pnpm install
cp .env.example .env.local
pnpm db:seed        # seeds data/googol.db from data/seed/googol_seed.json
pnpm dev            # http://localhost:3000
```

## Key Commands

| Command | Purpose |
| :--- | :--- |
| `pnpm dev` | Start Next.js dev server |
| `pnpm build && pnpm start` | Production build & server |
| `pnpm seed:build` | Rebuild `data/seed/googol_seed.json` from Wikipedia & Wikidata REST APIs |
| `pnpm db:seed` | Seed/refresh SQLite database (idempotent) |
| `pnpm typecheck` | Run `tsc --noEmit` |
| `pnpm lint` | Run ESLint |
| `pnpm test` | Run Vitest unit & integration tests |
| `pnpm test:e2e` | Run Playwright end-to-end tests |

## Architecture Highlights

- **3-Tier Hybrid Validation Engine (`src/lib/engine/validator.ts`)**:
  1. *Tier 1 (`<5ms`)*: Unicode/diacritic folding, leading-article stripping, plural/singular variants, 7,301 Wikidata aliases, and length-scaled Damerau-Levenshtein typo tolerance (numbers protected).
  2. *Tier 2 (Clock Paused)*: Live Wikidata REST entity lookup + `P31/P279/P171` claim traversal (`src/lib/engine/wikidata.ts`) with SQLite response caching and Wikimedia pageview lookup. Valid discoveries are persisted permanently as **First Discoveries (100 pts)**.
  3. *Tier 3*: Pluggable grounded verifier interface (`src/lib/engine/judge-adapter.ts`, disabled by default with `noopJudge` so v1 runs at $0 cost with zero hallucinations).
- **Transparent Empirical Bayes Rarity (`src/lib/engine/rarity.ts`)**: Blends global multi-language Wikidata sitelinks and Wikimedia pageviews with live crowd frequencies (`α = 40`), with transparent **Decoy** spike detection (`crowdShare >= 3 × priorFreq && >= 4.5%`).
- **Source-Backed Disputes (`/api/disputes` & `/api/admin/disputes/[id]`)**: Players attach an `https://` source URL to challenge any rejected/missed answer. Admin approval inserts the answer permanently and retroactively updates the player's submission, run total, and probe unlocks:

```bash
curl -X PATCH http://localhost:3000/api/admin/disputes/<DISPUTE_ID> \
  -H "Authorization: Bearer $ADMIN_REVIEW_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"approved","canonicalLabel":"Example","reviewerNote":"Verified source"}'
```

## Dataset

Built from live Wikimedia REST APIs via `scripts/build_wikidata_seed.py`:
- **6 free packs** (5 global daily-eligible + 1 opt-in regional *Asia Spotlight*)
- **45 prompts** across Geography, Nature, Food, Science, Tech, Arts & Music, Sports & Games, History, and Language
- **3,460 answers** & **7,301 aliases** (disambiguation-audited, zero US-only bias)
