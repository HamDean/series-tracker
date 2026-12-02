# Kiroku (記録) — Anime & Series Tracker

A personal anime and series tracker web app built with **React + TypeScript + Vite**, **Node + Express + TypeScript**, **SQLite (`node:sqlite`)**, and the **AniList GraphQL API** (no API key required).

Designed in the **Zen Index** visual style — fusing `polar-sh`'s airy centered minimalism with a warm Japanese Bauhaus palette (`#F6F4EE` washi paper, `#E6E1D7` warm sand, `#111111` ink, `#C84B20` vermilion accent, and pill progress gauges). See [DESIGN.md](./DESIGN.md) and [client/src/styles/tokens.css](./client/src/styles/tokens.css).

---

## Features
- **Add Anime & Series**: Live debounced AniList search with auto-filled cover art, genres, episode count, season/year, and community score — plus **Manual Entry** for non-anime series. `date_added` is always recorded automatically by the backend.
- **My List (Zen Index)**: Filter by status (`Watching`, `Completed`, `Plan to Watch`, `On Hold`, `Dropped`), genre, year, or title search; sort by date added, rating, or title; quick `+1` episode button; slide-over detail drawer to edit status, half-point ratings (`1.0–10.0`), progress, notes, or delete entries.
- **Seasonal & Upcoming Releases**: Browse **This Season**, **Next Season**, and **Upcoming** anime from AniList with one-click **Plan to Watch** and an **In List** badge for tracked titles.
- **Personalized Recommendations**: Weighted by your ratings (`8+` titles count most), blending AniList community recommendations and genre/tag affinity, filtered by a configurable minimum community score (default `75%+`), excluding anything already in your list, with a `"Because you liked X"` reason on every card.

---

## Prerequisites
- **Node.js 22.5+** (uses Node's built-in `node:sqlite`, no native C++ build tools required)

## Setup & Run

```bash
# 1. Install dependencies (root, server, and client)
npm install
npm install --prefix server
npm install --prefix client

# 2. Seed sample data for development
npm run seed

# 3. Start both backend (port 3001) and frontend (port 5173)
npm run dev
```

Open **http://localhost:5173** in your browser.

### Useful Scripts
- `npm run dev` — Run Express API (`:3001`) + Vite dev server (`:5173`) concurrently
- `npm run seed` — Populate SQLite (`server/data/kiroku.db`) with sample anime & series (opt-in for development only; never run on deploy)
- `npm run test` — Run backend Vitest tests (add-entry validation/duplicates + recommendation scoring/filtering)
- `npm run build` — Type-check and compile both `server/` and `client/`
- `npm start` — Run the production Express server (serves both `/api/*` and the built `client/dist` UI)

---

## Deploying for Free (Netlify + Turso Free SQLite)

Kiroku uses `@libsql/client`:
- **Local dev**: automatically uses local SQLite (`server/data/kiroku.db`).
- **Production (free forever)**: connects to a free hosted SQLite database on [Turso](https://turso.tech/) (no credit card required) via `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.

### 1. Create a Free SQLite Database on Turso
1. Sign up free at [app.turso.tech](https://app.turso.tech/) (GitHub login, no card).
2. Click **Create Database** (e.g. `kiroku-tracker`).
3. Click **Generate Token** (Read & Write) and copy:
   - `TURSO_DATABASE_URL` (`libsql://...turso.io`)
   - `TURSO_AUTH_TOKEN`

### 2. Deploy on Netlify (Recommended — Instant CDN, No Sleep)
1. Push this repo to your personal GitHub account.
2. In the [Netlify Dashboard](https://app.netlify.com/), click **Add new site → Import an existing project** and select your repo.
3. Netlify automatically reads [`netlify.toml`](./netlify.toml) (`client/dist` frontend + `netlify/functions/api.mts` Express wrapper).
4. Add environment variables **`TURSO_DATABASE_URL`** and **`TURSO_AUTH_TOKEN`** (scoped to **Functions**), then deploy.

*(A [`render.yaml`](./render.yaml) Blueprint is also included if you prefer Render Free.)*

---

## Architecture Overview

```text
├── DESIGN.md                      # Design system spec (Polar.sh × Warm Japanese Bauhaus)
├── server/
│   └── src/
│       ├── db/
│       │   ├── database.ts        # SQLite schema (anime_entry + anilist_cache)
│       │   └── seed.ts            # Idempotent sample data seed script
│       ├── clients/
│       │   └── anilistClient.ts   # AniList GraphQL client, rate limiter, SQLite cache + stale fallback
│       ├── validation/
│       │   └── entryValidation.ts # Zod schemas (half-point ratings, episode bounds, status enum)
│       ├── services/
│       │   ├── entryService.ts    # CRUD, filtering, sorting, duplicate protection
│       │   ├── seasonService.ts   # Current/next/upcoming season logic + in-list annotation
│       │   └── recommendationService.ts # Rating-weighted scoring, affinity, filtering, reasons
│       ├── routes/
│       │   ├── entries.ts         # /api/entries CRUD endpoints
│       │   └── discovery.ts       # /api/anilist/search, /api/seasons, /api/recommendations
│       └── tests/
│           ├── entries.test.ts    # Add-entry endpoint tests (auto date, 409 duplicates, ratings)
│           └── recommendations.test.ts # Weighting, exclusion, minScore, and reason tests
└── client/
    └── src/
        ├── styles/
        │   ├── tokens.css         # Single source of truth for all CSS variables
        │   └── global.css         # Zen Index layout, Bauhaus gauges, responsive rules
        ├── api/client.ts          # Typed fetch wrapper for backend API
        ├── components/            # Navbar, ProgressGauge, StatusPill, AddAnimeModal, EntryDetailDrawer
        └── pages/                 # MyListPage, SeasonsPage, RecommendationsPage
```

### AniList Caching & Resilience
All AniList GraphQL queries pass through `AniListClient`, which enforces a local sliding-window rate limit (80 req/min, safely under AniList's ~90 req/min limit) and persists responses in SQLite (`anilist_cache`). If AniList is temporarily unavailable or rate-limited, the client gracefully falls back to stale cached data with a non-blocking banner, or returns a clear retryable error state.
