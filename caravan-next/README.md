# Caravan v3 (Next.js + Workers + Supabase)

Culture-aware community platform for international students, rebuilt as a typed monorepo next to the single-file
prototype. Runs fully locally on seed data with no accounts or keys.

```
packages/shared   Types, facet parsing, ranking, cold-start ladder, matching (pure TS, unit-tested)
apps/worker       Cloudflare Worker API (/v1/*): Supabase store (forwards the member's JWT → RLS) or mock store
apps/web          Next.js 14 App Router + Tailwind: onboarding, feed, events, people, privacy
supabase/         Migrations (schema `cv`), seed, RLS test suite
```

## Run it

```bash
npm install
npm run dev:web            # http://localhost:3000 — mock API runs inside Next at /api/v1 (seed data)
npm test                   # shared ranking/matching tests
npm test -w @caravan/worker  # route tests against the mock store
npm run typecheck
npm run db:test            # needs local Postgres 16 + PostGIS: applies migrations + seed, runs RLS assertions
EXPORT_MOCK=1 npm run db:test   # also regenerates packages/shared/src/mock-data.json from seed.sql
```

Mock mode signs you in as a sample member (Ananya, MS CS at Georgia Tech). The Worker accepts
`x-mock-member: <uuid>` to switch (e.g. `…0003` Lucía, pre-arrival; `…0004` Wei, on STEM OPT in NYC); `?guest=1` = signed out.
In mock mode nothing is saved between requests (onboarding, privacy changes and RSVPs reset).

## Going live (not done yet, on purpose)

1. **Database.** The live Supabase project already has `public.profiles`, `public.feed_sources` and similar tables, so v3 lives in its
   own schema `cv`. Apply `supabase/migrations/*` (Supabase CLI `supabase db push`, or the SQL editor), then add `cv` under
   *Project Settings → API → Exposed schemas*. Don't run `seed.sql` against production: it creates sample users.
2. **Worker.** `cd apps/worker && wrangler secret put SUPABASE_URL && wrangler secret put SUPABASE_ANON_KEY`, set `MOCK = "0"` and
   `ALLOWED_ORIGINS` in `wrangler.toml`, `wrangler deploy`.
3. **Web.** Set `NEXT_PUBLIC_API_URL` to the Worker URL and call `setToken()` (lib/api.ts) with the Supabase session's access token.

## Design decisions

**Culture as lenses, not buckets.** `cv.lenses` are optional, situational context: holiday calendars (with active months),
housing norms, family context, regional hubs, languages and food practices. Each `user_lenses` row has its own `visibility`, plus `use_for_feed`
(private boost) and `use_for_matching` (opt-in; counts only when both people opted in). Onboarding lenses start private.
Matching weights interests, habits and languages far above lenses (lenses are capped at 8%).

**Composable facets.** Topics form a tree (`h1b → immigration`, `sublease → housing`). Filters are independent lists that
combine freely: topics (expanded to descendants), lenses, life stage, kind, distance or "whole metro", transit minutes,
free only, date range and sort. The URL is the source of truth; the same `parseFacets()` runs in the browser and the Worker.

**Ranking (Worker, `packages/shared/src/ranking.ts`).** Seven 0–1 signals: topic, lens (with in-season holiday boost),
proximity (exponential decay over the member's radius; campus/metro fallbacks), life-stage fit, trust (source × item),
freshness (feed: 48 h decay, evergreen flat; events: soon-but-not-today curve) and social proof. Sort modes re-weight
the signals rather than switching to a different algorithm. A diversity pass damps repeated authors, sources and kinds.
Every result carries short human-readable `reasons`.

**Cold-start ladder (`coldstart.ts`).** When strict filters return fewer than N results, relax one thing at a time:
radius ×2.5 → whole metro → lenses become a boost → topics move up one level → longer time horizon (events) /
evergreen guides (feed). Results from relaxed steps get a small penalty, and the response lists each relaxation so
the UI can say what it did.

**Privacy.**
- RLS decides which rows a member can read. `cv.profile_card()` decides which fields of a profile they see, using that member's
  `field_visibility` (`public | campus (verified) | connections | private`).
- Other members' `cv.profiles` rows are never selectable directly. Exact home points are never returned: match distance is rounded,
  cards show distance buckets, and non-exact events are snapped to about 1 km.
- Two-party helpers (`is_connected(a,b)` and the like) aren't callable by clients, so nobody can check whether two strangers are connected.
- Members can't raise their own `trust_score` or `verified_campus`. Blocks hide both people from each other everywhere.

**Sources over scraping.** `cv.sources` are curated or opt-in (campus calendars, official pages, ambassadors, community orgs,
newsletters), with curator-set trust. Defaults are on per metro or campus, and members can opt out per source (`user_sources.enabled = false`).

## Endpoints

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/catalog` | topics, lenses, interests, metros, campuses, sources |
| GET | `/v1/events` | facets: `topics lenses stages kinds sort radius near transit free from to cursor` |
| GET | `/v1/feed` | facets: `topics lenses stages kinds sort cursor` |
| GET | `/v1/matches` | people + existing/proposed pods (signed in) |
| POST | `/v1/onboarding` | `{ lifeStage, metroId, campusId?, interests[≥3], lenses? }` |
| GET/PATCH | `/v1/me/privacy` | field visibility, discoverable, location precision, lens + interest visibility |
| GET / POST | `/v1/sources`, `/v1/sources/:id` | list / opt in-out |
| POST | `/v1/interactions` | `save hide rsvp report click view` (hide/report feed into ranking) |

Signed-out GETs are cached at the edge for 60 s. Signed-in requests are never shared-cached.

## Not built yet
Auth UI (sign-in page / Supabase session wiring), posting and replies, creating pods and connection requests from the UI
(buttons are wired optimistically in mock mode), an ingest job for curated sources (should write `cv.feed_items` /
`cv.events` with the service role and precompute `transit_minutes_from_campus`), moderation tools.
