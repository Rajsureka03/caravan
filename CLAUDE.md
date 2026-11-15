# CLAUDE.md — Caravan

## 1. Project Overview & Goals
Caravan connects immigrants of every culture across the US, including international students. It covers people and connections, culture events, visa-sponsored jobs, a marketplace, and food & nightlife. The current work is a prototype-first redesign in the "Par Avion" airmail style. Its features get validated in a standalone prototype, then ported to the live app.

## 2. Tech Stack & Environment
- **Prototype:** vanilla JS single-page app in one HTML file. No framework and no bundler. Hash routes; state in `localStorage` under keys prefixed `caravan2.*`.
- **Live app:** static JS (`caravan-*.js`) on Cloudflare Workers at caravan-preview.rajsureka03.workers.dev, backed by Supabase (Postgres, Auth, Edge Functions).
- **Data pipelines:** Python 3 (`events-pipeline/collect.py`, `jobs_refresh_f1.py`, `make_geo.py`, `make_schools.py`) and Node (`make_flags.cjs`).
- **AI:** Claude API with model `claude-opus-5-5`, structured output via `output_config.format` (json_schema), `effort: "low"`, beta `server-side-fallback-2026-07-01` with `fallbacks: "default"`.
  - In the published artifact, AI runs through the runtime capabilities `sample`, `tts` and `dictation`.
- **Testing:** headless Chrome via Puppeteer scripts kept in the session scratchpad. There is no test suite in the repo.
- **Commands:**
  - Build the prototype: `cd "~/Downloads/Caravan Prototype/prototype-v2" && python3 build.py` (writes `index.html` and `artifact.html`).
  - Run locally: open `prototype-v2/index.html` in a browser.
  - Regenerate data: `python3 make_geo.py`, `python3 make_schools.py HD2024.csv`, `node make_flags.cjs`.
  - Refresh jobs: `cd jobs-pipeline && python3 jobs_refresh_f1.py`.
  - Rebuild the sponsor list (low disk): `cd jobs-pipeline && python3 jobs/build_sponsors_lowdisk.py`, which processes the DOL LCA quarterly files one at a time.
- **Repo:** private GitHub repo; `.gitignore` excludes node_modules, .wrangler, scrape caches, backups/ and secrets. Secrets live in `wrangler secret` / `supabase secrets`, never in files.
- **Environment constraint:** the disk is nearly full (~200–600 MB free). Avoid large caches and downloads, and stream big files.

## 3. Architecture & Directory Structure
```
Caravan Prototype/   (repo root; private GitHub repo)
├── prototype-v2/
│   ├── src.html            # ALL prototype UI, CSS and JS (edit this file only)
│   ├── build.py            # injects DATA, TOPO, GEO, SCHOOLS, FLAGS into src.html → index.html, artifact.html
│   ├── data.json           # jobs (1,257 F-1/H-1B-eligible)
│   ├── events.json         # events (desc ≤420 chars, end time)
│   ├── geo.json            # 242 countries (GeoNames) + major cities + 884 US cities ≥50k; country `lc` = main language
│   ├── schools.json        # 4,050 IPEDS schools [id,name,alias,city,state,lat,lon,size,level,web]
│   ├── flags.json          # flag-icons (MIT) SVGs
│   └── make_geo.py, make_schools.py, make_flags.cjs
├── caravan-*.js            # live app (jobs, market, auth, …)
├── supabase/
│   ├── migrations/         # 20261113_market_messaging.sql (applied), 20261114_listing_views.sql (NOT applied)
│   └── functions/market-followups/index.ts   # follow-up agent (NOT deployed)
├── events-pipeline/collect.py   # slim(), ADMIN filter, _dedupe_variants
├── backups/                # local-only snapshots (gitignored)
└── jobs-pipeline/          # copied from ~/Downloads/caravan 2/project/engineering on Nov 15, 2026 (this copy is canonical)
    ├── jobs_refresh_f1.py      # job collector + F-1/H-1B filter → jobs_f1.json, jobdocs/
    ├── probe_sponsor_boards.py # finds Greenhouse/Ashby/Lever boards for H-1B sponsors → extra_boards.json (66 boards)
    ├── jobs/build_sponsors_lowdisk.py → jobs/sponsors.json (DOL LCA FY2025+FY2026, 1.09M certified cases)
    └── jobdocs/                # 5 parts prepared for the live job board (NOT deployed)
```

**Data flow:**
- **Prototype:** pipelines → JSON files → `build.py` inlines them → `artifact.html`, published as a claude.ai artifact (KS87xTVHAsBKetnufp7sgm).
- **Live app:** browser → Supabase security-definer RPCs; the Edge Function runs on a cron with the service role.

## 4. Key Architectural Decisions & Constraints
- **Strict preservation rule:** do NOT alter, refactor or break existing homepage hero components, Supabase queries, Cloudflare Worker bindings, Google Maps initializations, or WebRTC connection logic. Keep existing file structures and component props intact.
- **No unapproved production changes:** never apply migrations, deploy functions or workers, or change the live site or Supabase without explicit user approval.
- **Supabase pattern:** RLS enabled with NO table policies. All access goes through `security definer` functions with `set search_path = public` and explicit `grant execute` per role.
- **Job eligibility rule (F-1/H-1B):** a job is shown only if either condition holds:
  - (a) the posting explicitly sponsors or accepts OPT/CPT, or is a YC "Will sponsor" job; or
  - (b) the employer's exact legal name has ≥10 entry-level DOL H-1B filings in the last 2 years AND the posting doesn't rule sponsorship out.
  - Brand-name-only matches and Hacker News comments are excluded.
- **Honesty:**
  - All sample data is labelled "Sample".
  - No fake auto-replies, no auto-accepted connections, no invented testimonials.
  - The AI follow-up agent must not invent facts, pressure users, or mention payment.
- **Registration:** school event pages (CampusLabs Engage, CampusGroups, Localist) block iframes, so they open in a pop-up and the user confirms. Luma events are embedded via `luma.com/embed/event/<slug>/simple`. Stamps are awarded only after confirmed registration and appear in the Profile page's Stamps section.
- **Voice:** "Say it out loud" uses only voices built into both macOS and Windows (`nativeVoice()`). Today's phrase is limited to languages with such voices.
- **Listing views:** each viewer counts once per listing and the seller's own views don't count. Totals are public (anon may call `market_view_counts`); who viewed is never exposed. The client counts a view after ≥60% visibility for 1.2 s.
- **Follow-up agent limits:** ≤1 follow-up per listing per viewer, ≤2 per viewer per day, a 24 h–7 day window after the view, and skipped if the viewer already messaged the seller or opted out.
- **UI conventions:**
  - Drawers share the `#evd` host (focus trap, Escape closes).
  - Focus is shown with outlines, not glows.
  - No pulsing or looping attention animations.
  - `[hidden]{display:none}` is global.
  - Stripe effects use background layers, not side borders.
- **Testing gotcha:** the sticky header intercepts Puppeteer clicks. Scroll targets into view first.
- **Scraping:** respect ToS. Runway (joinrunway.io) forbids scraping. Interstride needs a login. MyVisaJobs and H1BGrader block automation. The Ellis H-1B board is defunct.

## 5. Completed Work
- **Onboarding:**
  - all countries, then "Which city in X?" with alternate names and custom entry;
  - "Where do you live, or plan to live?" with a live-here / moving toggle;
  - university step (attending, applying or interested; 4,050 schools with nicknames).
- **Home:**
  - Today's phrase in the user's home language (34 languages);
  - two calendars, "Near you" and "From home: <country>", including home-country holidays;
  - event detail drawer;
  - Caravan companion: AI chat plus voice in the home language, Talk/Type modes, browser-speech fallback.
- **Events:**
  - "your network is going" plus notifications;
  - registration flow (Luma embed / pop-up confirm);
  - stamps on the Profile page.
- **People:**
  - connect animation (globe, flight arc, flag postmark);
  - country monument stamps;
  - messaging with Translate;
  - language keyboards (Hangul composer, RTL, "Write it in X" via Claude).
- **Jobs:**
  - 1,257 F-1/H-1B jobs (946 internships, 311 full-time);
  - On-campus filter with F-1 rules (8 CFR 214.2(f)(9)) and school student-employment links;
  - Intern and Full-time filters;
  - 66 extra sponsor boards.
- **Food & nightlife:**
  - restaurant-level deals ranked by campus proximity, then nationality;
  - reviews (stars, heart, like);
  - full filter set (cuisine, price, distance, hours, discounts, reviews, quality, good-for, saved, sort).
- **Buy & sell:**
  - working "List something" form with review moderation and "Your listings";
  - filters;
  - redesign (passport banner, Today's deals, tilt cards, hearts and likes);
  - trader profiles with buyer/seller reviews;
  - compact safety notice by the title;
  - public view counts;
  - follow-up agent demo (`fuRun`).
- **Fixes:**
  - negative view counts (signed shift, now `>>>`);
  - hidden mic showing;
  - GOOD lookup crash;
  - design-detector flags (glows, side stripes, pulsing).

## 6. Current State & Known Issues
- **Live app is behind the prototype:** it still shows 2,196 jobs under the old rule. The new `jobdocs/` are prepared but not deployed.
- **Migration not applied:** `supabase/migrations/20261114_listing_views.sql`.
- **Function not deployed or type-checked:** `supabase/functions/market-followups/index.ts` (Deno isn't installed locally). It assumes the `profiles(first_name, language)` and `messages(sender_id, recipient_id, body)` schemas; verify them before deploying.
- **Prototype-only features:** the follow-up agent, view counts, network "going", reviews and listings run on localStorage sample data.
- **Pre-existing design flag:** a dark-glow button shadow was left as-is.
- **Build Log artifact (FyJHXN8QbrEmCWRzq8YQzW) is stale.**
- **Data gaps:**
  - GeoNames attribution not yet displayed;
  - city lists include some sub-districts;
  - monument stamps exist for only a subset of countries (the rest fall back to a generic stamp).
- **Tooling:** "Send to Claude Project" isn't available on this account.

## 7. Immediate Next Steps
- [ ] With approval, deploy the 1,257-job `jobdocs/` to caravan-preview and verify counts and filters live.
- [ ] With approval, apply `20261114_listing_views.sql`, then run Supabase advisors and confirm RLS/grants.
- [ ] With approval, ship market-followups:
  - create the "Caravan Market" bot user;
  - `supabase secrets set ANTHROPIC_API_KEY=… MARKET_BOT_USER_ID=…`;
  - `supabase functions deploy market-followups --no-verify-jwt`;
  - schedule it hourly;
  - consider `claude-haiku-5-5` for cost.
- [ ] Port prototype features to the live app (view counts, follow-up message rendering with Ask seller / Not interested / Stop, opt-out RPC), following the preservation rule.
- [ ] Refresh the Build Log artifact for cofounders.
- [ ] Add GeoNames attribution; filter city sub-districts; draw more country monuments.
- [ ] Later (user said not yet): Runway partnership email.
