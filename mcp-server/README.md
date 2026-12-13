# Caravan Agent MCP server

One member's memory and tools for the Caravan agent: outreach drafts, reminders, an inspectable interest profile and
proactive recommendations with reasons. Design doc: "Caravan Agent: MCP server, reminders and recommendations"
(https://claude.ai/artifact/3LzEZsGdASKe2MpPS2451z). Database: `prototype-v2/sql/273_agent_memory.sql`.

- Never sends anything to LinkedIn. `prepare_outreach` drafts and stages; the member opens LinkedIn and presses Send;
  `log_outreach_status` records it and enforces the daily cap.
- Runs with the member's own Supabase session (RLS), never the service key.

```bash
npm install && npm test            # 36 end-to-end checks over the in-memory transport
CARAVAN_MEMORY=1 CARAVAN_DATA_DIR=../prototype-v2 CARAVAN_CITY="Atlanta, GA" node dist/src/index.js
```

Env: `CARAVAN_SUPABASE_URL`, `CARAVAN_SUPABASE_KEY` (publishable key), `CARAVAN_ACCESS_TOKEN` (member session),
`CARAVAN_DATA_DIR`, `CARAVAN_CITY`, `CARAVAN_MEMBER_NAME`, `CARAVAN_NEEDS_SPONSOR=1`, `CARAVAN_MEMORY=1` (demo store).

Tools: prepare_outreach, log_outreach_status, create_reminder, list_due_reminders, snooze_or_complete_reminder,
record_user_signal, get_interest_profile, update_interest_controls, generate_proactive_recommendations.
Resources: caravan://me/interest-profile, caravan://me/reminders/due, caravan://me/recommendations/recent,
caravan://me/outreach/{id}.

## Content curation tools (Pass 416)

`search_feed`, `search_events`, `search_jobs`, `search_food` and `curate_platform_content` take
`{ query, keywords?, maxAgeHours?, sortBy?: 'relevance'|'recent'|'keyword', workAuthFilters?: { opt?, cpt?, sponsorship?, hideNoSponsorship? }, source?, limit }`
(plus `city` for food and events, which only chooses which listings to read). There is no lat / lng / radius: results are ranked by
recency + keyword match only (`relevanceScore = .35 × recencyScore + .65 × keywordScore`, + .15 per satisfied work-authorization filter).
Every result carries `scores { recencyScore, keywordScore, relevanceScore, matchedKeywords, ageHours }`, `workAuth` when relevant and
display `pills` ("2h ago", OPT, CPT, Sponsorship, source, matched keywords).

Files: `src/curate/types.ts` (schemas) · `workauth.ts` (OPT / CPT / sponsorship / restrictive-term parser; restrictive wording wins;
nothing that the posting does not say) · `rank.ts` (scoring) · `adapters.ts` (keyless-first sources) · `tools.ts` (registration) ·
`fixtures.ts` (test-only examples) · `test/curate.ts`. Data: `caravan-site/build.sh` runs `prototype-v2/tools/mcp_data.py` into
`site/mcp-data/` and the Worker reads it (and `/food-idx/`) through the ASSETS binding.

### Adapter modes
- `public` (default, no keys): Caravan's audited jobs (Workday, Greenhouse, Ashby, Lever, …), collected events (Eventbrite, Meetup,
  Campus Labs, campus calendars), vetted YouTube/Instagram seeds + keyless YouTube channel RSS, OpenStreetMap restaurants with Google Maps links.
  Live company boards (Pass 417, free, no keys): `prototype-v2/tools/ats_live.py` pulls Greenhouse (Stripe, Databricks, Robinhood,
  Coinbase, Airbnb, Figma, Duolingo, Pinterest, Lyft, Affirm, Samsara, Verkada, Cloudflare, Datadog, Scale AI, Anthropic, Brex) and Workday
  (NVIDIA, Adobe, Intel, Salesforce, Capital One, Visa, Workday, Boeing) US / remote roles at every deploy
  into `ats-live.json`; edit the GREENHOUSE / WORKDAY lists at the top of that file to change companies. A failed board keeps its last rows.
- `api`: turned on automatically when a key below exists (or `CURATE_MODE=api`); falls back to public data on any error.
- `mock`: fixtures labelled "[Example]" for tests only; refused unless `CURATE_ALLOW_MOCK=1`.

### Adding API keys later (Raj types these; never paste keys into chat or commit them)
From `caravan-site/`, run one per key and paste the value at the prompt:
- `npx wrangler secret put YOUTUBE_API_KEY` — official YouTube search in search_feed (Google Cloud → YouTube Data API v3).
- `npx wrangler secret put IG_GRAPH_TOKEN` and `npx wrangler secret put IG_GRAPH_BUSINESS_ID` — Instagram hashtag search (free; needs Meta's Instagram Public Content Access). Only a fixed list of 6 student hashtags is searched (Instagram allows 30 per 7 days).
- `GOOGLE_PLACES_KEY` — already set; /api/food-live adds live rating / price / open-now (never stored).
- `npx wrangler secret put EVENTBRITE_TOKEN` (free) plus the organisers to follow as a var in `caravan-site/wrangler.jsonc`: `"EVENTBRITE_ORG_IDS": "123,456"` — organizer ids, the number at the end of an eventbrite.com/o/<name>-<id> page. Check it at /api/eventbrite-status.
Then redeploy with `Deploy Caravan Main Site.command`. No code change is needed.
