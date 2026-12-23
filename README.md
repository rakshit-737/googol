<div align="center">

<img src="./docs/assets/banner.svg" alt="Googol (10^100) — Verified Rarity Trivia" width="100%" />

# GOOGOL (`10¹⁰⁰`)

**Go deeper than the crowd. Actually get credited for it.**

A free, ad-free daily and unlimited rarity trivia game engineered to fix the core frustrations players report with Krillion — powered by **3-tier Wikidata verification**, **transparent Empirical Bayes scoring**, **forgiving matching**, and **global-first datasets**.

[![Docs Site](https://img.shields.io/badge/Docs-rakshit--737.github.io%2Fgoogol-22d3ee?style=for-the-badge&logo=githubpages&logoColor=060811)](https://rakshit-737.github.io/googol/)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge)](./LICENSE)
[![Next.js 15](https://img.shields.io/badge/Next.js-15.5-000000?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![Deploy with Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?style=for-the-badge&logo=vercel)](https://vercel.com/new/clone?repository-url=https://github.com/rakshit-737/googol)

[Interactive Docs & Rarity Lab](https://rakshit-737.github.io/googol/) · [How the Math Works](#empirical-bayes-rarity-math) · [Screenshots](#screenshots) · [Vercel Hosting Guide](#deploying-on-vercel) · [v2 Roadmap](#roadmap-v2)

</div>

---

## Why Googol?

Built directly around recurring player complaints from `r/Krillion` and web reviews:

| Area | Common Frustration | Googol's Fix |
| :--- | :--- | :--- |
| **Obscure Answers** | Valid niche picks rejected (*"Expertise Curse"*) | **Live Wikidata claim traversal** (clock paused!) + **1-click source disputes** with retroactive points |
| **Rarity Fairness** | Opaque AI vibes & one handpicked top answer | **Empirical Bayes math** blending Wikimedia pageviews, global sitelinks & live crowd picks — *any* ultra-rare pick can hit **100 pts** |
| **String Matching** | Fails on leading `"The"`, accents, plurals & typos | NFKC/diacritic folding, article stripping, **7,301 aliases** & number-safe Damerau-Levenshtein recovery |
| **Cultural Bias** | Heavy US skew & unfair regional rarity | Multi-language Wikidata sitelinks curb English bias; regional packs stay opt-in |
| **Rules Clarity** | Ambiguous granularity & sarcastic *"Too Clever"* | **Category Contract Chips** on every prompt + transparent **Decoy** spike detection |
| **Timer & UX** | 25s pressure, lag misses & expanding ads | **35s default** (+ Zen Untimed & 20s Hardcore), validation clock-freeze, **zero ads** |
| **Replayability** | Paywalled Unlimited & no answer sorting | **100% free Unlimited**, **17 free packs (incl. India Mega-Pack)**, & sortable/searchable **Atlas Explorer** |

---

## Cosmic Scale Tiers

Each run serves **7 open-ended prompts** (max **700 pts** → **Googol Horizon `10¹⁰⁰`**):

| Tier | Points | Cosmic Zone | Criteria |
| :--- | ---: | :--- | :--- |
| **Stall** | `0` | Launch Pad | Timeout, skip, or unverified guess |
| **Echo** | `10` | Low Orbit | Popular surface answer (`effectiveFreq ≥ 4.5%`) |
| **Decoy** | `20` | Lunar Trap | Crowd spike trap (`crowdShare ≥ 3 × priorFreq && ≥ 4.5%`) |
| **Drifter** | `35` | Asteroid Belt | Solid uncommon pull (`1.5% ≤ effectiveFreq < 4.5%`) |
| **Comet** | `60` | Kuiper Rim | Rare cut (`0.45% ≤ effectiveFreq < 1.5%`) |
| **Nebula** | `85` | Deep Space | Deep cut (`0.12% ≤ effectiveFreq < 0.45%`) |
| **One in a Googol** | `100` | Googol Horizon | Ultra-rare (`< 0.12%`) **or** verified **First Discovery** |

---

## Architecture

```mermaid
flowchart LR
    UI["Next.js 15 App Router UI"] --> API["Route Handlers + Zod"]
    API --> T1["Tier 1: Local Atlas (<5ms)<br/>NFKC · Aliases · Fuzzy"]
    T1 -->|miss| T2["Tier 2: Live Wikidata REST<br/>P31/P279/P171 (Clock Paused)"]
    T2 -->|miss| D["Tier 3: Source Dispute Queue<br/>(Retroactive Score Awards)"]
    T1 & T2 --> R["Empirical Bayes Rarity Engine<br/>(Sitelinks + Pageviews + Crowd)"]
    R --> DB[("SQLite (dev)<br/>Turso / Neon Postgres (prod)")]
```

### Empirical Bayes Rarity Math

```text
familiarity   = 0.45 * log10(effective_pageviews + 1)
              + 2.15 * log10(wikidata_sitelinks + 1)

effectiveFreq = (α * priorFreq + crowdCount) / (α + totalPlays)   # α = 40
```

- At **0 plays**, scores remain fair using global multi-language Wikidata sitelinks (missing pageviews are imputed smoothly so globally famous entities like *France* or *Ireland* never falsely score rare).
- At **scale**, live crowd frequencies naturally take over — and **Decoy** traps expose answers that spike far above baseline.
- Try the live sliders in the **[Interactive Rarity Lab](https://rakshit-737.github.io/googol/#simulator)**.

---

## Screenshots

| Launch Hub | Play Arena & Inline Disputes |
| :---: | :---: |
| <img src="./docs/assets/shot-home.png" alt="Googol Launch Hub" width="100%" /> | <img src="./docs/assets/shot-play.png" alt="Googol Play Arena" width="100%" /> |

| The Atlas Explorer | Flight Log Recap |
| :---: | :---: |
| <img src="./docs/assets/shot-atlas.png" alt="The Atlas Explorer" width="100%" /> | <img src="./docs/assets/shot-results.png" alt="Flight Log Recap" width="100%" /> |

---

## Dataset

Built via [`scripts/build_wikidata_seed.py`](./scripts/build_wikidata_seed.py) from live Wikipedia & Wikidata REST APIs and disambiguation-audited:

- **17 Free Packs:** 12 Global (*World Geography*, *Nature & Life*, *Global Table*, *Cosmos & Science*, *Arts, Games & Myth*, *History & Empires*, *Tech & Engineering*, *Sports & Athletics*, *Film, Lit & Pop*, *Craft & Design*, *Music, Pop & Stage*, *Cricket, Cars & Space*) + 5 opt-in Regional (**featured *India Mega-Pack*** with 18 prompts, *Asia Spotlight*, *Europe Deep Dive*, *Americas & Caribbean*, *Africa, MENA & Oceania*)
- **151 Prompts** across 14+ domains
- **10,210 Verified Answers** (`9,996` verified Wikidata QIDs — 97.9%) & **20,000+ Searchable Aliases**

---

## Quick Start (Local)

```bash
git clone https://github.com/rakshit-737/googol.git
cd googol
pnpm install
cp .env.example .env.local
pnpm db:seed        # seeds data/googol.db from data/seed/googol_seed.json
pnpm dev            # http://localhost:3000
```

### Scripts

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start Next.js development server |
| `pnpm build && pnpm start` | Build and serve production bundle |
| `pnpm seed:build` | Rebuild `data/seed/googol_seed.json` from Wikimedia REST APIs |
| `pnpm db:seed` | Idempotently seed SQLite database & rebuild alias index |
| `pnpm typecheck` | Run TypeScript type check (`tsc --noEmit`) |
| `pnpm lint` | Run ESLint |
| `pnpm test` | Run Vitest unit & integration suite |
| `pnpm test:e2e` | Run Playwright end-to-end suite (desktop + `390×844` mobile) |

### Dispute Moderation API

Players can challenge any rejected/missed answer with an `https://` reference URL. Approving a dispute adds the answer permanently to the Atlas and retroactively recalculates the player's run total and probe unlocks:

```bash
curl -X PATCH http://localhost:3000/api/admin/disputes/<DISPUTE_ID> \
  -H "Authorization: Bearer $ADMIN_REVIEW_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"approved","canonicalLabel":"Example","reviewerNote":"Verified source"}'
```

---

## Deploying on Vercel

This repo includes [`vercel.json`](./vercel.json) with strict security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).

1. Import `rakshit-737/googol` into [Vercel](https://vercel.com/new).
2. Configure environment variables from [`.env.example`](./.env.example):
   - `SESSION_SECRET` — long random string for HMAC session cookies
   - `ADMIN_REVIEW_TOKEN` — strong token protecting `/api/admin/disputes/[id]`
   - `ENABLE_LIVE_WIKIDATA=true` — enables Tier 2 live Wikidata discovery
   - `WIKIDATA_USER_AGENT` — descriptive User-Agent per Wikimedia policy
3. **Production persistence (Vercel-ready):** All runtime routes (`src/`) and `scripts/seed.ts` use async **`@libsql/client`** (`drizzle-orm/libsql`) with zero native `better-sqlite3` addons inside Vercel serverless bundles. Create a [Turso](https://turso.tech/) database, run `TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... pnpm db:seed`, add `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in Vercel env vars, and verify via `GET /api/health`.

---

## What's Included (v2 — Vercel-Native)

- **Cinematic Whole-Website Rocket Ascent & Adaptive Audio:** Every answer physically recoils and surges the entire website upward while rushing clouds, stars, cratered Moon, tumbling asteroids, ringed gas giant, icy comets, Milky Way nebula, and the golden `10¹⁰⁰` Googol Horizon portal downward past the viewport — paired with a persistent vertical `AltitudeRail`, bottom-edge thruster afterburner glow, edge plasma speed-lines, odometer score counters, and zero-MP3 **procedural Web Audio SFX + adaptive cosmic synth soundtrack** (starts muted, independent header toggles).
- **Email + Password Auth & Guest Migration:** Node 22 `crypto.scrypt` hashing (zero native addons on Vercel), opaque SHA-256 hashed DB sessions, email verification & password reset via Resend (dev console links locally), rate limits + lockout, CSRF `Origin` checks, `/account` profile & probe badge editor, and automatic guest-to-account progress merge.
- **Supernova Rooms (Simultaneous Multiplayer):** Shareable 6-char room codes, **Ably REST + native browser SSE** (zero client SDK bloat, automatic polling/`BroadcastChannel` fallback locally), **Collision Mode (`-50%` default)** / Unique-Only / Classic, live typing/verifying/locked presence, floating emoji reactions, sequential reveal flips, animated Race Leaderboard, and Galactic Podium with instant rematch.
- **Verified Global Leaderboards & Turso Ready:** Daily #, Best Run, Top Streaks & 1st Discoveries (`/leaderboard`, `Unassisted Only` filter, zero emails exposed), plus `scripts/migrate_sqlite_to_turso.ts` for 1-command migration to **Turso (LibSQL)** on Vercel.

---

## License & Attribution

- **Source Code:** [MIT License](./LICENSE) — Copyright © 2026 Rakshit (`rakshit-737`).
- **Seed Data:** Structured entity metadata from [Wikidata](https://www.wikidata.org/) (**CC0 1.0**); short descriptions & pageviews from [Wikimedia / Wikipedia](https://www.wikipedia.org/) (**CC BY-SA 4.0**).
