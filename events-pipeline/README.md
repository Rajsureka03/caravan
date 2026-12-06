# Caravan events pipeline

Collects upcoming public events for the next 42 days across US cities, tags each one by
culture region, and writes the files the Caravan prototype loads. It uses only the Python 3
standard library (3.9+ for `zoneinfo`).

```
cd "events-pipeline"
python3 collect.py              # uses feeds.json (runs discovery first if it is missing)
python3 collect.py --discover   # re-probe every candidate feed in config.py, then collect
python3 discover.py             # probe only and rewrite feeds.json
python3 collect.py --no-network # rebuild outputs from cache/ only
```

A first run from an empty cache spends about 10 minutes on discovery, because it probes about 460
candidate feeds at 1 request per second per domain. Collection takes about 1 minute. Reruns within
12 hours take under a minute.

Outputs:

| File | What |
|---|---|
| `out/events-all.json` | every normalized, deduped event |
| `out/report.json` | counts per source, city, region and feed; errors per host; run log |
| `../prototype-v2/events.json` | per-city summary in the prototype's shape (`generated`, `sources`, `cities{ll,n,ev}`) |
| `feeds.json` | feeds that discovery found working (edit `config.py` to add candidates) |

## Sources

| Source label | Adapter | How it is read |
|---|---|---|
| Campus Engage | `sources/engage.py` | Campus Labs Engage public RSS `https://<tenant>.campuslabs.com/engage/events.rss`. Engage's robots.txt **disallows `/engage/api/`**, so the JSON search API is not used. The RSS covers about 30 days. |
| Campus Engage | `sources/campusgroups.py` | CampusGroups student-org sites (`win.wisc.edu`, `huskylink.washington.edu`, ...) public RSS `/rss_events`. Labeled `source_name: "<school> CampusGroups"`. |
| Localist | `sources/localist.py` | `https://<host>/api/2/events?days=42&pp=100&page=N`, at most 5 pages per host and 10 per city. |
| Luma | `sources/luma.py` | City discover page `https://luma.com/<slug>`, from the embedded `__NEXT_DATA__` JSON. One page per city; online-only events are dropped. |
| iCal | `sources/ical.py` | Public `.ics` feeds listed in `config.ICAL` (Trumba-hosted international-office and campus calendars). |
| Meetup | `sources/ical.py` | Each group's public calendar feed `https://www.meetup.com/<group>/events/ical/` (Meetup's own calendar export; no key; robots.txt allows it). Groups are listed in `config.MEETUP_GROUPS`; discovery drops ones that no longer exist. Up to 10 upcoming events per group. |
| Eventbrite | `sources/eventbrite.py` | Official API v3 only. Token in `eventbrite_token.txt` (git-ignored) or `EVENTBRITE_TOKEN`. Lists events of the organizers in `config.EVENTBRITE_ORGANIZERS`, only in cities Caravan covers. |
| Meetup (API) | `sources/meetup.py` | Official GraphQL search, needs Meetup Pro + `MEETUP_TOKEN`. Optional; the group feeds above need neither. |

The pipeline never scrapes Eventbrite or Meetup HTML, because both sites' Terms forbid it.

### Getting API keys

**Eventbrite (`eventbrite_token.txt`)**

To add an organizer: open its page (eventbrite.com/o/<name>-<ID>) and add `('<ID>', 'Name', 'City, ST')` to `EVENTBRITE_ORGANIZERS` in config.py.

To add a Meetup group: add `('<group-url-name>', 'Name', 'City, ST')` to `MEETUP_GROUPS`, then run `python3 discover.py` (or `collect.py --discover`).

Original setup notes:
1. Sign in at eventbrite.com and go to *Account Settings → Developer Links → API Keys*
   (https://www.eventbrite.com/platform/api-keys). Create an API key.
2. Copy the **Private token** and run `export EVENTBRITE_TOKEN=...`.
3. Eventbrite removed its public event-search endpoint in 2020. The API can only list events
   for organizers or venues you name, so also set
   `EVENTBRITE_ORG_IDS=123,456` (organization IDs from organizer pages) and/or `EVENTBRITE_VENUE_IDS`.
   Good targets are cultural associations and international centers.

**Meetup (`MEETUP_TOKEN`)**
1. You need a Meetup Pro subscription for API access. Create an OAuth client at
   https://www.meetup.com/api/oauth/list/ (docs: https://www.meetup.com/api/guide/).
2. Use the OAuth2 flow (or JWT server flow) to get an access token, then run `export MEETUP_TOKEN=...`.
3. The adapter searches each city by lat/lon for: international, immigrant, cultural,
   language exchange and expat. Its GraphQL query follows the documented `eventSearch`
   schema at `api.meetup.com/gql-ext`. Without a token it was never run, so check it the
   first time you use a token.

Without a token, each adapter logs `skipped: no token` and returns nothing.

## Politeness

- User-Agent: `CaravanEventsBot/0.1 (+contact: set CONTACT_EMAIL env)`. Set `CONTACT_EMAIL` to add
  a real contact address. No personal data is sent otherwise.
- `robots.txt` is checked for every host with `urllib.robotparser`. A disallowed URL is never
  fetched and is logged in `report.json → errors_per_host`. If a host's robots.txt can't be
  reached, that host is treated as off-limits for the run.
- At most 1 request per second per registrable domain. All `*.campuslabs.com` tenants share one
  budget, and so do all hosts under one university domain.
- Timeouts are 20 s. Every raw response, including 404s, is cached in `cache/` for 12 h, so a
  rerun inside that window makes almost no requests.
- Page caps: Localist 5 pages per host and 10 per city. Engage, CampusGroups, Luma and iCal use
  one request per feed.

## Normalized event

`{id, title, start, end, all_day, city, venue, host, url, source, source_name, description (≤400 chars),
free, online, tags[], regions[], cultural_group, school}`

These events are dropped:
- past events, or events starting more than 42 days out
- cancelled or postponed events
- private, unlisted or unapproved events
- online-only events with no city (for example, online Luma events)

Campus online events stay in their school's city with `online: true`.

Dedupe key: lowercased alphanumeric title + start date + city. When duplicates collide, the
record from the higher-priority source is kept (Engage > Localist > iCal > Luma > Eventbrite >
Meetup).

## Culture tagging

`culture_words.json` is extracted from the app's `caravan-events.js`: `REGIONS`, the
per-country `COMMUNITY` word lists, `NOT_COMMUNITY` and `RELIGIOUS`. Run
`python3 extract_culture_words.py` when the app's lists change.

- `regions` uses these region keys: south-asia, latin-america, middle-east, east-asia,
  southeast-asia, africa, caribbean, europe.
- Matching is whole-word and case-insensitive. Region words come from the app's per-country
  lists plus a few pan-ethnic words (Latino/Hispanic, South Asian, Arab, Caribbean, African,
  and so on).
- Following the app's `homeHit()`, the **host** and **title** always count. The
  **description** (first 400 characters) counts only when the host is a cultural group or the
  event is already tagged cultural or international.
- `NOT_COMMUNITY` phrases (APIDA, American Indian, Turkey Trot, ...) and a few more
  (African American, Spanish class, ...) are blanked out before matching.
- Religion is never a culture signal. Hosts that match `RELIGIOUS` don't give a region, and the
  `faith` tag is separate.
- Language-only adjectives (Spanish, French, Portuguese, English/British) and ambiguous words
  (Georgian, Jordanian, anime, kiwi, Lao, uk) don't assign a region.
- `international` is tagged for international-student offices (ISSS, OISS, ...), newcomer,
  immigrant and refugee events, visa/OPT/CPT sessions, world/cultural festivals and language
  exchanges.
- Other tags: cultural, language-exchange, social, career, networking, food, arts, music, sports,
  wellness, academic, volunteering, faith, orientation.

## Adding coverage

To add coverage, edit `config.py`:
- `SCHOOLS`: candidate Engage tenant slugs and Localist hosts
- `CAMPUSGROUPS`: vanity hosts
- `LUMA`: city slugs
- `ICAL`: feed URLs

Then run `python3 collect.py --discover`. Add new cities to `CITIES` with lat/lon and a timezone,
or the prototype file skips them.

## Nov 24, 2026: Meetup + Eventbrite in the Feed
- Refresh just Meetup and Eventbrite (about a minute) and keep every other source from the last full run:
  `python3 collect.py --only Meetup,Eventbrite`, then rebuild the app (`cd ../prototype-v2 && python3 build.py countries-110m.json`).
- `write_prototype` reserves slots for Meetup/Eventbrite in every bucket (8 of 14 in "all", 5 of 10 per culture), drops
  obvious promo spam (VIP / club / hookah …) and keeps at most two dates of a repeating series.
- Eventbrite: an organizer's list leaves out *series* (weekly) events; add those to `config.EVENTBRITE_SERIES` by the number
  at the end of the event link. Only published ("live") dates are used. Eventbrite has no search API, so coverage depends on
  the organizers and series listed in config.py.
- New Atlanta sources: Meetup "Spanish • English • Italian Exchange" and "Future Expats"; Eventbrite Kultur Ensemble,
  Persian Cultural Center, Afrovibez, Atlanta Social (+ its weekly series).
- Meetup places (Nov 24): Meetup's free calendar feed has no venue, so `config.MEETUP_PLACE_RULES` (keyword in the event
  title/description -> place) and `config.MEETUP_PLACES` (group slug -> usual meeting place) give approximate positions
  (`ll` + `approx` in events.json). The app labels these "About N mi". Edit those lists when a group moves or a new one is added.
