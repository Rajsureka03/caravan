# CLAUDE.md — Caravan

## 1. Project Overview & Goals
Caravan connects immigrants of every culture across the US, including international students. It covers people and connections, culture events, visa-sponsored jobs, a marketplace, and food & nightlife. The current work is a prototype-first redesign in the "Par Avion" airmail style. Its features get validated in a standalone prototype, then ported to the live app.

## 2. Tech Stack & Environment
- **Prototype:** vanilla JS single-page app in one HTML file. No framework and no bundler. Hash routes; state in `localStorage` under keys prefixed `caravan2.*`.
- **Live app:** static JS (`caravan-*.js`) on Cloudflare Workers at caravan-preview.rajsureka03.workers.dev, backed by Supabase (Postgres, Auth, Edge Functions).
- **Data pipelines:** Python 3 (`events-pipeline/collect.py`, `jobs_refresh_f1.py`, `make_geo.py`, `make_schools.py`, `make_places.py`) and Node (`make_flags.cjs`).
- **AI:** Claude API with model `claude-opus-5-5`, structured output via `output_config.format` (json_schema), `effort: "low"`, beta `server-side-fallback-2026-07-01` with `fallbacks: "default"`.
  - In the published artifact, AI runs through the runtime capabilities `sample`, `tts` and `dictation`.
- **Testing:** headless Chrome via Puppeteer scripts kept in the session scratchpad. There is no test suite in the repo.
- **Commands:**
  - Build the prototype: `cd "~/Downloads/Caravan Prototype/prototype-v2" && python3 build.py countries-110m.json` (writes `index.html` and `artifact.html`; the argument is the globe topology file).
  - Run locally: open `prototype-v2/index.html` in a browser.
  - Regenerate data: `python3 make_geo.py`, `python3 make_schools.py HD2024.csv`, `node make_flags.cjs`, `python3 make_places.py` (OpenStreetMap places for every city, ~1 min per city; `python3 make_places.py "Atlanta, GA"` for one).
  - Refresh jobs: `cd jobs-pipeline && python3 jobs_refresh_f1.py`.
  - Rebuild the sponsor list (low disk): `cd jobs-pipeline && python3 jobs/build_sponsors_lowdisk.py`, which processes the DOL LCA quarterly files one at a time.
- **Repo:** private GitHub repo; `.gitignore` excludes node_modules, .wrangler, scrape caches, backups/ and secrets. Secrets live in `wrangler secret` / `supabase secrets`, never in files.
- **Environment constraint:** the disk is nearly full (~200–600 MB free). Avoid large caches and downloads, and stream big files.

## 3. Architecture & Directory Structure
```
Caravan Prototype/   (repo root; private GitHub repo)
├── prototype-v2/
│   ├── src.html            # ALL prototype UI, CSS and JS (edit this file only)
│   ├── build.py            # injects DATA, TOPO, GEO, SCHOOLS, FLAGS, PLACES into src.html → index.html, artifact.html
│   ├── data.json           # jobs (1,257 F-1/H-1B-eligible)
│   ├── events.json         # events (desc ≤420 chars, end time)
│   ├── geo.json            # 242 countries (GeoNames) + major cities + 884 US cities ≥50k; country `lc` = main language
│   ├── schools.json        # 4,050 IPEDS schools [id,name,alias,city,state,lat,lon,size,level,web]
│   ├── flags.json          # flag-icons (MIT) SVGs
│   ├── places.json         # OpenStreetMap restaurants/cafés, bars/clubs, music venues per city [name,lat,lon,kind,cuisine,addr,chain] (ODbL, credit shown)
│   └── make_geo.py, make_schools.py, make_flags.cjs, make_places.py
├── caravan-*.js            # live app (jobs, market, auth, …)
├── preview-site/src/routes/places.ts   # GET /api/places: live Google Places (New) text search, nearest first (NOT deployed; 503 until GOOGLE_PLACES_KEY)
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
- **Places & deals:** real places come from OpenStreetMap (stored, with credit) in the prototype and from Google Places fetched live on the site (Google's terms forbid storing anything but place IDs). Deals are never scraped from Instagram or other sites: only restaurants partnering with Caravan post them. The fictional VENUES deals are labelled as samples.
- **Scraping:** respect ToS. Runway (joinrunway.io) forbids scraping. Interstride needs a login. MyVisaJobs and H1BGrader block automation. The Ellis H-1B board is defunct.

## 5. Completed Work
- **Onboarding:**
  - all countries, then "Which city in X?" with alternate names and custom entry;
  - "Where do you live, or plan to live?" with a live-here / moving toggle;
  - university step (attending, applying or interested; 4,050 schools with nicknames).
- **Landing:** rounded "What's in the envelope" figures (1,000+), no exact counts.
- **Home:**
  - Today's phrase in the user's home language, with speaker and refresh icon buttons;
  - one culture calendar: each day lists "For you" (left) and "Every other culture" (right) side by side;
  - event detail drawer.
- **Ask Caravan** (top-right pill on every page): answers only from Caravan's data via page tools (`find_events`, `find_jobs`, `find_listings`, `find_places`, `find_people`), shows result cards, Talk button beside the input.
- **Feed** (nav tab): curated only, never user posts. Public Instagram/YouTube posts (restaurants, bars, festivals, meetups; `CURATED`, official embeds on tap, credited + linked, never downloaded) mixed with upcoming Caravan community events from the real listings (`evFeedItems`, I'm going / Details). Tabs For you / From home / Saved / 🔒 My journal. Curators add posts by link (`curOpen`). Live plan: YouTube Data API per city×culture×category + curator-picked Instagram posts.
- **My journal (private):** capture photos, video (≤90 s) or notes inside Caravan (in-app camera via getUserMedia/MediaRecorder, or choose a file); saved only for the user (IndexedDB in the prototype), never shared to the feed or other members (`jOpen`, `JCAM`).
- **Messages sidebar** (right edge of every page, v1 layout): rail with online avatars; panel with Online now / All messages, search, Calls availability, sample presence.
- **Deal tiers:** Postcard (everyone) → Airmail 30 → Express 80 → First Class 150 pts; +10 event registration, +20 attended (stamp), +15 connection you made; applies to every partner restaurant (`DEAL_TIERS`, `dealTier()`, `tierPanel()`).
- **Country stamps** draw the monument over the country's flag (`countryStamp()`).
- **Your network** (People + Jobs pages): mark jobs Considering / I applied (My jobs filter); connections see your job activity and event registrations; a switch turns sharing off (`netPanel()`, `JACT`, `jshare`). Connections' activity is sample data.
- **Ask Caravan actions:** send_message, request_meetup, connect_with, rsvp_event, open_page; voice starts from the mic pill; requests made while busy are queued.
- **Mobile (phase 1, ≤760 px):** one-row top bar (logo · Ask mic · messages · avatar), bottom tab bar (`.bnav`, `BNAV_IC`), messages full screen from the envelope, full-screen Feed reels, 16 px inputs (no iOS zoom), ≥40 px tap targets, safe-area insets, viewport-fit=cover + theme-color. Next phases: per-page layouts, bottom-sheet filters, swipe gestures, PWA manifest/install on the live site.
- **Services** (Market › Services, `#services`): library of help for newcomers in two halves, For students (move-in, airport pickup, academic support, cleaning, home meals, phone/bank/ID setup, summer storage) and For everyone (chef by cuisine, language teachers, translation, tax prep, childcare in your language, tailoring, event planning, barber & beauty, counselling, immigration attorneys; licensed ones flagged). Same-language/same-country providers first; Request (→ messages), Post what you need (community board), Offer a service. Ask Caravan tools `find_services`, `request_service`. Providers/requests are sample data (`SVC`, `SV_REQS`).
- **Write in any language:** ~100 languages, own keyboard (no on-screen keys), Convert via Claude; in messages and Ask Caravan.
- **Events:**
  - distance to each event (campus from IPEDS, or a venue on the map) and a Soonest / Nearest sort;
  - "your network is going" plus notifications;
  - registration flow (Luma embed / pop-up confirm);
  - stamps on the Profile page.
- **People:**
  - connect animation (globe, flight arc, flag postmark);
  - country monument stamps;
  - messaging with Translate.
- **Jobs:**
  - 1,257 F-1/H-1B jobs (946 internships, 311 full-time);
  - On-campus filter with F-1 rules (8 CFR 214.2(f)(9)) and school student-employment links;
  - Intern and Full-time filters;
  - 66 extra sponsor boards.
- **Food & nightlife:**
  - "Near you": real places from OpenStreetMap, nearest to your location / campus / city, 1–10 mi, Restaurants · Bars & nightlife · Music & shows; restaurants split into your culture (your country's food first, chains after) and every other culture; hearts, comments, Directions (Google Maps link);
  - sample partner deals below (fictional venues, labelled), ranked by nationality;
  - reviews (stars), heart with count, comments, save;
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
- **Share links live (Nov 18, 2026, caravan-preview version 54153891):** `preview-site/src/routes/share.ts` (POST /api/share for signed-in members, DELETE /api/share/<id>, GET /s/<id> share page with og:image/og:video, /s/<id>/<n> media). R2 bucket `caravan-shares` bound as `SHARE_BUCKET`, 30-day lifecycle rule on `s/`, `/s/*` in run_worker_first. Verified live with a test object (page tags, media 200/206, 404 after delete, 401 signed out). Still to do: add a rate-limit rule for POST /api/share; the website page doesn't have the v2 journal yet. When it's ported, set `window.CARAVAN_SHARE = { api: '/api/share', token }` so the share buttons use links. Backup of the old config: `backups/wrangler-pre-share.jsonc`.
- **Redesigned app live at /v2 (Nov 18, 2026, caravan-preview 53d1598d):** `build-site.sh` writes `site/v2/index.html` from `prototype-v2/index.html` and adds supabase-js and `window.CARAVAN_SHARE` (the member's Supabase token). Journal sharing on /v2 never saves files. Phones use the share menu with the real files. On computers, WhatsApp, Messages and Snapchat get `/s/` links whose preview is the photo, and Instagram publishes straight to the connected account. Members must be signed in to Caravan (Supabase, on `/`). The /v2 page's own sign-up is still the prototype's local account. `/connect-social` is a test page for linking Instagram.
- **No sign-in needed to share (Nov 18, caravan-preview 42c8da01, approved by the user):** the share window sends a random device key (`x-caravan-device`, stored in its localStorage) in place of a Supabase token. `whoIs()` in share.ts treats it as owner `dev:<sha256>`. Keyless uploads are limited to 40 per day per IP (R2 counters under `rl/`). Instagram links to that device key. Verified live: upload, then page, then photo, then delete (404 after).
- **Sharing from inside the claude.ai artifact (Nov 18, v82):** the artifact can't reach the internet and has no share menu. Its app buttons open `https://caravan-preview…/v2/share.html` (`preview-site/site/v2/share.html`) and hand it the files with postMessage. That window offers the phone share menu, a /s/ link (after a one-time Caravan sign-in in the window) or an Instagram post. Tested end to end with stand-ins; not yet confirmed inside claude.ai itself (pop-up and opener behaviour). Artifact files are only visible to artifact viewers, so they can't be used as share links.
- **Share menu fallback (Nov 18, caravan-preview 628427d0, approved):** the share window and the app use the share menu on phones only; computers always go by /s/ link (wa.me, sms:, snapchat.com/scan). If the phone menu fails, they fall back to the link route. Verified live end to end (all four apps, plus a phone-failure simulation), share pages show og:image, and a real Gmail send_message with an inline cid:att0 image succeeded. Instagram now uses the Instagram app ID 1819694409343806; OAuth/publish still awaits the user's own login test. Feed curated YouTube videos autoplay muted while on screen (`curAuto`).
- **Share screen inside the Share panel (Nov 18, caravan-preview c1e058d5, artifact v87, approved):** `jRelayEmbed` puts share.html in an iframe in `#jsh-emb` (device key from the app's `caravan2.device`, height via `caravanRelayH`), with a 9 s fallback button to the old pop-up (`jRelay`). share.html detects embedding (`EMB`/`HOST`), opens app links in a new tab, and polls Instagram status after connect. Tested headless against live, BUT inside claude.ai Chrome shows "This content is blocked" (claude.ai's frame policy blocks workers.dev), so artifact v88 calls `jRelay` (pop-up window) again; `jRelayEmbed` is kept but unused. Artifact v89: inside claude.ai, WhatsApp/Messages/Snapchat share IN the panel via the member's Google Drive connector (`jDriveShare`/`jDriveLink`: create_file with `$file`, folder for several photos, share_file anyoneWithLink reader, then wa.me / sms: / snapchat scan links). Instagram still uses the Caravan window. Drive create_file verified for real (test file trashed); share_file was blocked for me by the auto-mode classifier, so its response shape (`shareableLink`) is from the tool docs only.
- **Returning members (Nov 18, artifact v91, caravan-preview 8f176a33):** the account keeps the sign-up answers (`account.profile`, restored on login by `acRestoreProfile`), so login never re-runs onboarding. In claude.ai the account (salted hash only) is also kept in the viewer's private db doc `data/users/<id>/account` (`acPush`/`acPull`, capabilities `db` + `user`); a new device finds it and sends #start/#city/#school/#join to #login. Landing shows "Already signed up? Log in". Tested with a mocked db across fresh browser contexts.
- **Journal camera window (same deploy):** `preview-site/site/v2/camera.html` (served at /v2/camera). Inside claude.ai on a computer (camera blocked) `jCamStart` opens it with `?kind=&max=`; it posts the File(s) back to the opener's origin after a `caravanCamHello` handshake and `jAddFiles` feeds them through the #jfile change handler. Phones in claude.ai use the `capture` input (camera app). Web/live: in-page camera. Tested with Chrome's fake camera, all four modes.
- **Voice messages (Nov 18, artifact v92; live on /v2 since caravan-preview b2b7df9b, approved):** `msgComposer` has a mic button (`data-cmpmic`) → `msgMic()`: claude.ai dictation (shared namespace; `CB.dictTarget = 'msg'` routes words to `#cmp` via `msgHeard` and never calls `cbAsk`), else the browser's SpeechRecognition (`msgWebSpeech`, continuous). Listens in the thread's "Write in" language; fills the box for the member to check, then Send. Blocked-mic pop-up reused (`cbMicModal`, wording now "Caravan can hear you"). Tested both routes, computer + phone, and that Ask Caravan's mic still asks Caravan.
- **Safari: no settings to switch on (Nov 18, caravan-preview a821681b, approved):** `src/routes/voice.ts` adds POST /api/voice (Workers AI `@cf/openai/whisper-large-v3-turbo`, binding `AI` in wrangler.jsonc, 4 MB cap, 300/day per IP) and GET /api/where (Cloudflare's IP city). In the app, `useSrvVoice()` (Safari/iOS or no SpeechRecognition, on the site only) records with MediaRecorder (`recVoice`, silence auto-stop) for Ask Caravan (`cbSrvVoice`) and messages (`msgSrvVoice`); Safari's Siri-dependent recogniser is skipped, and a `service-not-allowed` error falls back to the server. Location: when exact location fails, `whereCity()` offers "Use <city>" and tucks the settings steps under "Or turn on exact location". Verified live: real speech (macOS `say`) transcribed word-for-word.
- **Ask Caravan agent (Nov 18, artifact v93+, website caravan-preview b187c41c, approved):** new tools `register_event` (rsvp + opens `regOpen` after the reply via `CB.after`), `invite_to_event`, `apply_job` (marks Considering + card linking the employer's application), `mark_job_applied`, `find_posts` (journal, tagged, curated feed), `save_post` (save/like), `send_photo` (journal postcard image into a Caravan chat), `share_post` (opens the Share panel). In claude.ai: `permsOnce()` asks for every permission in one dialog the first time a member is in the app. On the website: `cbRunServer` drives the loop through POST /api/guide (`src/routes/guide.ts`, Claude Opus 5.5, effort low, structured `{reply, show}`, fallbacks default, server-fixed system prompt + tool allow-list, 20/min and 300/day per IP); it answers 503 `not_configured` until the user adds ANTHROPIC_API_KEY in the Cloudflare dashboard. Tested with scripted model responses (all actions, phone + computer, website 3-step loop).
- **/v2 shares without sign-in (Nov 18, caravan-preview b476d219, artifact v90, approved):** the app's `jShareLink` and `jIg` send `jAuthH()` (device key `caravan2.device` plus the Supabase token when signed in), replacing the old "Sign in to Caravan to share" stop. Verified live on /v2: Snapchat, WhatsApp, Messages.
- **Twilio texting BUILT BUT OFF (user said don't activate):** `/api/social/sms` + `/api/social/sms/status` in social.ts; 503 `not_configured` until TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM (or TWILIO_MESSAGING_SERVICE_SID) are set; MMS to +1 numbers, link elsewhere, 20/day. The share screen shows "Or text it from Caravan" disabled with "isn't switched on yet".
- **Instagram live (keys set Nov 18); WhatsApp code live but off:** routes in `preview-site/src/routes/social.ts`; WhatsApp needs WHATSAPP_TOKEN, WHATSAPP_PHONE_ID and approved templates. Set secrets in the Cloudflare dashboard: `!`-run `wrangler secret put` saves an empty value.
- **(was) WhatsApp + Instagram sending written:** `preview-site/src/routes/social.ts`, wired in `src/index.ts`, bundle-checked and unit-tested with mocked Meta APIs. Routes: POST /api/social/whatsapp (template `journal_share` / `journal_share_video`, 20 per member per day), /api/social/instagram/{connect,callback,status,publish,disconnect} (tokens AES-GCM encrypted in R2 `social/ig/`). They return 503 until the secrets WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET are set. Share-dialog UI for them is still to build.
- **Social sharing without keys:** phones share real photos/videos via `navigator.share` (Messages, WhatsApp, Instagram, Snapchat in the share menu). Direct APIs need accounts: Instagram Graph API publishing (Meta app + App Review, Business/Creator accounts only), WhatsApp Cloud API (Meta Business number, templates; sends from Caravan's number), Twilio MMS (US/Canada), Snap Kit Creative Kit (client ID). iMessage has no API.
- **Google Places endpoint not deployed or compiled:** `preview-site/src/routes/places.ts` is wired in `src/index.ts` but untested (no esbuild/tsc locally) and needs `GOOGLE_PLACES_KEY` plus a rate-limit rule.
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
- [ ] With approval, set up Google Places (enable Places API (New), server key, `wrangler secret put GOOGLE_PLACES_KEY`, rate-limit rule), deploy, and point the live Food page at `/api/places`.
- [ ] Port Feed (journals need real storage + moderation, e.g. Supabase Storage or R2) and Ask Caravan to the live app.
- [ ] Refresh the Build Log artifact for cofounders.
- [ ] Add GeoNames attribution; filter city sub-districts; draw more country monuments.
- [ ] Later (user said not yet): Runway partnership email.

## Simple phone layout (Nov 18, 2026)
Phones only (max-width 760px); computers unchanged. In `prototype-v2/src.html`: `isMob()`, `mnavHTML()` (5 tabs: Home=#feed, Explore=#explore, + = `mCreate()` sheet, Inbox=#messages via `data-minbox`, You=#profile), `mStories()` (stories row on the feed: today's BeReal-style moment `data-mmoment` -> `mMoment()` = jOpen + jCamStart, then chats/online people `data-dm`), `explorePage()` (6 tiles `MTILES`, your plans, phrase), You-page shortcuts via aliases `#journal`/`#saved`/`#tagged`, `data-medit` toggles the profile form. On phones `appPage('home')` renders the feed. CSS block "Phones: simple" hides intro paragraphs/fine print, extra feed tabs and category chips, makes network activity a swipe row. Backup: `backups/src-pre-mobilesimple.html`.

## Post to your own social accounts (Nov 18, 2026)
Share panel (`jShareOpen`) now has "Post to your accounts": Instagram, YouTube, TikTok, Snapchat, Facebook, X, Threads, Pinterest, LinkedIn (`JPOST`, ordered by use via store `postUse`), then "Send in a chat" (Messages, WhatsApp). ig/sc keep `jShareApp`; the rest use `jPost()`: phones (top-level) -> share menu with the real files; phones in claude.ai -> Caravan share window (`share.html`, knows the new apps); computers -> platform upload/compose page opens in the tap + file saved (`jSaveFile`, claude.ai downloads capability), or on the Caravan site a link intent (fb/x/th/pin/li) whose preview is the photo. YouTube (and TikTok on computers) get a photo turned into a 1080x1920 clip (`jPhotoReel`, MediaRecorder, mp4 where supported). Own journal posts' "Share" is labelled "Post". Backups: `backups/src-pre-post.html`, `backups/share-pre-post.html`. share.html change needs a website deploy.

## Standalone website (Nov 18, 2026)
**https://caravan.rajsureka03.workers.dev** = the redesigned app as its own site (Worker `caravan`, folder `caravan-site/`; deploy there with `npx wrangler deploy`, `build.sh` rebuilds `site/` from `prototype-v2/index.html` and copies camera/share windows from `preview-site/site/v2/`). Route handlers are imported from `preview-site/src/routes` (one copy). Old site `caravan-preview` unchanged.
- Real accounts: Supabase Auth + `public.v2_members` (migration `supabase/migrations/20261118_v2_members.sql`, own-row RLS, no passwords). In `src.html`: `SITE()`, `siteJoin`, `siteLogin`, `sbSignedIn`, `sbPush`/`sbPull`; startup checks the saved session before the first route. Without `window.CARAVAN_SITE` (claude.ai) accounts work as before.
- First-time visitors (no account) go straight to `#start` ("Sign up · step 1 of 4", with Log in link), on the site and in claude.ai.
- To do in dashboards: Supabase Auth URL config (add the site URL for confirmation emails); optional Worker secrets ANTHROPIC_API_KEY, INSTAGRAM_APP_ID/SECRET; Meta callback `https://caravan.rajsureka03.workers.dev/api/social/instagram/callback`.

## Nov 18, 2026 (later): events menus, bell, no mic pop-up
- Events: "Upcoming events / My passport" replaced by Apple-style pull-down menus `evFilters()`: Location (area, current location, change city, order soonest/nearest) and Time (`EV_TIMES`, `evTimeOk`, remembered in store `evTime`). Passport opens from You / Home with "‹ All events" (`data-evview`).
- Network activity only under the bell (`bellBtn`, `bellOpen`, store `netSeen`); removed from People and Jobs pages.
- No microphone warning pop-up: `cbMicModal()` returns immediately (the mic just goes idle); "No microphone found" toasts removed.
- Computers: an Instagram-style layout (left sidebar, feed home, suggestions column) was tried and then removed at the user's request (Nov 18, 2026); computers keep the top bar. Removed version saved as `backups/src-instadesk-removed.html`.

## Paperclip AI back office (Nov 19, 2026)
Self-hosted Paperclip (paperclipai@2026.1117.0) on the founder's Mac: http://127.0.0.1:3100, data in `~/.paperclip`, start with `npx paperclipai@2026.1117.0 run`. Company "Caravan" (prefix CAR, $20/month budget), goal + project "Caravan app" with workspace `~/caravan-agents` (git worktree, branch `agents/work`), agents Caravan CEO / Product Engineer / Community & Growth (claude_local), ALL PAUSED, no routines. Rules in `~/caravan-agents/.claude/CLAUDE.md` and a blocklist in `.claude/settings.local.json` (enforcement inside Paperclip's runner unconfirmed). Agents never push or deploy; a person reviews their branches. Details: `ops/paperclip/README.md`. Not part of the member app.
- **Ask anything + Ask the Caravan team (Nov 19, 2026, artifact v107, caravan 21bbdfb4 + secret TEAM_BRIDGE_KEY, approved):** Ask Caravan answers any question (prompt in `cbIntro()` and `guide.ts`), tool `ask_team` → `teamAsk()` POST /api/team/ask (`caravan-site/src/team.ts`); answers via `teamPoll()` into thread "Caravan team". Website without ANTHROPIC_API_KEY: `cbFail` sends the question to the team. Paperclip agent **Member Help** (process adapter, `ops/paperclip/member-help/agent.mjs`) answers with Claude limited to WebSearch/WebFetch. Live-tested CAR-1/CAR-2. Open issues: collector launchd job not installed (needs founder's OK); company $20 budget blocks new work after unpriced subscription runs (CAR-3 blocked) — founder to choose remove budget or priced AI connection.
- **Website agent engine (Nov 19, 2026):** `/api/guide` (`preview-site/src/routes/guide.ts`) runs Claude when the `caravan` Worker has ANTHROPIC_API_KEY (added Nov 19, live-tested: message, register, general question) and falls back to Cloudflare Workers AI (`@cf/zai-org/glm-5.3-flash`, then `@cf/qwen/qwen3.8-27b`; `workersAiStep`, OpenAI-style tool calls converted to tool_use blocks) when it doesn't. GET /api/guide reports `engine`. Cofounder build log: claude.ai Doc "Caravan build log: Nov 18–19, 2026".
- **Voice listings + Apply Kit (Nov 20, 2026, artifact v112, caravan 639888eb, approved):** Ask Caravan tool `create_listing` (same rules as the form, team review before live). Apply Kit: `rsOpen` (resume upload: PDF via pdf.js 4.10.38 from cdnjs, or pasted text) → AI profile (`rsAI`: claude.ai `sample.json`, website POST /api/resume in `preview-site/src/routes/resume.ts`, Claude structured output, 60/day per connection) → member reviews (`rsReview`) → saved as `S.account.resume` (synced with the account; file only in IndexedDB `resume:file`). `jkitOpen(j)`: copy rows, tailored answers (cached per job), resume download, employer form, Jobright Autofill link (Jobright has no public API). Entry points: job cards `data-jkit`, Jobs banner `rsBanner()`, Profile `rsCard()`, `apply_job` opens the kit. Caravan never submits applications.
- **Apply Kit preview + agents running (Nov 20, 2026):** Paperclip CEO / Community & Growth / Product Engineer now run (older `claude_local` runner, Sonnet 5.5) 8 AM–12 PM daily via launchd `com.caravan.agent-hours` (`ops/paperclip/agent-hours/`). First outputs: CAR-9 two-week plan, CAR-10 welcome + restaurant outreach drafts, CAR-11 Explore tile text 15px on phones (applied in 48a7dbf, artifact v113, website caravan 0c446ffd).
- **Team inbox guards (Nov 20, 2026, artifact v114, caravan 056db51c, approved):** `looksGarbled` / `looksLikeAction` / `teamWorthy` in src.html: voice transcripts that are one word repeated are dropped ("Didn't catch that clearly"); `teamAsk` and the no-key fallback in `cbFail` never forward garbled text, actions or 1–2-word messages; `ask_team` description and both system prompts say the team answers questions only. Server: voice.ts drops low-confidence Whisper segments (no_speech_prob > 0.6, avg_logprob < -1.2, compression_ratio > 2.4) and repetitive text; team.ts returns 400 `unclear` for garbled text. Member Help's prompt points action requests to Ask Caravan and asks for a retype on garbled text. Live-tested.
- **Resume in chat + tailored resumes (Nov 20, 2026, artifact v116, caravan 836e06b9, approved):** `apply_job` without a resume shows an upload card in the Ask Caravan chat (`cbRsCard`, card kind `rs`, `rsFromFile` → `rsReview` → `cbRsDone` opens the Apply Kit). New tools `add_resume`, `find_strong_jobs` (`rsCandidates` keyword shortlist of 70 → Claude picks ≤10 with a "you" reason, `strongOpen` sheet, cached per resume version), `tailor_resume`. Apply Kit section "Your resume, tailored to this job" (`kitResume`, `rsAI('resume')`: only facts from the profile, reordered/reworded, dates kept) with PDF download (jsPDF 2.5.1 from cdnjs, `rsPdf`) and copy as text. Server: /api/resume actions `match` and `resume`. Entry points: Jobs banner and Profile "Jobs I'd be strong for".
- **Ask Caravan on CopilotKit (Nov 22, 2026; LIVE since caravan b6809f39, approved):** on the website Ask Caravan runs through CopilotKit: client `@copilotkit/core` 1.84.1 bundled to `prototype-v2/vendor/copilotkit-core-1.84.1.js` (esbuild IIFE, `window.CaravanCopilotKit`, copied to `site/vendor/` by `caravan-site/build.sh`, which also sets `window.CARAVAN_COPILOT`); `cbRunCopilot` registers the same tools (`ckSchema` wraps JSON Schema as Standard Schema) and context (`cbIntro()`), `cbRunCopilotOrServer` falls back to `cbRunServer` (/api/guide) if CopilotKit fails before any action. Server: `preview-site/src/routes/copilot.ts` (`@copilotkit/runtime` 1.84.1, BuiltInAgent `anthropic/claude-opus-5-5`, agent id `caravan`, only GET /info and POST /agent/caravan/run open; same-site, size caps, tool allow-list, no system messages or forwardedProps from the page, shares guide's 20/min + 300/day limits; telemetry off via process.env). `caravan-site/wrangler.jsonc` adds `compatibility_flags: ["nodejs_compat"]`. claude.ai artifact unchanged (still `sample`). Tested locally with a mock Anthropic API (2-step tool loop, cards, fallback, guards). Backups: `backups/src-pre-copilotkit.html`, `caravan-site-index-pre-copilotkit.ts`, `caravan-wrangler-pre-copilotkit.jsonc`, `caravan-build-pre-copilotkit.sh`, `preview-site-package-pre-copilotkit.json`.
- **Par Avion redesign (Nov 22, 2026; merged into prototype-v2-social-mobile and LIVE: website caravan b6809f39, artifact v118, approved):** every screen rebuilt inside the founders' design brief `prototype-v2/DESIGN.md` (rules for the work in `prototype-v2/redesign/BRIEF.md`). Built on top of the New look motion (design/fx-polish) and Ask Caravan on CopilotKit (ask-caravan-copilotkit). CSS per area in `prototype-v2/redesign/NN-area.css` (00-system, 10-home, 20-feed, 30-events, 40-jobs, 50-market, 60-people), inlined by `build.py` at `/*__REDESIGN__*/` (`<style id="rd-css">`). Shared classes: `.rd-toggle` (status pill, aria-pressed), `.rd-link`, `.rd-note`, `details.rd-how`. Rule: one red primary per card; status = toggle; method notes in "How this list works". Feed keeps YouTube's player whole (Caravan labels move below its title). "New look" switch moved bottom-right (round on phones). Preview artifact published separately. Backup of the pre-redesign app: `backups/src-pre-copilotkit.html` (main branch file) and the `prototype-v2-social-mobile` branch.

## Apple HIG enforcement (Nov 22, 2026, founders' decision)
**All UI work in this project follows Apple's universal Human Interface Guidelines inside the Par Avion look**, as written in
`prototype-v2/DESIGN.md` §10: 44px phone tap targets (24px minimum everywhere), no real text under 11px, rem for new font
sizes, a name on every control, meaning not by colour alone, reduced motion respected. Check UI changes against the installed
skill `.agents/skills/apple-hig/` (linked as `.claude/skills/apple-hig`). Liquid Glass only on floating chrome (top bar, phone tab bar, menus, Ask sheet, toasts, video controls; see DESIGN.md §10 and
`redesign/80-glass.css`, branch `design/liquid-glass-hybrid`), never on content cards; never bundle SF fonts/SF Symbols (licence) —
body text uses the system font stack. Audit tooling: scratchpad `hig/audit.mjs` (tap sizes,
names, contrast, tiny text, text zoom). Fixes applied in `prototype-v2/redesign/70-hig.css`. Text sizes are rem (Nov 22, 2026: 704 converted; text grows with the browser text-size setting, verified at 200%); fixed chrome and drawings (top bar, phone tab bar, date postmarks, avatars, badges, stamp captions) keep px. New CSS: rem for font sizes. Backup: `backups/src-pre-rem.html`.
- **Dark mode (Nov 22, 2026, branch `design/liquid-glass-hybrid`, `prototype-v2/redesign/90-dark.css`):** System/Light/Dark in Profile › Appearance (`caravanTheme.get/set`, store `caravan2.theme`, boot script before the first <style>). New CSS must use `--blue-fill`/`--red-fill`/`--ink-fill`/`--card` for backgrounds and `--blue`/`--red-text`/`--ink` for text; never `background:#fff` or `background:var(--blue)`. Dark scan: scratchpad `hig/dark-scan.mjs` (light surfaces + contrast on every screen). Backup: `backups/src-pre-dark.html`.
- **Live deploy (Nov 22, 2026, approved):** redesign + Apple HIG fixes + Liquid Glass hybrid + dark mode + Ask Caravan on CopilotKit merged (fast-forward) into `prototype-v2-social-mobile` and deployed: website caravan 1dcc296c, then b6809f39 (fix: CopilotKit sends the model's `reasoning` messages back; copilot.ts now drops reasoning/activity roles instead of refusing with bad_role). Rollback: `wrangler rollback 836e06b9-30f9-4cf2-8848-6f21114e84aa` (the Nov 20 version). claude.ai artifact v118. Verified live: all routes, telemetry off, real Claude answer through CopilotKit with job cards and no fallback.
- **Playful motion (Nov 23, 2026; LIVE: caravan 6811881e, artifact v119, approved):** `prototype-v2/redesign/95-motion.css` + `<script id="mo-js">` (MO:START…MO:END before </body>). Founders chose: build into Caravan (plain JS/CSS, no React/three.js), every effect plays once (no loops), keep the sign-up globe and glass-on-chrome rules. Effects: takeoff plane + contrail after sign-up/log-in (once per visit, hashchange from onboarding to app), stamp slam upgrade on `.stampfx` (frosted page, 2.2x/-16° spring, ink ripple), passport tilt + glare on `.prof-trip` (mouse only), heart burst on `data-rllike/nplike/mklike/mkheart`, paper plane + gold dashed trail on `data-go` (I'm going), cloche on food save `data-rvheart`, steam over restaurant cards (≤6 per visit), After hours mode when Food › Bars & nightlife or Music & shows is picked (obsidian cards, edge glow, bokeh and equalizer play once). Draws in `#mo-layer` overlay; click hooks read state in capture phase. Switches in the New look panel (`takeoff, stamp, heart, rsvp, food`); all off with reduced motion. Not built: 3D skyline diorama (no skyline data), three.js. Also fixed: `.np-21` notice in dark mode.
- **Ambient glass (Nov 23, 2026; merged into prototype-v2-social-mobile and LIVE: caravan 6811881e, artifact v119, approved):** founders chose the "ambient carve-out": glass on content cards on every page (auto-tagged `.amb-glass` / `.amb-glass-in` by `amb-js` from paper-coloured containers in #main and drawers; paper objects excluded by a SKIP list), continuous motion allowed ONLY for the background (`#amb` orbs, pause on hidden tab / 60 s idle; parallax dots; cursor glow; hover shimmer once; button ripple). Rules in `prototype-v2/DESIGN.md` §11 supersede the chrome-only glass line for content cards. Checked: 0 contrast failures light and dark, 60 fps scroll on Jobs (41 glass cards) incl. 4x CPU throttle in headless Chrome.
- **Paperclip six-agent team (Nov 23, 2026):** added Product (`50f07511`), Design (`a0672bdf`), Sales (`8740a29a`) next to CEO, Product Engineer, Community & Growth; Member Help separate. Phase 1 = glass UI + ambient + polish; Phase 2 (LinkedIn/Instagram/Facebook sign-ups) locked until a founder unlocks it; agents never post/send/scrape. Job descriptions in `ops/paperclip/agents/`; wake.sh wakes all six and files a CEO "Morning review" at 8 AM. See `ops/paperclip/README.md`.
- **Live deploy (Nov 23, 2026, approved):** text sizes in rem + playful motion + ambient glass + Paperclip notes, fast-forwarded into `prototype-v2-social-mobile`; website caravan 6811881e (rollback: `wrangler rollback b6809f39-de97-423d-bb12-b2a7b3479d4d`), claude.ai artifact v119. Verified live: new layers served, all routes, real Ask Caravan answer through CopilotKit, no errors.
- **Arena prototype track (Nov 23, 2026):** founders' 3D multi-level sports arena brief added to all six Paperclip job descriptions as a separate Phase 1 prototype track (`arena/` on its own branch; live app unchanged until founders switch). Brief: `ops/paperclip/briefs/2026-11-23-ceo-3d-arena.md`.
- **School advisor (Nov 23, 2026; LIVE since caravan ff5b3dc5, approved):** founders' "UniShield" brief built into Ask Caravan. `advOpen(opener, schoolName, question)` (kit window), `advCard` (Caravan's own SVG card: hashed school-tinted theme, generic campus building, advisor with jersey "01" = International Orientation, "Answers from .edu" shield, nameplate with domain; NO official mascots/logos/wordmarks/"verified" claims, per PRODUCT.md), `advAsk` → POST /api/advisor (`preview-site/src/routes/advisor.ts`: Claude Opus 5.5, `web_search_20260209` with `allowed_domains:[school .edu]`, citations outside the domain dropped, "I can't verify that from X.edu" rule, DSO line, NEXT: follow-ups, pause_turn loop, fallbacks default, 10/min + 60/day per IP). Domain from IPEDS `web` (`advDomain`, .edu only). Entry points: Ask Caravan tool `ask_school_advisor` (also in guide.ts/copilot.ts allow-lists), Profile › Universities "Ask <school>'s advisor" (`data-advopen`). Website only; claude.ai shows a link to the site. CSS `redesign/85-advisor.css`. Tested locally with a scripted Claude (domain lock, off-domain citation dropped, follow-ups, Escape, phone + computer).
- **School advisor live (Nov 23, 2026, approved):** merged into `prototype-v2-social-mobile`; website deployed (previous version for rollback: 6811881e-56cd-498f-96db-fd013b42d1dd). Live test: Georgia Tech OPT question answered in ~21 s from isss.oie.gatech.edu pages (6 gatech.edu sources, 2 follow-ups). Bold markers stripped in list items.
- **Sample members reply in the APP: removed (Nov 23, 2026, founder's request; it was meant for the Arena only).** Shipped as caravan f4e9a500 / artifact v121, then reverted (website rolled back to ff5b3dc5, artifact republished without it). `preview-site/src/routes/persona.ts` is kept, NOT wired into the caravan Worker, for the Arena's Sample characters when the Arena is put on the website. App rule unchanged: no automatic replies.
- **Agents 24/7 (Nov 23, 2026, founder's request):** launchd `com.caravan.agent-hours` runs `wake.sh` every 30 minutes around the clock (StartInterval 1800, RunAtLoad); it wakes only agents with open tasks that aren't already running (waking a running agent cancels its run) and files the CEO Morning review in the 8:00-8:29 run. Agents stop while the Mac sleeps.

- **18+ age check at signup (Nov 24, 2026; in the main build, artifact v156):** after "Create account" a 10-second camera check (MediaPipe liveness prompts + on-device age estimate with @vladmandic/face-api; both load from CDNs). Passes only if the median estimate is 25+ (challenge age, `CHALLENGE` in the script); otherwise a photo-ID step (mocked: "Simulate: ID approved"). Account is created only after 18+ is confirmed. Nothing from the camera or the age estimate is stored; localStorage `caravan2x.facecheck` = { at, method, over18 }. Passport Status shows "18+ verified ✓" or a "Verify 18+" button. Code: `<script id="fc-js">` at the end of `prototype-v2/src.html` (outside the main IIFE; hooks the #acct form) + `redesign/70-agecheck.css`. Demo camera: `?facedemo` / `?facedemo=young`, or `window.CARAVAN_FC_DEMO` (set on the artifact, where camera + CDNs are blocked; the artifact loads it as agecheck.js/agecheck.css). History: `prototype-v2/experiments/face-check/`. Backup: `backups/src.html.2026-11-24-before-agecheck`.

- **Sign-up vs log-in, Nov 24, 2026 (prototype-v2 account()):** last sign-up step = "Sign up · step 4 of 4 / Create your account" with a summary of steps 1-3 (acTrip), live password rules and a Confirm password box, then the 18+ check and the tour; log-in = "Returning member / Welcome back", one page, straight to Home, with a "New to Caravan? Create an account" block. Login fields never pre-fill (readonly until tapped; redesign/72-no-autofill.css). Log out is a solid red .btn (71-logout.css).
- **Several accounts on one device (Nov 24, 2026):** a logged-out device used to send #start/#join/#school to #login, so nobody new could sign up there. Now avNewMember() moves the old member's caravan2.* keys into localStorage `caravan2x.vault` (by email) and starts sign-up fresh; logging in with a vaulted email checks its password and swaps that member back in (avSwitchTo). Website (SITE()) accounts are unchanged.
- **App v2 live (Nov 24, 2026, founder approved):** commit 0ec47b3 (separate sign-up and log-in, 18+ check, several accounts per device) deployed as caravan 2a79bb98-4f41-4d1c-b12c-f08588fcff69. Rollback: `npx wrangler@4 rollback ff5b3dc5-f27c-4eab-996f-97bbe264daac`.
