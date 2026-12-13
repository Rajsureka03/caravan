# /food nationwide (Pass 405, Dec 13, 2026)

## Data
- **Catalog:** 445,175 US restaurants, cafés, fast food, food courts and ice-cream shops from OpenStreetMap (ODbL 1.0), fetched per state (big states in 3×3 tiles) from the Overpass API by `tools/food_fetch.py`. Every place has a name. About 80% have a cuisine tag, and many have hours, a website, diet tags and a menu link.
- **City and ZIP:** where the OSM address leaves them out, they are filled from the US Census 2023 Gazetteer (public domain) using the nearest place within 12 km and the nearest ZCTA centroid within 8 km (flag 2048).
- **Hygiene** (`tools/food_index.py`):
  - one record per OSM object;
  - same name within about 80 m is merged (2,204 merged);
  - closed or disused lifecycle tags are dropped;
  - nothing is guessed: missing cuisine, hours or menu stays empty.
- **Google Maps:** `/api/food-live` adds rating, price level, open now and business status for the top 8 results, live per request through Places API (New), as Google's terms require (nothing stored). A place Google lists as permanently closed is hidden. Every card links to Google Maps (a Maps URL, no key needed). Live details stay off until the `GOOGLE_PLACES_KEY` secret is set on the `caravan` Worker.
- **Public menus:** `/api/food-menu` reads the restaurant's own page (schema.org Menu / MenuItem JSON-LD, plus one same-site "menu" link). It honours robots.txt and is cached 7 days in R2. If that finds nothing, the app falls back to Caravan's menu finder (`/api/menu`, cached 14 days). Menus that have been read count as evidence for dish searches.

## Index and query (why it scales)
- `food-idx/` is static and served from Cloudflare's CDN (cached for a day):
  - `index.json`: the cell map;
  - `c/<geohash>.json`: gh4 cells (~39×20 km), with dense cells split into gh5 (~5×5 km, at most 1,500 places), 8,352 files;
  - `cities.json` (17.6k places);
  - `zips.json` (33k ZCTAs).
- **A search loads only the cells around the area.** Downtown Atlanta at 3 mi is about 4–9 files of up to 230 KB; nothing scans the 445k records. The browser filters in place and keeps the cells for the session. No Worker CPU or database per search; only the two live endpoints touch the server.
- **Radius** starts at 3 mi and grows to 7.5, 15 and 25 mi until at least 12 places match.
- **Location:** a US city or ZIP typed in the message ("tacos in Boise", "food in 10001"), else Ask's city, else the member's city.
- **Rebuild:** `python3 tools/food_fetch.py` (repeat until it says `left 0`), then `python3 tools/food_index.py <raw> <gazetteer> [out]`.

## Filters
| Filter | How it matches |
|---|---|
| Cuisine | NF_CUI words against cuisine tags and name |
| Diet | OSM `diet:*` tags and vegetarian/vegan/halal/kosher cuisines |
| Budget ($) | counter service (fast food, café, food court) |
| Open now / late | OSM opening_hours (common forms; unsure counts as no) |
| Dish | a dish named in the name or cuisine tag, or on a menu that has been read; same-cuisine places are listed after as "likely, menu unchecked" |

## Experience
- `/food` opens straight onto restaurants near you (no blank state) with section chips.
- Every refinement shows two things:
  1. a summary line: area · filters · count;
  2. Ask's 2–4 line explanation of how each filter narrowed the list, what removed everything, and what to try next.
- Cards use the light frosted glass. Static words follow the app language; place names are never translated.
