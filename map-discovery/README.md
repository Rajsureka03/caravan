# Around Atlanta: map-based discovery

A full-screen Google vector map with a frosted sidebar (a draggable bottom sheet on phones), custom pill markers, a
detail drawer, and the list and the map kept in sync both ways. Plain HTML, CSS and ES modules: no build step.

## Run it
```bash
cd map-discovery
python3 -m http.server 8080      # ES modules need http://, not file://
open http://localhost:8080
```
Without a key it opens with a setup banner and a working list (search, filters, details, Save, RSVP). Add a key in
**`js/config.js`** (step-by-step instructions at the top of that file: enable *Maps JavaScript API* and *Places API (New)*,
create a key restricted to your site, optionally a vector Map ID). `DEMO_MAP_ID` works for development.

## Files
| File | What it does |
|---|---|
| `js/config.js` | API key, Map ID, default center. The only file to edit for setup. |
| `js/maps.js` | Google's async bootstrap loader + `importLibrary('maps' / 'marker' / 'core' / 'places')`, key/auth/timeout errors. |
| `js/data.js` | Categories and the data layer (`loadItems()`); ships 15 **sample** items (invented events at real Atlanta venues, labelled Sample in the UI). |
| `js/app.js` | State, filters, list, `AdvancedMarkerElement` pins, map ⇄ list sync, detail drawer, bottom sheet, geolocation, Places jump-to. |
| `js/icons.js` | Lucide icons inlined as SVG. |
| `styles.css`, `index.html` | Layout: desktop sidebar + drawer, tablet drawer on the right, phone bottom sheet. |

## How it works
- **Markers:** `AdvancedMarkerElement` with HTML pill content ("Network · 6 PM"), `gmpClickable: true`, `gmp-click`.
  Dense areas use `collisionBehavior: OPTIONAL_AND_HIDES_LOWER_PRIORITY`; the hovered and selected pins switch to
  `REQUIRED` with a high `zIndex`, so they never disappear. (For hundreds of pins, add `@googlemaps/markerclusterer`.)
- **Viewport filtering:** the map's `idle` event reads `map.getBounds()`. With "Update as I move the map" on, the list
  follows the map. Off, a **Search this area** pill appears instead. The count line says how many matches sit outside the view.
- **Sync:** hovering a card raises its pin (scale 1.08). Hovering a pin highlights its card. Clicking either selects it,
  scrolls the list, opens the drawer and pans so the pin sits in the uncovered part of the map (offset computed from the
  sidebar/drawer/sheet size at the current zoom).
- **Filters:** keyword (title, venue, host, tags, description), category, Today / This week / Weekend, and 1 / 3 / 5 mi from
  your location (`navigator.geolocation`), or from Midtown Atlanta if you don't share it. Places count for a timeframe when
  they're open in it.
- **Drawer:** date/time or today's hours, open/closed or "spots left / Full", address and distance, host, price, tags,
  **Get directions** (Google Maps URL), **RSVP** and **Save** (kept in `localStorage`).

## Wiring a live backend
Keep the item shape and replace the body of `loadItems()` in `js/data.js`:

```js
// REST / JSON feed
export async function loadItems() {
  const r = await fetch('/api/events?near=33.77,-84.38&days=14');
  if (!r.ok) throw new Error('events ' + r.status);
  return (await r.json()).map(toItem);   // map your fields to { id, type, title, category, lat, lng, … }
}

// Supabase (REST, no SDK): a view or RPC that returns the same columns
export async function loadItems() {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/events_near`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ lat: 33.77, lng: -84.38, miles: 25 }),
  });
  return (await r.json()).map(toItem);
}
```
For large datasets, query by the visible area instead of loading everything. In `onIdle()`, send
`map.getBounds().toJSON()` (`{ north, south, east, west }`) to the server, debounce it, and replace `S.items` with the
answer, then call `renderList()` and rebuild the markers for new ids. RSVP and Save write to `localStorage` today. To
make them follow the account, call your API from the `data-going` / `data-save` handlers in `bind()`.

## Checked
In Chrome at 1280/1440 px and 390 px, without a key (banner + list) and with a test stand-in for the Maps API. The
stand-in exercised the code paths: pins, hover sync, pin → card, pan offset, `idle` bounds filter, Search this area,
the bottom sheet snaps, Escape, saved state after reload. No contrast failures, no sideways scroll, no page errors. Not
yet run against the real Google API with a key.
