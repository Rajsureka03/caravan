/* Caravan Map (Nov 11, 2026): the /map page. One map of what's around a student's campus, in three layers:
     Food deals      student discounts at restaurants and cafes (the same deals as the Deals tab)
     Events          upcoming in-person events (the same events as the Events tab), one pin per place
     Meeting places  campus spots for meeting up (the Meetup Concierge's spots: study rooms, student centres, quads, cafes)

   MAP ENGINE (opens in Satellite: imagery with street, path and place names on top; a Satellite | Map toggle switches)
     Google Maps JavaScript API when the site provides a key (website: GET /api/maps-config, from the Worker's
     GOOGLE_MAPS_KEY and optional GOOGLE_MAPS_MAP_ID settings). Default UI off, cooperative gestures, a de-cluttered style
     (no shops, attractions, medical or transit-stop icons, no local street names), marker clustering.
     Otherwise (no key, a bad key, Google blocked, or the claude.ai preview): MapLibre GL with OpenFreeMap tiles
     (OpenStreetMap data, no key), restyled the same quiet way. The page says which one it is using.
   DATA
     events  eventsets/<school> + geo/<city> (venues geocoded once from OpenStreetMap; unknown venue = campus ring)
     deals   website: Supabase public.deals (active, coordinates, not expired, advertised discounts confirmed in the last
             10 days); claude.ai preview: the page database's deals and dealsets collections
     places  window.CaravanMeetup.venues (caravan-meetup.js)
     To plug in another feed later, return items shaped like those built in itemsOf().
   UI
     Layer pills (All / Food deals / Events / Meeting places, each on/off), event time range, search, area picker.
     Map with zoom / fit buttons and a legend; a side list in step with it (hover a row = its pin glows, click a pin = its
     card). The card is a panel on the map on desktop and a bottom sheet on phones, with Directions and the main action.
     The list can be hidden on desktop for a full-width map. The list is the accessible alternative to the map.
   Mounts into #caravan-map-root (data-school). All text is set with textContent. */
(function () {
  'use strict';
  var WEBSITE = window.CARAVAN_WEBSITE === true;
  var ML = '4.7.1', ML_JS = 'https://unpkg.com/maplibre-gl@' + ML + '/dist/maplibre-gl.js', ML_CSS = 'https://unpkg.com/maplibre-gl@' + ML + '/dist/maplibre-gl.css';
  var CLUSTERER_JS = 'https://unpkg.com/@googlemaps/markerclusterer@2.5.3/dist/index.umd.js';
  var OFM_STYLE = 'https://tiles.openfreemap.org/styles/positron';
  // SATELLITE (open-map engine only; Google uses its own imagery). Esri World Imagery, free to try with attribution;
  // for production either keep Google Maps (key set on the Worker) or get an ArcGIS Location Platform key and use
  // 'https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=YOUR_KEY'.
  var SAT_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  var SAT_ATTRIB = 'Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community';
  var RANGES = [{ k: 'today', label: 'Today', days: 0 }, { k: 'week', label: 'This week', days: 7 }, { k: '2w', label: 'Next 2 weeks', days: 14 }, { k: 'month', label: 'This month', days: 31 }, { k: 'all', label: 'Next 60 days', days: 60 }];
  var AREA_MILES = 12, LISTED_DAYS = 10;
  // Viewport: the map opens on the campus core close enough that every pin shows on its own; clusters only appear when
  // a student zooms out to CLUSTER_MAX_ZOOM or less. Pins within MERGE_METERS of each other become one pin with a count.
  var HOME_ZOOM = 16, HOME_ZOOM_PHONE = 15, CLUSTER_MAX_ZOOM = 14, MERGE_METERS = 35, AREA_BTN_MILES = 0.5;
  var CLUSTER = { fill: '#0F172A', ring: '#FACC15', text: '#FFFFFF' };   // navy bubble, 1.5px gold ring, white count
  // Distance filter, measured from the campus core. The default is the smallest choice that covers all campus housing.
  var DISTANCES = [0.5, 1, 1.5, 2, Infinity], BASE_MILES = 1.5;
  // Campus housing that must be inside the starting view: OpenStreetMap (dormitory buildings + apartment-style halls by
  // name), looked up once via the Overpass API on Nov 11, 2026 (© OpenStreetMap contributors, ODbL). [lat, lng, name]
  var HOUSING = { 'Georgia Institute of Technology': [[33.77916,-84.40359,"Armstrong Residence Hall"],[33.77420,-84.39093,"Arthur Hanson Residence Hall"],[33.77891,-84.40442,"Caldwell Residence Hall"],[33.78006,-84.40206,"Center Street Apartments"],[33.77212,-84.39098,"Clark Howell Residence Hall"],[33.77343,-84.39099,"Donigan Dean Towers Residence Hall"],[33.78016,-84.40460,"Eighth Street Apartments East"],[33.77993,-84.40513,"Eighth Street Apartments South"],[33.78016,-84.40555,"Eighth Street Apartments West"],[33.77421,-84.39165,"Floyd Field Residence Hall"],[33.77891,-84.40485,"Folk Residence Hall"],[33.77863,-84.40388,"Fulmer Residence Hall"],[33.77937,-84.40656,"George W. and Irene K. Woodruff Residence Hall North"],[33.77885,-84.40654,"George W. and Irene K. Woodruff Residence Hall South"],[33.78201,-84.39667,"Graduate Living Center"],[33.77786,-84.40391,"Harold E. Montag Residence Hall"],[33.77208,-84.39165,"Harris Residence Hall"],[33.77276,-84.39101,"Harrison Residence Hall"],[33.77485,-84.39159,"Hayes and Gray Houses"],[33.77915,-84.40394,"Hefner Residence Hall"],[33.77407,-84.39129,"Isaac Stiles Hopkins Residence Hall"],[33.77531,-84.39159,"Jack C. Stein and Goldin Houses"],[33.77169,-84.39126,"John M. Smith Residence Hall"],[33.78011,-84.40356,"John Patrick Crecine Apartments"],[33.77283,-84.39161,"Josiah Cloudman Residence Hall"],[33.77168,-84.39182,"Julis L. Brown Residence Hall"],[33.77452,-84.39155,"Kenneth Gordon Matheson Residence Hall"],[33.77823,-84.40372,"Louise M. Fitten Hall"],[33.77814,-84.40542,"Nelson-Shell Residence Hall"],[33.76948,-84.39094,"North Avenue Apartments East"],[33.77063,-84.39121,"North Avenue Apartments North"],[33.76944,-84.39155,"North Avenue Apartments South"],[33.77058,-84.39184,"North Avenue Apartments West"],[33.77449,-84.39105,"Perry Residence Hall"],[33.78244,-84.39591,"Tenth and Home"],[33.77342,-84.39161,"William H. Glenn Residence Hall"],[33.77698,-84.40554,"William R. and Jeanette S. Maulding Residence Hall"],[33.77756,-84.40393,"Y. Frank Freeman Residence Hall"],[33.77751,-84.40480,"Zbar Residence Hall"]] };
  var RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var JUNK = /sign in|tbd|tba|to be (announced|determined)|online|virtual|zoom|see (description|details)|various|multiple|^campus$|location/i;

  // the three layers: colour (light / dark look) and a glyph (Lucide icon paths, 24-unit box)
  var CATS = {
    deal: { label: 'Food deals', one: 'Food deal', light: '#B45309', dark: '#F2B45A', glyph: ['M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2', 'M7 2v20', 'M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7'] },
    event: { label: 'Events', one: 'Event', light: '#2F5D50', dark: '#A7C8BC', glyph: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'] },
    spot: { label: 'Meeting places', one: 'Meeting place', light: '#1D4ED8', dark: '#93B4F8', glyph: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 7m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'] } };
  // Agreed meetups: not a filterable type. Always shown, drawn above everything, listed first.
  CATS.meet = { label: 'Agreed meetups', one: 'Agreed meetup', light: '#E11D48', dark: '#FB7185',
    glyph: ['m11 17 2 2a1 1 0 1 0 3-3', 'm14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4', 'm21 3 1 11h-2', 'M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3', 'M3 4h8'] };
  // the other person agreed: a reply like "I'm in", "Yes!", "See you there" after a meetup card (claude.ai preview);
  // on the website the meetup_proposals row says status = 'accepted'
  var AGREE = /\b(i[’']?m in|yes|see you|works for me|i[’']?ll be there|count me in|sounds good|perfect)\b/i;
  var ORDER = ['deal', 'spot', 'event'];
  var SPOT_KIND = { study: 'Study spot', student_center: 'Student centre', outdoor: 'Outdoors', cafe: 'Café' };

  var S = { root: null, host: null, db: null, sb: null, school: '', city: '', index: null, geo: null, events: [], deals: [], dealsErr: '', loading: false, err: '',
    range: 'week', scope: 'foryou', fy: { invited: true, saved: true, match: true, deal: true }, prof: { orgs: [], hobbies: [], major: '', field: '' }, muted: [], inv: {}, collapsed: {}, dist: null, distAuto: true, q: '', layers: { deal: true, event: true, spot: true }, sel: '', hl: '', more: {}, listOpen: true, gen: 0, loadedCity: '',
    meets: [], meetFocused: '', selMeet: '', engine: null, engineName: '', engineNote: '', mapState: 'idle', mapErr: '', canvas: null, els: {}, items: [], places: [], cfg: null, tone: '', keepView: null };
  S.base = 'map';   // default view: the dark street map ("Satellite" = imagery with street names); remembered per browser
  try { var B0 = localStorage.getItem('caravan.map.base.v2'); if (B0 === 'map' || B0 === 'satellite') S.base = B0; } catch (e) {}
  try { var L0 = JSON.parse(localStorage.getItem('caravan.map.layers') || 'null'); if (L0 && typeof L0 === 'object') ORDER.forEach(function (k) { if (typeof L0[k] === 'boolean') S.layers[k] = L0[k]; }); } catch (e) {}

  // ---------- helpers ----------
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { var v = attrs[k]; if (v == null || v === false) return; if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function slug(n) { return String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function thaw(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
  function dark() { return document.documentElement.getAttribute('data-tone') === 'dusk'; }
  function colorOf(cat) { return CATS[cat][dark() ? 'dark' : 'light']; }
  function miles(a, b) { var r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r; var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2); return 3958.8 * 2 * Math.asin(Math.sqrt(h)); }
  function shortName(n) { var c = S.index && S.index.short && S.index.short[n]; return c || String(n || '').replace(/^The /, '').replace(/ University$| College$/, '').replace(/^University of /, ''); }
  function today() { var n = new Date(); return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0'); }
  function dayText(iso) { var p = String(iso || '').split('-'); return p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''; }
  function directions(ll) { return 'https://www.google.com/maps/dir/?api=1&destination=' + ll[0].toFixed(5) + ',' + ll[1].toFixed(5); }
  function saveLayers() { try { localStorage.setItem('caravan.map.layers', JSON.stringify(S.layers)); } catch (e) {} }
  function loadScript(src, test) {
    return new Promise(function (ok, no) {
      if (test && test()) return ok();
      var s = el('script', { src: src, async: true }); s.onload = function () { ok(); }; s.onerror = function () { no(new Error('Could not load ' + src.split('?')[0])); }; document.head.appendChild(s);
    });
  }

  // ---------- marker icons (canvas, so both map engines use the same pins) ----------
  var iconCache = {};
  function icon(cat, kind, size) {   // kind: 'pin' | 'ring' (event on campus, place not listed) | 'hl' (highlighted)
    var key = cat + kind + size + (dark() ? 'd' : 'l'); if (iconCache[key]) return iconCache[key];
    var px = size * 2, c = document.createElement('canvas'); c.width = c.height = px;
    var g = c.getContext('2d'), col = colorOf(cat), bg = dark() ? '#0F1524' : '#FFFFFF', r = px / 2 - 3;
    g.beginPath(); g.arc(px / 2, px / 2, r, 0, Math.PI * 2);
    if (kind === 'ring') { g.fillStyle = bg; g.fill(); g.lineWidth = 5; g.strokeStyle = col; g.stroke(); }
    else { g.fillStyle = col; g.fill(); g.lineWidth = kind === 'hl' ? 6 : 4; g.strokeStyle = bg; g.stroke(); }
    var s = (r * 1.15) / 24; g.save(); g.translate(px / 2 - 12 * s, px / 2 - 12 * s); g.scale(s, s);
    g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = kind === 'ring' ? col : (dark() ? '#0B1220' : '#FFFFFF');
    CATS[cat].glyph.forEach(function (d) { try { g.stroke(new Path2D(d)); } catch (e) {} }); g.restore();
    return (iconCache[key] = c);
  }

  function meetIcon(size) {   // a bigger pin with a soft glow ring baked in
    var key = 'meet' + size + (dark() ? 'd' : 'l'); if (iconCache[key]) return iconCache[key];
    var px = size * 2, c = document.createElement('canvas'); c.width = c.height = px;
    var g = c.getContext('2d'), col = colorOf('meet'), bg = dark() ? '#0F1524' : '#FFFFFF', r = px * 0.34;
    g.beginPath(); g.arc(px / 2, px / 2, px / 2 - 1, 0, Math.PI * 2); g.fillStyle = col; g.globalAlpha = 0.25; g.fill(); g.globalAlpha = 1;
    g.beginPath(); g.arc(px / 2, px / 2, r, 0, Math.PI * 2); g.fillStyle = col; g.fill(); g.lineWidth = 5; g.strokeStyle = bg; g.stroke();
    var s2 = (r * 1.2) / 24; g.save(); g.translate(px / 2 - 12 * s2, px / 2 - 12 * s2); g.scale(s2, s2);
    g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#FFFFFF';
    CATS.meet.glyph.forEach(function (d) { try { g.stroke(new Path2D(d)); } catch (e) {} }); g.restore();
    return (iconCache[key] = c);
  }

  // ---------- CSS ----------
  var CSS = '' +
    '.cv-map .cvm-scope{display:inline-flex;gap:4px;padding:4px;margin:4px 0 14px;border-radius:14px;background:var(--m-soft);border:1px solid var(--m-line)}' +
    '.cv-map .cvm-scope button{min-height:40px;padding:0 16px;border:0!important;border-radius:10px;background:transparent!important;color:var(--m-muted)!important;font:600 14.5px var(--fx-body,Figtree,system-ui,sans-serif);cursor:pointer;box-shadow:none!important}' +
    '.cv-map .cvm-scope button[aria-pressed=true]{background:color-mix(in srgb,var(--m-accent) 18%,var(--m-surface))!important;color:var(--m-fg)!important;box-shadow:inset 0 0 0 1.5px var(--m-accent)!important}' +
    '.cv-map .cvm-ints{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin:2px 0 10px}.cv-map .cvm-ints[hidden]{display:none}.cv-map .cvm-ints-t{font-size:13.5px;color:var(--m-muted)}' +
    '.cv-map .cvm-int{display:inline-flex;align-items:center;gap:2px;padding:0 4px 0 10px;min-height:30px;border-radius:999px;border:1px solid var(--m-line);background:var(--m-surface);font-size:13px;font-weight:600;color:var(--m-fg)}' +
    '.cv-map .cvm-int button{width:26px;height:26px;border:0!important;border-radius:50%;background:transparent!important;color:var(--m-muted)!important;font-size:16px;line-height:1;cursor:pointer;box-shadow:none!important}.cv-map .cvm-int button:hover{background:var(--m-soft)!important;color:var(--m-fg)!important}' +
    '.cv-map .cvm-why{display:inline-flex;align-items:center;gap:2px;align-self:flex-start;max-width:100%;margin:2px 0;padding:2px 4px 2px 9px;border-radius:999px;font-size:12px;font-weight:700;line-height:1.35;border:1px solid}' +
    '.cv-map .cvm-why.sm{font-size:11.5px}.cv-map .cvm-why:not(.match){padding-right:9px}' +
    '.cv-map .cvm-why.invited{color:var(--m-meet)!important;border-color:color-mix(in srgb,var(--m-meet) 55%,transparent);background:color-mix(in srgb,var(--m-meet) 10%,transparent)}' +
    '.cv-map .cvm-why.saved{color:var(--m-spot)!important;border-color:color-mix(in srgb,var(--m-spot) 55%,transparent);background:color-mix(in srgb,var(--m-spot) 10%,transparent)}' +
    '.cv-map .cvm-why.match{color:var(--m-event)!important;border-color:color-mix(in srgb,var(--m-event) 55%,transparent);background:color-mix(in srgb,var(--m-event) 10%,transparent)}' +
    '.cv-map .cvm-why-x{width:22px;height:22px;margin-left:2px;border:0!important;border-radius:50%;background:transparent!important;color:inherit!important;font-size:15px;line-height:1;cursor:pointer;opacity:.75;box-shadow:none!important}.cv-map .cvm-why-x:hover{opacity:1;background:color-mix(in srgb,currentColor 14%,transparent)!important}' +
    '.cv-map .cvm-sec-tog{width:100%;display:flex;align-items:center;gap:8px;border:0;cursor:pointer;text-align:left;font:inherit}.cv-map .cvm-chev{margin-left:auto;color:var(--m-muted)}' +
    '.cv-map .cvm-fyempty p{margin:0 0 8px}' +
    '#cvm-toast{position:fixed;left:50%;bottom:max(24px,env(safe-area-inset-bottom));z-index:2147482500;transform:translateX(-50%);display:flex;align-items:center;gap:14px;max-width:calc(100% - 32px);padding:12px 14px 12px 18px;border-radius:14px;background:#0F172A;color:#F8FAFC;font:500 14px/1.4 Figtree,system-ui,sans-serif;box-shadow:0 12px 30px -10px rgba(0,0,0,.6)}' +
    '#cvm-toast button{min-height:36px;padding:0 12px;border:1px solid #FACC15;border-radius:10px;background:transparent;color:#FACC15;font:700 14px Figtree,system-ui,sans-serif;cursor:pointer}' +
    '.cv-map .cvm-note .cvm-ring{display:inline-block;vertical-align:-2px}' +
    '.cv-map{--m-fg:#111827;--m-muted:#4B5563;--m-line:#E5E7EB;--m-surface:#FFFFFF;--m-soft:#F3F4F6;--m-accent:#2F5D50;--m-on-accent:#FFFFFF;--m-hl:#EEF4F1;--m-deal:#B45309;--m-event:#2F5D50;--m-spot:#1D4ED8;--m-meet:#E11D48;--m-meet-tint:#FFF1F3;' +
      'display:flex;flex-direction:column;gap:14px;padding:24px 0 40px;color:var(--m-fg);font-family:var(--fx-body,Figtree,system-ui,sans-serif)}' +
    'html[data-tone=dusk] .cv-map{--m-fg:#F1F5F9;--m-muted:#94A3B8;--m-line:#1E293B;--m-surface:#0F1626;--m-soft:#141D30;--m-accent:#A7C8BC;--m-on-accent:#0B1220;--m-hl:#16273A;--m-deal:#F2B45A;--m-event:#A7C8BC;--m-spot:#93B4F8;--m-meet:#FB7185;--m-meet-tint:#2A1520}' +
    '.cv-map [hidden]{display:none!important}' +
    '.cv-map h1{margin:0;font:700 clamp(26px,3.4vw,32px)/1.15 var(--fx-display,"Bricolage Grotesque",Figtree,sans-serif);letter-spacing:-.02em;color:var(--m-fg)}' +
    '.cv-map .cvm-sub{margin:4px 0 0;max-width:72ch;font-size:15px;line-height:1.5;color:var(--m-muted)}' +
    '.cv-map .cvm-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px}' +
    '.cv-map .cvm-bar select{background-color:var(--m-surface)!important;height:44px!important;min-height:0!important;margin:0!important;box-shadow:none!important}' +
    '.cv-map .cvm-bar input[type=search]{margin:0!important}' +
    '.cv-map select,.cv-map input[type=search]{height:44px;box-sizing:border-box;padding:0 12px;border:1px solid var(--m-line);border-radius:12px;background:var(--m-surface);color:var(--m-fg);font:inherit;font-size:15px}' +
    '.cv-map select{min-width:0;flex:0 1 230px}@media (max-width:600px){.cv-map select{flex:1 1 100%}}' +
    '.cv-map input[type=search]{flex:1 1 220px;min-width:0}' +
    '.cv-map .cvm-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px}' +
    '.cv-map .cvm-pills{display:flex;flex-wrap:wrap;align-items:center;gap:6px}' +
    '.cv-map .cvm-lbl{width:72px;flex:none;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--m-muted)}' +
    '.cv-map .cvm-pills .cvm-pill.cvm-cat[aria-pressed=true]{background:var(--m-hl)!important;color:var(--m-fg)!important;border-width:1.5px}' +
    '.cv-map .cvm-home{position:absolute;top:12px;right:64px;z-index:2;min-height:36px;padding:0 14px;border:1px solid var(--m-line);border-radius:999px;background:var(--m-surface)!important;color:var(--m-fg)!important;font:600 13.5px var(--fx-body,Figtree,system-ui,sans-serif);box-shadow:0 4px 14px -6px rgba(0,0,0,.25);cursor:pointer}' +
    '.cv-map .cvm-home:hover{background:var(--m-soft)!important}' +
    '.cv-map .cvm-mapbox button.cvm-area{position:absolute;top:86px;left:0;right:0;margin:0 auto;width:max-content;z-index:3;min-height:40px;padding:0 18px;border:1.5px solid #FACC15!important;border-radius:999px;background:#0F172A!important;color:#FFFFFF!important;font:600 14px var(--fx-body,Figtree,system-ui,sans-serif);box-shadow:0 8px 20px -8px rgba(0,0,0,.6);cursor:pointer}' +
    '.cv-map .cvm-mapbox button.cvm-area:hover{background:#1E293B!important}.cv-map .cvm-mapbox button.cvm-area:focus-visible{outline:2px solid #FACC15;outline-offset:2px}.cv-map .cvm-mapbox button.cvm-area[hidden]{display:none}@media (max-width:599px){.cv-map .cvm-mapbox button.cvm-area{top:62px}}' +
    '.cv-map .cvm-base{position:absolute;right:12px;bottom:30px;z-index:2;display:flex;padding:3px;gap:2px;border-radius:999px;background:rgba(15,21,36,.82);box-shadow:0 4px 14px -6px rgba(0,0,0,.4);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}' +
    '.cv-map .cvm-base button{min-height:32px;padding:0 13px;border:0;border-radius:999px;background:transparent!important;color:#E5E7EB!important;font:600 13px var(--fx-body,Figtree,system-ui,sans-serif);cursor:pointer}' +
    '.cv-map .cvm-base button[aria-pressed=true]{background:#FFFFFF!important;color:#111827!important}' +
    '.cv-map .cvm-base button:focus-visible{outline:2px solid #FBBF24;outline-offset:2px}' +
    '.cv-map .cvm-none{display:flex;flex-direction:column;gap:10px;margin:14px;padding:18px;border:1px dashed var(--m-line);border-radius:16px}' +
    '.cv-map .cvm-none p{margin:0;font-size:14px;line-height:1.45;color:var(--m-muted)}.cv-map .cvm-none .cvm-none-t{font-size:16px;font-weight:700;color:var(--m-fg)}' +
    '.cv-map .cvm-none .cvm-none-h{margin-top:4px;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}' +
    '.cv-map .cvm-sugs{display:flex;flex-wrap:wrap;gap:8px}' +
    '.cv-map .cvm-sug{min-height:36px;padding:0 14px;border:1px solid var(--m-deal);border-radius:999px;background:var(--m-hl)!important;color:var(--m-fg)!important;font:600 14px var(--fx-body,Figtree,system-ui,sans-serif);cursor:pointer}' +
    '.cv-map .cvm-sug:hover{background:var(--m-soft)!important}' +
    '.cv-map .cvm-meets{display:flex;flex-direction:column;gap:10px;padding:12px 12px 14px;border-bottom:1px solid var(--m-line)}' +
    '.cv-map .cvm-meet{position:relative;display:flex;flex-direction:column;gap:4px;padding:14px 14px 12px;border:1.5px solid var(--m-meet);border-radius:14px;background:var(--m-meet-tint);box-shadow:0 8px 22px -14px var(--m-meet)}' +
    '.cv-map .cvm-meet.cvm-hl{box-shadow:0 0 0 3px color-mix(in srgb,var(--m-meet) 35%,transparent)}' +
    '.cv-map .cvm-meet-badge{display:inline-flex;align-items:center;gap:6px;width:max-content;padding:2px 9px;border-radius:999px;background:var(--m-meet)!important;color:#FFFFFF!important;font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}' +
    '.cv-map .cvm-meet h4{margin:4px 0 0;font-size:16px;font-weight:700;line-height:1.3;color:var(--m-fg)}' +
    '.cv-map .cvm-meet p{margin:0;font-size:14px;line-height:1.45;color:var(--m-muted)}.cv-map .cvm-meet p b{color:var(--m-fg)}' +
    '.cv-map .cvm-meet-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}' +
    '.cv-map .cvm-meet-acts a,.cv-map .cvm-meet-acts button{display:inline-flex;align-items:center;min-height:36px;padding:0 13px;border-radius:999px;border:1px solid var(--m-line);background:var(--m-surface)!important;color:var(--m-fg)!important;font:600 13.5px var(--fx-body,Figtree,system-ui,sans-serif);text-decoration:none;cursor:pointer}' +
    '.cv-map .cvm-meet-acts .cvm-meet-pri{border-color:var(--m-meet);background:var(--m-meet)!important;color:#FFFFFF!important}' +
    '.cv-map .cvmap-card.cvmap-card-meet{border:1.5px solid var(--m-meet)}' +
    '.cv-map .cvm-pills .cvm-pill{display:inline-flex;align-items:center;gap:7px;min-height:36px;padding:0 14px;border:1px solid var(--m-line);border-radius:999px;background:var(--m-surface)!important;color:var(--m-fg)!important;font:500 14px/1 var(--fx-body,Figtree,system-ui,sans-serif);cursor:pointer}' +
    '.cv-map .cvm-pills .cvm-pill{font-size:14px!important;font-weight:500!important;letter-spacing:0!important}' +
    '.cv-map .cvm-pills .cvm-pill:hover{border-color:var(--m-muted)}' +
    '.cv-map .cvm-pills .cvm-pill[aria-pressed=true]{background:var(--m-fg)!important;border-color:var(--m-fg)!important;color:var(--m-surface)!important}' +
    '.cv-map .cvm-dot{display:inline-block;flex:none;width:10px;height:10px;border-radius:50%}.cv-map .cvm-pill .cvm-dot{box-shadow:0 0 0 2px var(--m-surface)}' +
    '.cv-map .cvm-pill small{font-size:12.5px;font-weight:600;opacity:.75;font-variant-numeric:tabular-nums}' +
    '.cv-map :focus-visible{outline:2px solid var(--m-accent);outline-offset:2px}' +
    '.cv-map .cvm-body{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px;align-items:stretch;height:clamp(480px,72vh,760px)}' +
    '.cv-map .cvm-body.cvm-full{grid-template-columns:minmax(0,1fr)}.cv-map .cvm-body.cvm-full .cvm-list{display:none}' +
    '.cv-map .cvm-mapbox{position:relative;min-width:0;border:1px solid var(--m-line);border-radius:16px;overflow:hidden;background:var(--m-soft)}' +
    '.cv-map .cvm-canvas{position:absolute;inset:0}' +
    '.cv-map .cvm-mapmsg{position:absolute;inset:0;z-index:3;display:grid;place-items:center;padding:24px;text-align:center;font-size:15px;color:var(--m-muted);background:var(--m-soft)}' +
    '.cv-map .cvm-ctl{position:absolute;top:12px;right:12px;z-index:2;display:flex;flex-direction:column;border:1px solid var(--m-line);border-radius:12px;overflow:hidden;background:var(--m-surface);box-shadow:0 4px 14px -6px rgba(0,0,0,.25)}' +
    '.cv-map .cvm-ctl button{width:40px;height:40px;display:grid;place-items:center;border:0;background:transparent;color:var(--m-fg);cursor:pointer}' +
    '.cv-map .cvm-ctl button+button{border-top:1px solid var(--m-line)}.cv-map .cvm-ctl button:hover{background:var(--m-soft)}.cv-map .cvm-ctl svg{width:18px;height:18px}' +
    '.cv-map .cvm-legend{position:absolute;left:12px;top:12px;z-index:2;display:flex;flex-wrap:wrap;gap:4px 12px;max-width:calc(100% - 260px);padding:6px 10px;border-radius:10px;background:var(--m-surface);border:1px solid var(--m-line);font-size:12px;color:var(--m-muted)}' +
    '.cv-map .cvm-legend span{display:inline-flex;align-items:center;gap:5px}.cv-map .cvm-legend .cvm-ring{display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--m-surface)!important;box-shadow:inset 0 0 0 2px var(--m-event)}' +
    '.cv-map .cvm-engine{position:absolute;left:12px;bottom:12px;z-index:2;max-width:calc(100% - 140px);margin:0;padding:4px 9px;border-radius:8px;background:var(--m-surface);border:1px solid var(--m-line);font-size:11.5px;color:var(--m-muted)}' +
    /* card: a panel on the map (desktop), a bottom sheet (phones) */
    '.cv-map .cvmap-card{position:absolute;left:12px;bottom:12px;z-index:4;width:min(380px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;box-sizing:border-box;padding:14px 16px 16px;border:1px solid var(--m-line);border-radius:16px;background:var(--m-surface);box-shadow:0 18px 40px -16px rgba(0,0,0,.45);animation:cvm-up .22s cubic-bezier(.2,.9,.3,1) both}' +
    '@keyframes cvm-up{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}' +
    '.cv-map .cvmap-card .cvm-x{position:absolute;top:8px;right:8px;width:32px;height:32px;border:0;border-radius:50%;background:transparent;color:var(--m-muted);font-size:18px;cursor:pointer}.cv-map .cvmap-card .cvm-x:hover{background:var(--m-soft)}' +
    '.cv-map .cvm-grab{display:none}' +
    '.cv-map .cvm-badge{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}' +
    '.cv-map .cvm-badge .cvm-dot{width:8px;height:8px}' +
    '.cv-map .cvmap-card h3{margin:6px 32px 2px 0;font-size:17px;font-weight:700;line-height:1.3;color:var(--m-fg)}' +
    '.cv-map .cvmap-card p{margin:3px 0 0;font-size:14px;line-height:1.45;color:var(--m-muted)}' +
    '.cv-map .cvmap-card .cvm-deal{margin-top:6px;color:var(--m-fg);font-weight:600}' +
    '.cv-map .cvmap-card ol{margin:8px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px}' +
    '.cv-map .cvmap-card ol li{font-size:14px;line-height:1.4;color:var(--m-fg)}.cv-map .cvmap-card ol li span{display:block;font-size:13px;color:var(--m-muted)}' +
    '.cv-map .cvm-cta{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}' +
    '.cv-map .cvm-cta a,.cv-map .cvm-cta button{display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:0 16px;border-radius:999px;font:600 14px/1 var(--fx-body,Figtree,system-ui,sans-serif);text-decoration:none;cursor:pointer}' +
    '.cv-map .cvm-cta .cvm-pri{border:0;background:var(--m-fg)!important;color:var(--m-surface)!important}.cv-map .cvm-cta .cvm-sec{border:1px solid var(--m-line);background:var(--m-surface)!important;color:var(--m-fg)!important}' +
    /* list */
    '.cv-map .cvm-list{display:flex;flex-direction:column;min-width:0;min-height:0;border:1px solid var(--m-line);border-radius:16px;background:var(--m-surface);overflow:hidden}' +
    '.cv-map .cvm-lhead{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--m-line);font-size:14px;color:var(--m-muted)}.cv-map .cvm-lhead b{color:var(--m-fg)}' +
    '.cv-map .cvm-scroll{overflow:auto;flex:1 1 auto;min-height:0}' +
    '.cv-map .cvm-sec-h{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;margin:0;padding:8px 14px;background:var(--m-soft);border-bottom:1px solid var(--m-line);font-size:12.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--m-muted)}' +
    '.cv-map .cvm-sec-h .cvm-dot{width:9px;height:9px}' +
    '.cv-map ul{list-style:none;margin:0;padding:0}' +
    '.cv-map .cvm-scroll li{display:grid;grid-template-columns:52px minmax(0,1fr);gap:12px;padding:12px 14px;border-bottom:1px solid var(--m-line)}' +
    '.cv-map .cvm-scroll li.cvm-hl{background:var(--m-hl)}' +
    '.cv-map .cvm-date{display:flex;flex-direction:column;align-items:center;justify-content:center;height:52px;border-radius:10px;background:var(--m-soft);font-variant-numeric:tabular-nums}' +
    '.cv-map .cvm-date small{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--m-muted)}.cv-map .cvm-date b{font-size:19px;line-height:1.1;color:var(--m-fg)}' +
    '.cv-map .cvm-ico{display:grid;place-items:center;height:52px;border-radius:10px;background:var(--m-soft)}.cv-map .cvm-ico canvas{width:30px;height:30px}' +
    '.cv-map .cvm-it{min-width:0;display:flex;flex-direction:column;gap:3px}' +
    '.cv-map .cvm-it h4{margin:0;font-size:15px;font-weight:600;line-height:1.35;color:var(--m-fg)}' +
    '.cv-map .cvm-it p{margin:0;font-size:13.5px;line-height:1.45;color:var(--m-muted);overflow-wrap:anywhere}' +
    '.cv-map .cvm-acts{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:3px}' +
    '.cv-map .cvm-linkbtn{padding:0;border:0;background:none!important;color:var(--m-accent)!important;font:600 13.5px/1.6 var(--fx-body,Figtree,system-ui,sans-serif);cursor:pointer;text-decoration:underline;text-underline-offset:3px}' +
    '.cv-map .cvm-it a{color:var(--m-accent);font-size:13.5px;font-weight:600;text-underline-offset:3px}' +
    '.cv-map .cvm-empty{display:block!important;padding:22px 18px!important;text-align:center;font-size:14.5px;color:var(--m-muted)}' +
    '.cv-map .cvm-more{margin:12px auto;min-height:40px;padding:0 18px;border:1px solid var(--m-line);border-radius:999px;background:var(--m-surface)!important;color:var(--m-fg)!important;font:600 14px var(--fx-body,Figtree,system-ui,sans-serif);cursor:pointer}' +
    '.cv-map .cvm-tog{min-height:36px;padding:0 14px;border:1px solid var(--m-line);border-radius:999px;background:var(--m-surface)!important;color:var(--m-fg)!important;font:500 14px/1 var(--fx-body,Figtree,system-ui,sans-serif);cursor:pointer;margin-left:auto}' +
    '.cv-map .cvm-note{margin:0;font-size:12.5px;color:var(--m-muted)}' +
    '.cv-map .maplibregl-ctrl-attrib{font-size:11px}' +
    '@media (max-width:900px){.cv-map .cvm-body{grid-template-columns:minmax(0,1fr);height:auto}.cv-map .cvm-mapbox{height:min(62vh,500px)}.cv-map .cvm-scroll{overflow:visible}.cv-map .cvm-tog{display:none}.cv-map .cvm-body.cvm-full .cvm-list{display:flex}}' +
    '@media (max-width:640px){.cv-map .cvm-lbl{width:100%}.cv-map .cvm-home{right:auto;left:12px}.cv-map .cvmap-card{left:0;right:0;bottom:0;width:auto;max-height:70%;border-radius:18px 18px 0 0;border-width:1px 0 0;padding-top:18px}' +
      '.cv-map .cvm-grab{display:block;position:absolute;top:7px;left:50%;width:40px;height:4px;margin-left:-20px;border-radius:4px;background:var(--m-line)}.cv-map .cvm-legend{display:none}.cv-map .cvm-engine{display:none}}' +
    '@media (prefers-reduced-motion:reduce){.cv-map .cvmap-card{animation:none}}';
  function addCss() { if (document.getElementById('cv-map-css')) return; document.head.appendChild(el('style', { id: 'cv-map-css', text: CSS })); }

  // ---------- data: area, events, deals ----------
  function loadIndex() {
    if (S.index || !S.db) return Promise.resolve(S.index);
    return S.db.doc('geo/index').get().then(function (snap) { S.index = snap.exists ? thaw(snap.data()) : null; return S.index; })
      .catch(function (e) { console.error('Caravan Map: geo/index failed', e); return null; });
  }
  function cityFor(school) { var i = S.index; return (i && i.bySchool && i.bySchool[school]) || (i && i.cities && i.cities[0] && i.cities[0].city) || ''; }
  function cityInfo(city) { return ((S.index && S.index.cities) || []).filter(function (c) { return c.city === city; })[0] || null; }
  function center() { return (S.geo && S.geo.center) || (cityInfo(S.city) || {}).center || null; }
  function anchor() {   // the campus core: the student's own campus when it's in this area, else the area's first campus
    var c = S.geo && S.geo.campuses, info = cityInfo(S.city);
    var name = c && c[S.school] ? S.school : (info && info.schools[0]) || '';
    var ll = (c && name && c[name]) || center();
    return ll ? { ll: ll, school: name, name: name ? shortName(name) : S.city.replace(/,.*/, '') } : null;
  }
  function origin() { return anchor(); }   // distances in the list are measured from the same point
  function housingOf(a) { return (a && HOUSING[a.school]) || []; }
  function coverage() {   // the starting view: at least BASE_MILES, and every campus housing location + 0.15 mi
    var a = anchor(); if (!a) return BASE_MILES;
    return Math.max(BASE_MILES, housingOf(a).reduce(function (m, h) { return Math.max(m, miles(a.ll, [h[0], h[1]])); }, 0) + 0.15);
  }
  function defaultDist() { var cv = coverage(); for (var i = 0; i < DISTANCES.length; i++) if (DISTANCES[i] >= cv) return DISTANCES[i]; return Infinity; }
  function homeMiles() { return isFinite(S.dist) ? Math.max(coverage(), S.dist) : coverage(); }
  function homeZoom() { var w = S.els && S.els.mapbox ? S.els.mapbox.clientWidth : 800; return w >= 600 ? HOME_ZOOM : HOME_ZOOM_PHONE; }
  function goHome() {   // the campus core at the home zoom: no fitting to every place, so pins show individually
    var a = anchor(); if (!S.engine || S.mapState !== 'ready') return;
    if (a) S.engine.setView(a.ll, homeZoom()); else S.engine.fit(S.places, center());
  }
  function fitDistance() {   // after a Distance choice: show the whole circle
    var a = anchor(); if (!S.engine || S.mapState !== 'ready') return;
    if (a && isFinite(S.dist)) S.engine.fitCircle(a.ll, S.dist); else goHome();
  }
  function drawCircle() { var a = anchor(); if (S.engine && S.mapState === 'ready') S.engine.setCircle(a && isFinite(S.dist) && !S.view ? { ll: a.ll, miles: S.dist } : null); }
  function loadCity() {
    var gen = ++S.gen, info = cityInfo(S.city); S.loadedCity = S.city;
    S.loading = true; S.err = ''; S.events = []; S.geo = null; S.more = {}; closeCard(); render();
    if (!info) { S.loading = false; S.err = 'Caravan doesn’t have this area yet.'; render(); return; }
    var ids = []; info.schools.forEach(function (n) { ids.push(slug(n)); for (var k = 2; k <= 8; k++) ids.push(slug(n) + '--' + k); });
    var geoP = S.db.doc('geo/' + info.slug).get().then(function (s) { return s.exists ? thaw(s.data()) : null; }).catch(function () { return null; });
    var evP = Promise.all(ids.map(function (id) { return S.db.doc('eventsets/' + id).get().then(function (s) { var d = s.exists ? s.data() : null; return d && Array.isArray(d.events) ? thaw(d.events) : []; }).catch(function () { return []; }); }));
    Promise.all([geoP, evP, loadDeals(), loadMeetings()]).then(function (r) {
      if (gen !== S.gen) return;
      S.geo = r[0] || { center: info.center, campuses: {}, venues: {} };
      S.meets.forEach(function (m) { m.ll = meetLL(m); });   // event places need this area's venues
      var seen = {}, all = [];
      r[1].forEach(function (list) { list.forEach(function (e) { if (e && e.id && !seen[e.id] && !e.online) { seen[e.id] = 1; all.push(e); } }); });
      S.events = all; S.loading = false;
      if (S.distAuto) S.dist = defaultDist();
      refresh(true);
    }).catch(function (e) { if (gen !== S.gen) return; console.error('Caravan Map:', e); S.loading = false; S.err = 'This area couldn’t be loaded. Try again in a moment.'; render(); });
  }
  var dealsP = null;
  function sbClient() {   // website: the Supabase client appears a moment after page load
    return new Promise(function (res) { var n = 0, t = setInterval(function () { var c = window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); if (c || ++n > 53) { clearInterval(t); res(c || null); } }, 150); });
  }
  function liveDeal(d) {
    if (d.active === false || !isFinite(d.lat) || !isFinite(d.lon) || !d.restaurant || !d.title) return false;
    if (d.until && d.until < today()) return false;
    if (d.kind === 'listed') { var c = Date.parse(d.checked); if (!(isFinite(c) && Date.now() - c < (LISTED_DAYS + 1) * 864e5)) return false; }
    return true;
  }
  function normDeal(x, id) {
    return { id: String(id || x.id || ''), restaurant: String(x.restaurant || '').slice(0, 120), title: String(x.title || '').slice(0, 140), details: String(x.details || '').slice(0, 400),
      address: String(x.address || '').slice(0, 200), lat: +x.lat, lon: +x.lon, until: String(x.valid_until || x.until || '').slice(0, 10), kind: x.kind === 'listed' || x.kind === 'instagram' ? x.kind : 'partner',
      checked: String(x.checked || '').slice(0, 10), active: x.active !== false, url: /^https:\/\//.test(x.url || '') ? String(x.url).slice(0, 300) : '' };
  }
  function loadDeals() {
    if (dealsP) return dealsP;
    S.dealsErr = '';
    var viaSb = WEBSITE ? sbClient().then(function (sb) {
      if (!sb) return null; S.sb = sb;
      return sb.from('deals').select('id,restaurant,title,details,address,lat,lon,valid_until,url,active,kind,checked').eq('active', true).limit(1000)
        .then(function (r) { if (r.error) throw new Error(r.error.message); return (r.data || []).map(function (x) { return normDeal(x); }); });
    }) : Promise.resolve(null);
    dealsP = viaSb.then(function (list) {
      if (list) return list;
      if (!S.db || !S.db.collection) return [];
      var a = S.db.collection('deals').get().then(function (snap) { return snap.docs.map(function (d) { return normDeal(d.data() || {}, d.id); }); }).catch(function () { return []; });
      var b = S.db.collection('dealsets').get().then(function (snap) { var out = []; snap.docs.forEach(function (doc) { var v = doc.data() || {}; (v.items || []).forEach(function (x, i) { out.push(normDeal(Object.assign({ kind: 'listed', checked: v.checked }, x), x.id || (doc.id + '-' + i))); }); }); return out; }).catch(function () { return []; });
      return Promise.all([a, b]).then(function (r) { return r[0].concat(r[1]); });
    }).then(function (list) { S.deals = list.filter(liveDeal); return S.deals; })
      .catch(function (e) { console.error('Caravan Map: deals', e); S.dealsErr = 'Deals couldn’t be loaded.'; S.deals = []; dealsP = null; return []; });
    return dealsP;
  }

  // ---------- agreed meetups ----------
  function meetLL(m) {   // a campus spot (by id from the database, or by name), an event venue in this area, else no pin
    if (m.vll) return m.vll;
    var v = ((window.CaravanMeetup && window.CaravanMeetup.venues) || []).filter(function (x) { return x.name === m.place; })[0];
    if (v) return [v.lat, v.lng];
    var g = S.geo && S.geo.venues && S.geo.venues[m.place];
    return g || null;
  }
  function localMeetings() {   // claude.ai preview: the latest meetup card in each chat, if the other person said yes
    var out = [], th = window.CaravanDM && window.CaravanDM.threads ? window.CaravanDM.threads() || {} : {};
    Object.keys(th).forEach(function (id) {
      var t = th[id] || {}, ms = t.msgs || [];
      for (var i = ms.length - 1; i >= 0; i--) {
        var plan = window.CaravanMeetup && window.CaravanMeetup.parse(ms[i].text || ms[i].body);
        if (!plan) continue;
        var mine = ms[i].from !== 'them';
        var yes = ms.slice(i + 1).some(function (x) { return (x.from !== 'them') !== mine && AGREE.test(x.text || x.body || ''); });
        if (yes) out.push({ id: 'l:' + id + ':' + i, withId: id, withName: t.name || 'your connection', real: false, kind: plan.kind, place: plan.place, area: plan.area, title: plan.title, when: plan.when, end: plan.end, url: plan.url });
        break;
      }
    });
    return out;
  }
  function dbMeetings(sb) {   // website: accepted proposals I'm part of, with the venue's coordinates and the other person's name
    return sb.auth.getSession().then(function (s) {
      var me = s && s.data && s.data.session && s.data.session.user && s.data.session.user.id;
      if (!me) return [];
      return sb.from('meetup_proposals').select('id,proposer,invitee,kind,venue_id,place,title,starts_at,ends_at,status').eq('status', 'accepted').order('starts_at', { ascending: true }).limit(50)
        .then(function (r) {
          if (r.error) throw new Error(r.error.message);
          var rows = r.data || [], vids = rows.map(function (x) { return x.venue_id; }).filter(Boolean), others = rows.map(function (x) { return x.proposer === me ? x.invitee : x.proposer; });
          var vq = vids.length ? sb.from('campus_venues').select('id,lat,lng').in('id', vids) : Promise.resolve({ data: [] });
          var pq = others.length ? sb.from('profiles').select('id,first_name,last_name').in('id', others) : Promise.resolve({ data: [] });
          return Promise.all([vq, pq]).then(function (q) {
            var V = {}, N = {};
            ((q[0] && q[0].data) || []).forEach(function (v) { V[v.id] = [v.lat, v.lng]; });
            ((q[1] && q[1].data) || []).forEach(function (p) { N[p.id] = [p.first_name, p.last_name].filter(Boolean).join(' '); });
            return rows.map(function (x) {
              var o = x.proposer === me ? x.invitee : x.proposer;
              return { id: 'db:' + x.id, withId: o, withName: N[o] || 'your connection', real: true, kind: x.kind, place: x.place, title: x.title || '', when: x.starts_at, end: x.ends_at, vll: (x.venue_id && V[x.venue_id]) || null };
            });
          });
        });
    });
  }
  function loadMeetings() {
    var p = WEBSITE ? sbClient().then(function (sb) { return sb ? dbMeetings(sb) : localMeetings(); }) : Promise.resolve(localMeetings());
    return p.catch(function (e) { console.error('Caravan Map: agreed meetups', e); return []; }).then(function (list) {
      var now = Date.now();
      S.meets = list.filter(function (m) { var t = Date.parse(m.end || m.when); return !isFinite(t) || t + 3 * 36e5 >= now; })   // upcoming, or time still to decide
        .map(function (m) { m.ll = meetLL(m); return m; })
        .sort(function (a, b) { return (Date.parse(a.when) || 9e15) - (Date.parse(b.when) || 9e15); });
      return S.meets;
    });
  }
  function meetPins() { return S.meets.filter(function (m) { return m.ll; }); }
  function focusMeets(force) {   // feature the agreed meetup(s): once per new set, or on request
    var ms = meetPins(), key = ms.map(function (m) { return m.id; }).join('|');
    if (!ms.length || !S.engine || S.mapState !== 'ready' || (!force && key === S.meetFocused)) return false;
    S.meetFocused = key;
    if (ms.length === 1) S.engine.focus(ms[0]); else S.engine.fit(ms, center());
    return true;
  }
  function refreshMeetings(focus) {
    return loadMeetings().then(function () {
      if (S.engine && S.mapState === 'ready') { S.engine.setMeets(meetPins()); if (focus) focusMeets(false); }
      renderList();
    });
  }
  window.addEventListener('caravan-meetup-agreed', function () { if (S.root) refreshMeetings(true); });   // "I'm in" in a chat
  window.addEventListener('focus', function () { if (S.root && S.db) refreshMeetings(true); });

  // ---------- For You (Nov 12, 2026): invited / going, saved, interest-matched events + every nearby food deal ----------
  // Why each event is here, most important first. Interests come from the profile (clubs, hobbies, major), the same data
  // the Events tab's "Picked for you" uses. Removing one here mutes it for the map (saved per browser and, when signed in,
  // to the account), and never deletes it from the profile, which also drives student matching.
  var MUTE_KEY = 'caravan.map.muted';
  try { var M0 = JSON.parse(localStorage.getItem(MUTE_KEY) || 'null'); if (Array.isArray(M0)) S.muted = M0.filter(function (x) { return typeof x === 'string'; }).slice(0, 60); } catch (e) {}
  function saveMuted() {
    try { localStorage.setItem(MUTE_KEY, JSON.stringify(S.muted)); } catch (e) {}
    var c = sbClient(); if (c && c.auth && c.auth.updateUser) c.auth.getSession().then(function (r) { if (r && r.data && r.data.session) return c.auth.updateUser({ data: { map_muted_interests: S.muted } }); }).catch(function () {});
  }
  function syncMuted() {   // the account's list wins over this browser's, once per page load
    var c = sbClient(); if (!c || !c.auth || S.mutedSynced) return; S.mutedSynced = true;
    c.auth.getUser().then(function (r) { var m = r && r.data && r.data.user && r.data.user.user_metadata && r.data.user.user_metadata.map_muted_interests;
      if (Array.isArray(m)) { S.muted = m.filter(function (x) { return typeof x === 'string'; }).slice(0, 60); try { localStorage.setItem(MUTE_KEY, JSON.stringify(S.muted)); } catch (e) {} if (S.root) refresh(false); } }).catch(function () {});
  }
  function esc(w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function interests() {   // [{ name, kind: 'club'|'hobby'|'study', re }] from the profile, minus muted ones
    var W = (window.CaravanEvents && window.CaravanEvents.words) || { hobby: {}, major: [] }, out = [];
    var add = function (name, kind, words) { words = words.filter(function (w) { return w && w.trim().length > 2; }); if (!name || !words.length || S.muted.indexOf(name) >= 0 || out.some(function (x) { return x.name === name; })) return;
      out.push({ name: name, kind: kind, re: new RegExp('\\b(' + words.map(function (w) { return esc(w.trim().toLowerCase()); }).join('|') + ')\\b') }); };
    S.prof.orgs.forEach(function (o) { var k = o.toLowerCase().replace(/students? (and scholars )?association|club|society|council|government|organization|\bat\b.*$/g, '').trim(); add(o, 'club', [k]); });
    S.prof.hobbies.forEach(function (h) { add(h, 'hobby', (W.hobby && W.hobby[h]) || [h.toLowerCase()]); });
    var major = (S.prof.major + ' ' + S.prof.field).trim();
    if (major) (W.major || []).some(function (m) { if (m[0].test(major)) { add(S.prof.major || S.prof.field, 'study', m[1].map(function (w) { return w.trim(); })); return true; } return false; });
    return out;
  }
  function allInterests() { var keep = S.muted; S.muted = []; var all = interests(); S.muted = keep; return all; }
  function savedSet() { try { return JSON.parse(localStorage.getItem('caravan.events.saved') || '{}') || {}; } catch (e) { return {}; } }
  function loadInvites() {   // event id -> { by, going }; website: my_event_invites; preview: event cards friends sent in chat
    var map = {};
    var c = sbClient();
    if (WEBSITE && c && c.rpc) {
      c.auth.getSession().then(function (r) { if (!(r && r.data && r.data.session)) return null; return c.rpc('my_event_invites'); }).then(function (r) {
        if (!r || r.error) return;
        (r.data || []).forEach(function (x) { if (x.direction !== 'received' || x.status === 'declined' || !x.event_id) return;
          map[x.event_id] = { by: (x.first_name || 'A friend'), going: x.status === 'accepted' || x.status === 'going', title: x.event && x.event.title, start: x.event && x.event.start }; });
        S.inv = map; if (S.root) refresh(false);
      }).catch(function () {});
      return;
    }
    var T = window.CaravanDM && window.CaravanDM.threads ? window.CaravanDM.threads() : {}, P = window.CaravanMessages && window.CaravanMessages.parseEvent;
    if (!P) return;
    Object.keys(T || {}).forEach(function (id) {
      var t = T[id] || {}, ms = t.msgs || [];
      ms.forEach(function (m, i) {
        var o = P(m.text || m.body || ''); if (!o || !o.ev || !o.ev.id) return;
        var mine = m.from !== 'them', later = ms.slice(i + 1).filter(function (x) { return (x.from === 'them') !== (m.from === 'them'); });   // the other side's replies
        var agreed = later.some(function (x) { return AGREE.test(x.text || x.body || ''); });
        if (!mine) map[o.ev.id] = { by: String(t.name || 'A friend').split(' ')[0], going: agreed, title: o.ev.title, start: o.ev.start };
        else if (agreed) map[o.ev.id] = map[o.ev.id] || { by: '', going: true, title: o.ev.title, start: o.ev.start };
      });
    });
    S.inv = map;
  }
  function whyOf(e, ints, saved) {   // -> { kind: 'invited'|'saved'|'match', label, interest } or null
    var iv = S.inv[e.id];
    if (iv) return { kind: 'invited', label: iv.going ? 'You’re going' : 'Invited by ' + iv.by };
    if (saved[e.id]) return { kind: 'saved', label: 'Saved' };
    var text = (' ' + [e.title, e.host, e.description, (e.event_types || []).join(' '), (e.tags || []).join(' ')].join(' ') + ' ').toLowerCase();
    for (var i = 0; i < ints.length; i++) if (ints[i].re.test(text)) return { kind: 'match', label: 'Matches your interest: ' + ints[i].name, interest: ints[i].name };
    return null;
  }
  var FY = { invited: { label: 'Invited & Meetups', color: 'meet' }, saved: { label: 'Interested', color: 'spot' }, match: { label: 'Matches Your Interests', color: 'event' }, deal: { label: 'Food Deals', color: 'deal' } };
  function visible(it) {   // the type / For You toggles
    if (S.scope === 'all') return !!S.layers[it.cat];
    if (it.cat === 'deal') return S.fy.deal;
    if (it.cat === 'spot') return false;
    return !!(it.why && S.fy[it.why.kind]);
  }
  function muteInterest(name) {
    if (!name || S.muted.indexOf(name) >= 0) return;
    S.muted = S.muted.concat([name]); saveMuted(); closeCard(); refresh(false);
    toast('Removed “' + name + '” from your For You map.', function () { S.muted = S.muted.filter(function (x) { return x !== name; }); saveMuted(); refresh(false); });
  }
  function clearInterests() {
    var names = interests().map(function (x) { return x.name; }); if (!names.length) return;
    var before = S.muted.slice(); S.muted = S.muted.concat(names); saveMuted(); closeCard(); refresh(false);
    toast('Interest matches are off. You’ll see invites, saved events and food deals.', function () { S.muted = before; saveMuted(); refresh(false); });
  }
  function toast(text, undo) {
    var old = document.getElementById('cvm-toast'); if (old) old.remove();
    var t = el('div', { id: 'cvm-toast', role: 'status', 'data-nx-skip': '' }, [el('span', { text: text }), undo ? el('button', { type: 'button', text: 'Undo', onclick: function () { t.remove(); undo(); } }) : null]);
    document.body.appendChild(t); setTimeout(function () { if (t.parentNode) t.remove(); }, 6000);
  }
  function whyPill(it, small) {   // the "why it's here" badge; interest matches get a × to stop matching that interest
    if (!it.why) return null;
    var p = el('span', { class: 'cvm-why ' + it.why.kind + (small ? ' sm' : '') }, [it.why.label]);
    if (it.why.kind === 'match') p.appendChild(el('button', { type: 'button', class: 'cvm-why-x', 'aria-label': 'Not interested in ' + it.why.interest, title: 'Not interested in ' + it.why.interest, text: '×', onclick: function (e) { e.stopPropagation(); muteInterest(it.why.interest); } }));
    return p;
  }

  // ---------- items and places (what the list and the map show) ----------
  function itemsOf() {
    var o = origin(), c = center(), info = cityInfo(S.city), inCity = info ? info.schools : [], geo = S.geo || { campuses: {}, venues: {} };
    var q = S.q.trim().toLowerCase(), now = Date.now(), rg = RANGES.filter(function (r) { return r.k === S.range; })[0] || RANGES[2];
    var end = rg.k === 'today' ? (function () { var d = new Date(); d.setHours(23, 59, 59, 999); return +d; })() : now + rg.days * 864e5, A = anchor();
    var V = S.view;
    var near = function (ll) { return V ? ll[0] <= V.n && ll[0] >= V.s && ll[1] <= V.e && ll[1] >= V.w : isFinite(S.dist) && A ? miles(A.ll, ll) <= S.dist : c && miles(c, ll) <= AREA_MILES; };
    var dist = function (ll) { return o ? miles(o.ll, ll) : null; };
    var hit = function (s) { return !q || s.toLowerCase().indexOf(q) >= 0; };
    var out = [], ints = interests(), saved = savedSet();
    S.deals.forEach(function (d) {
      var ll = [d.lat, d.lon]; if (!near(ll) || !hit(d.restaurant + ' ' + d.title + ' ' + d.details + ' ' + d.address)) return;
      out.push({ cat: 'deal', key: 'd:' + d.id, place: 'd:' + d.id, name: d.restaurant, ll: ll, approx: false, d: d, miles: dist(ll), sortKey: dist(ll) || 0 });
    });
    var venues = (window.CaravanMeetup && Array.isArray(window.CaravanMeetup.venues)) ? window.CaravanMeetup.venues : [];
    venues.forEach(function (v) {
      var ll = [v.lat, v.lng]; if (!isFinite(ll[0]) || !near(ll) || !hit(v.name + ' ' + (v.note || '') + ' ' + (SPOT_KIND[v.kind] || ''))) return;
      out.push({ cat: 'spot', key: 's:' + v.id, place: 's:' + v.id, name: v.name, ll: ll, approx: false, v: v, miles: dist(ll), sortKey: dist(ll) || 0 });
    });
    S.events.forEach(function (e) {
      var t = Date.parse(e.start), te = e.end ? Date.parse(e.end) : t + 2 * 36e5;
      if (!(te >= now - 36e5 && t <= end)) return;
      if (!hit(e.title + ' ' + (e.host || '') + ' ' + (e.venue || '') + ' ' + (e.description || ''))) return;
      var v = (e.venue || '').trim(), ll = v && !JUNK.test(v) ? geo.venues[v] : null, place;
      if (ll) place = { key: 'v:' + v, name: v, ll: ll, approx: false };
      else {
        var sch = (e.schools || []).filter(function (n) { return inCity.indexOf(n) >= 0; })[0] || inCity[0] || '';
        var cc = geo.campuses[sch] || c; if (!cc) return;
        place = { key: 'c:' + sch, name: shortName(sch) + ' campus', ll: cc, approx: true };
      }
      if (V && !near(place.ll)) return;   // "Search this area" narrows events to the map view too
      out.push({ cat: 'event', key: 'e:' + e.id, place: place.key, name: place.name, ll: place.ll, approx: place.approx, e: e, t: t, miles: dist(place.ll), sortKey: t, why: whyOf(e, ints, saved) });
    });
    return out;
  }
  function placesOf(items) {   // one pin per place; events at the same place share a pin with a count
    var by = {};
    items.forEach(function (it) {
      if (!visible(it)) return;
      var p = by[it.place]; if (!p) p = by[it.place] = { key: it.place, cat: it.cat, name: it.name, ll: it.ll, approx: it.approx, n: 0, items: [] };
      p.n++; p.items.push(it);
    });
    // one pin per spot: places within MERGE_METERS (e.g. a meeting place and the events held there) share a pin
    var RANK = { deal: 0, spot: 1, event: 2 }, merged = [];
    Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return (a.approx - b.approx) || (RANK[a.cat] - RANK[b.cat]) || (b.n - a.n); }).forEach(function (p) {
      var host = merged.filter(function (m) { return miles(m.ll, p.ll) * 1609.344 <= MERGE_METERS; })[0];
      if (!host) { merged.push(p); return; }
      host.items = host.items.concat(p.items); host.n += p.n; host.approx = host.approx && p.approx;
      if (RANK[p.cat] < RANK[host.cat]) host.cat = p.cat;
    });
    merged.forEach(function (m) { m.items.forEach(function (it) { it.pin = m.key; }); });
    return merged;
  }
  function refresh(fit) {
    S.items = itemsOf(); S.places = placesOf(S.items);
    if (S.sel && !S.places.some(function (p) { return p.key === S.sel; })) closeCard();
    renderList(); renderPills();
    renderScope();
    if (S.engine && S.mapState === 'ready') { S.engine.setPlaces(S.places); S.engine.setMeets(meetPins()); drawCircle(); if (fit === 'dist') fitDistance(); else if (fit && !focusMeets(false)) goHome(); }
  }

  // ---------- map engines (same interface: ready, setPlaces, fit, focus, highlight, zoom, resize, destroy) ----------
  function circleBox(ll, mi) { var d = (mi / 3958.8) * (180 / Math.PI), e = d / Math.cos(ll[0] * Math.PI / 180); return { n: ll[0] + d, s: ll[0] - d, e: ll[1] + e, w: ll[1] - e }; }
  function circlePoly(ll, mi) {
    var pts = [], d = (mi / 3958.8) * (180 / Math.PI), k = Math.cos(ll[0] * Math.PI / 180);
    for (var i = 0; i <= 72; i++) { var t = (i / 72) * 2 * Math.PI; pts.push([ll[1] + (d * Math.cos(t)) / k, ll[0] + d * Math.sin(t)]); }
    return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [pts] }, properties: {} };
  }
  function ringColor(P) { return S.base === 'satellite' ? '#FBBF24' : P.ring; }   // brighter on imagery
  function palette(d) {
    return d ? { land: '#0F1524', park: '#12211C', water: '#0B1B2C', wl: '#5F7F95', bldg: '#151D2F', bl: '#1B2438', road: '#1A2335', major: '#222D44', motor: '#2A3754', casing: '#0F1524', rail: '#27324A', bound: '#2E3A55', label: '#8E9AAD', strong: '#C7D0DC', halo: '#0F1524', cluster: '#E5E7EB', onCluster: '#0B1220', ring: '#F2B45A' }
      : { land: '#F4F5F3', park: '#E3ECE6', water: '#D3E1E7', wl: '#6A8794', bldg: '#E9EAE7', bl: '#DEDFDB', road: '#FFFFFF', major: '#FFFFFF', motor: '#FBFBFA', casing: '#DADDD8', rail: '#CDD1CC', bound: '#C7CBC6', label: '#5F6670', strong: '#374151', halo: '#F4F5F3', cluster: '#1F2937', onCluster: '#FFFFFF', ring: '#B45309' };
  }
  var hooks = {   // what the engines call back into
    select: function (key) { selectPlace(key, false); },
    hover: function (key) { hoverPlace(key, 'map'); },
    fail: function (why) { fallback(why); },
    moved: function (ctr, bounds) {   // offer "Search this area" once the map is well away from campus
      S.lastBounds = bounds; var a = anchor(), btn = S.els.area; if (!btn || !a) return;
      var away = miles(a.ll, ctr) > AREA_BTN_MILES;
      btn.hidden = !(away && !(S.view && Math.abs(S.view.n - bounds.n) < 1e-4 && Math.abs(S.view.w - bounds.w) < 1e-4));
    },
    selectMeet: function (id) { selectMeet(id, false); } };

  // MapLibre + OpenFreeMap
  var DROP = /^(highway_path|highway-name-path|highway-name-minor|highway-shield|road_shield|aeroway|airport|railway_service|landcover_ice|landcover_glacier)/;
  var ofmStyleP = null;
  function restyle(base, P) {
    var st = thaw(base);
    st.layers = st.layers.filter(function (l) { return !DROP.test(l.id); }).map(function (l) {
      var p = l.paint = l.paint || {}, id = l.id;
      if (id === 'background') p['background-color'] = P.land;
      else if (id === 'park' || id === 'landcover_wood') p['fill-color'] = P.park;
      else if (id === 'water') p['fill-color'] = P.water;
      else if (id === 'waterway') p['line-color'] = P.water;
      else if (id === 'landuse_residential') { p['fill-color'] = P.land; p['fill-opacity'] = 0; }
      else if (id === 'building') { p['fill-color'] = P.bldg; p['fill-outline-color'] = P.bl; }
      else if (/^road_(area_)?pier/.test(id)) p[l.type === 'fill' ? 'fill-color' : 'line-color'] = P.road;
      else if (id === 'highway_minor') p['line-color'] = P.road;
      else if (/^highway_major_(inner|subtle)/.test(id)) p['line-color'] = P.major;
      else if (/casing/.test(id)) p['line-color'] = P.casing;
      else if (/motorway_(inner|subtle|bridge_inner)|^tunnel_motorway_inner/.test(id)) p['line-color'] = P.motor;
      else if (/^railway/.test(id)) p['line-color'] = P.rail;
      else if (/^boundary/.test(id)) p['line-color'] = P.bound;
      else if (l.type === 'symbol') { p['text-color'] = /^water|waterway/.test(id) ? P.wl : /^label_(city|state|country)/.test(id) ? P.strong : P.label; p['text-halo-color'] = P.halo; p['text-halo-width'] = 1.4; }
      return l;
    });
    return st;
  }
  // One style holding both looks: the restyled street map, and satellite imagery with white street/path lines and labels
  // (copied from the same vector tiles) on top. Switching only flips layer visibility, so pins and circles stay put.
  var SAT_LINES = /^(highway_motorway_inner|highway_major_inner|highway_minor|highway_path|railway_transit|railway)$/;
  var SAT_LABELS = /^(highway-name-major|highway-name-minor|highway-name-path|label_|water_name)/;
  function copyLayer(l, type, vis, paint) {   // a satellite copy of a vector layer: only the keys the original has (the style validator rejects undefined)
    var o = { id: 'sat-' + l.id, type: type, source: l.source, layout: Object.assign({}, thaw(l.layout || {}), { visibility: vis }), paint: paint };
    ['source-layer', 'filter', 'minzoom', 'maxzoom'].forEach(function (k) { if (l[k] !== undefined) o[k] = thaw(l[k]); });
    return o;
  }
  function buildStyle(base, P, mode) {
    var st = restyle(base, P), sat = mode === 'satellite';
    st.layers.forEach(function (l) { (l.layout = l.layout || {}).visibility = sat ? 'none' : 'visible'; });
    st.sources.sat = { type: 'raster', tiles: [SAT_TILES], tileSize: 256, maxzoom: 19, attribution: SAT_ATTRIB };
    var vis = sat ? 'visible' : 'none', add = [{ id: 'sat-imagery', type: 'raster', source: 'sat', layout: { visibility: vis }, paint: { 'raster-fade-duration': 150 } }];
    base.layers.forEach(function (l) {
      if (l.type === 'line' && SAT_LINES.test(l.id)) add.push(copyLayer(l, 'line', vis, { 'line-color': '#FFFFFF', 'line-opacity': /path/.test(l.id) ? 0.35 : 0.45, 'line-width': (l.paint || {})['line-width'] || 1, 'line-dasharray': /path/.test(l.id) ? [2, 2] : [1, 0] }));
    });
    base.layers.forEach(function (l) {
      if (l.type === 'symbol' && SAT_LABELS.test(l.id)) add.push(copyLayer(l, 'symbol', vis, { 'text-color': '#FFFFFF', 'text-halo-color': 'rgba(0,0,0,.85)', 'text-halo-width': 1.6 }));
    });
    st.layers = st.layers.concat(add);
    return st;
  }
  function MapLibreEngine(box, ll) {
    var self = this, P = palette(true), gl, map;   // the street map is always the dark one
    if (!document.getElementById('cv-ml-css')) document.head.appendChild(el('link', { id: 'cv-ml-css', rel: 'stylesheet', href: ML_CSS }));
    if (!ofmStyleP) ofmStyleP = fetch(OFM_STYLE).then(function (r) { if (!r.ok) throw new Error('map style ' + r.status); return r.json(); }).catch(function (e) { ofmStyleP = null; throw e; });
    this.ready = Promise.all([loadScript(ML_JS, function () { return !!window.maplibregl; }), ofmStyleP]).then(function (r) {
      gl = window.maplibregl;
      map = self.map = new gl.Map({ container: box, style: buildStyle(r[1], P, S.base), center: [ll[1], ll[0]], zoom: HOME_ZOOM_PHONE, maxZoom: 20, attributionControl: { compact: true },
        cooperativeGestures: true, dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0 });
      map.touchZoomRotate.disableRotation();
      map.getCanvas().setAttribute('aria-label', 'Map of deals, events and meeting places. The list has every item.');
      return new Promise(function (ok) { map.on('load', ok); });
    }).then(function () {
      ORDER.forEach(function (cat) { ['pin', 'ring'].forEach(function (k) { map.addImage(cat + '-' + k, icon(cat, k, 30).getContext('2d').getImageData(0, 0, 60, 60), { pixelRatio: 2 }); }); });
      map.addSource('ring', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'ring-fill', type: 'fill', source: 'ring', paint: { 'fill-color': ringColor(P), 'fill-opacity': 0.05 } });
      map.addLayer({ id: 'ring-line', type: 'line', source: 'ring', paint: { 'line-color': ringColor(P), 'line-opacity': 0.75, 'line-width': 2 } });
      map.addSource('pl', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, cluster: true, clusterRadius: 40, clusterMaxZoom: CLUSTER_MAX_ZOOM, clusterProperties: { total: ['+', ['get', 'n']] }, promoteId: 'key' });
      var hl = ['boolean', ['feature-state', 'hl'], false];
      var catColor = ['match', ['get', 'cat'], 'deal', colorOf('deal'), 'spot', colorOf('spot'), colorOf('event')];
      map.addLayer({ id: 'pl-halo', type: 'circle', source: 'pl', filter: ['!', ['has', 'point_count']], paint: { 'circle-color': catColor, 'circle-opacity': 0.25, 'circle-radius': ['case', hl, 26, 0], 'circle-radius-transition': { duration: RM.matches ? 0 : 220 } } });
      map.addLayer({ id: 'pl-cluster', type: 'circle', source: 'pl', filter: ['has', 'point_count'], paint: { 'circle-color': CLUSTER.fill, 'circle-radius': ['step', ['get', 'total'], 13, 10, 15, 50, 18], 'circle-stroke-width': 1.5, 'circle-stroke-color': CLUSTER.ring } });
      map.addLayer({ id: 'pl-cluster-n', type: 'symbol', source: 'pl', filter: ['has', 'point_count'], layout: { 'text-field': ['to-string', ['get', 'total']], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-allow-overlap': true }, paint: { 'text-color': CLUSTER.text } });
      map.addLayer({ id: 'pl-pin', type: 'symbol', source: 'pl', filter: ['!', ['has', 'point_count']], layout: { 'icon-image': ['concat', ['get', 'cat'], ['case', ['get', 'approx'], '-ring', '-pin']], 'icon-allow-overlap': true } });
      map.addLayer({ id: 'pl-count-bg', type: 'circle', source: 'pl', filter: ['all', ['!', ['has', 'point_count']], ['>', ['get', 'n'], 1]], paint: { 'circle-radius': 8.5, 'circle-color': CLUSTER.fill, 'circle-translate': [13, -13], 'circle-stroke-width': 1.5, 'circle-stroke-color': CLUSTER.ring } });
      map.addLayer({ id: 'pl-count', type: 'symbol', source: 'pl', filter: ['all', ['!', ['has', 'point_count']], ['>', ['get', 'n'], 1]], layout: { 'text-field': ['to-string', ['get', 'n']], 'text-font': ['Noto Sans Bold'], 'text-size': 10.5, 'text-allow-overlap': true, 'text-offset': [1.24, -1.24] }, paint: { 'text-color': CLUSTER.text } });
      map.on('click', 'pl-cluster', function (ev) { var f = ev.features[0]; map.getSource('pl').getClusterExpansionZoom(f.properties.cluster_id).then(function (z) { self.move(f.geometry.coordinates, z + 0.3); }); });
      map.on('click', 'pl-pin', function (ev) { hooks.select(ev.features[0].properties.key); });
      ['pl-cluster', 'pl-pin'].forEach(function (id) { map.on('mouseenter', id, function () { map.getCanvas().style.cursor = 'pointer'; }); map.on('mouseleave', id, function () { map.getCanvas().style.cursor = ''; if (id === 'pl-pin') hooks.hover(''); }); });
      map.on('mousemove', 'pl-pin', function (ev) { hooks.hover(ev.features[0].properties.key); });
      map.on('moveend', function () { var c = map.getCenter(), b = map.getBounds(); hooks.moved([c.lat, c.lng], { n: b.getNorth(), s: b.getSouth(), e: b.getEast(), w: b.getWest() }); });
      // agreed meetups: their own source and layers, added last so they draw above every other pin and cluster
      map.addImage('meet-pin', meetIcon(40).getContext('2d').getImageData(0, 0, 80, 80), { pixelRatio: 2 });
      map.addSource('meet', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, promoteId: 'id' });
      map.addLayer({ id: 'meet-halo', type: 'circle', source: 'meet', paint: { 'circle-color': colorOf('meet'), 'circle-opacity': 0.3, 'circle-radius': 24 } });
      map.addLayer({ id: 'meet-pin', type: 'symbol', source: 'meet', layout: { 'icon-image': 'meet-pin', 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
      map.on('click', 'meet-pin', function (ev) { hooks.selectMeet(ev.features[0].properties.id); });
      map.on('mouseenter', 'meet-pin', function () { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'meet-pin', function () { map.getCanvas().style.cursor = ''; });
    });
    this.move = function (lnglat, z) { var o = { center: lnglat, zoom: z }; if (RM.matches) map.jumpTo(o); else map.easeTo(Object.assign({ duration: 600 }, o)); };
    this.setPlaces = function (places) { var src = map && map.getSource('pl'); if (src) src.setData({ type: 'FeatureCollection', features: places.map(function (p) { return { type: 'Feature', geometry: { type: 'Point', coordinates: [p.ll[1], p.ll[0]] }, properties: { key: p.key, cat: p.cat, n: p.n, approx: p.approx } }; }) }); };
    this.fit = function (places, c) {
      if (!places.length) { if (c) self.move([c[1], c[0]], 12.5); return; }
      var b = new gl.LngLatBounds(); places.forEach(function (p) { b.extend([p.ll[1], p.ll[0]]); });
      map.fitBounds(b, { padding: { top: 70, bottom: 60, left: 50, right: 70 }, maxZoom: 15, duration: RM.matches ? 0 : 600 });
    };
    this.focus = function (p) { self.move([p.ll[1], p.ll[0]], Math.max(map.getZoom(), 16)); };
    this.setView = function (ll, z) { self.move([ll[1], ll[0]], z); };
    var pulse = 0;
    this.setMeets = function (ms) {
      var src = map && map.getSource('meet'); if (!src) return;
      src.setData({ type: 'FeatureCollection', features: ms.map(function (m) { return { type: 'Feature', geometry: { type: 'Point', coordinates: [m.ll[1], m.ll[0]] }, properties: { id: m.id } }; }) });
      cancelAnimationFrame(pulse);
      if (ms.length && !RM.matches) { var t0 = performance.now(), tick = function (t) { var k = ((t - t0) % 1800) / 1800; try { map.setPaintProperty('meet-halo', 'circle-radius', 22 + 16 * k); map.setPaintProperty('meet-halo', 'circle-opacity', 0.35 * (1 - k)); } catch (e) { return; } pulse = requestAnimationFrame(tick); }; pulse = requestAnimationFrame(tick); }
    };
    this.setBase = function (mode) {
      if (!map || !map.getStyle()) return;
      map.getStyle().layers.forEach(function (l) {
        if (/^(ring|pl|meet)-/.test(l.id)) return;   // our overlays stay
        map.setLayoutProperty(l.id, 'visibility', (l.id.indexOf('sat-') === 0) === (mode === 'satellite') ? 'visible' : 'none');
      });
      map.setPaintProperty('ring-line', 'line-color', ringColor(P)); map.setPaintProperty('ring-fill', 'fill-color', ringColor(P));
    };
    this.setCircle = function (c) { var src = map && map.getSource('ring'); if (src) src.setData({ type: 'FeatureCollection', features: c ? [circlePoly(c.ll, c.miles)] : [] }); };
    this.fitCircle = function (ll, mi) { var b = circleBox(ll, mi); map.fitBounds([[b.w, b.s], [b.e, b.n]], { padding: 24, duration: RM.matches ? 0 : 600 }); };
    this.highlight = function (key, on) { if (key) try { map.setFeatureState({ source: 'pl', id: key }, { hl: on }); } catch (e) {} };
    this.zoom = function (d) { if (d > 0) map.zoomIn(); else map.zoomOut(); };
    this.view = function () { return { center: map.getCenter(), zoom: map.getZoom() }; };
    this.jump = function (v) { map.jumpTo(v); };
    this.resize = function () { if (map) map.resize(); };
    this.destroy = function () { cancelAnimationFrame(pulse); if (map) map.remove(); };
  }

  // Google Maps JavaScript API
  function googleStyles(P) {   // dark street map: deep navy land and water, muted grey roads, no shops or transit icons
    return [
      { elementType: 'geometry', stylers: [{ color: '#0F172A' }] },
      { elementType: 'labels.text.fill', stylers: [{ color: '#94A3B8' }] },
      { elementType: 'labels.text.stroke', stylers: [{ color: '#0F172A' }] },
      { featureType: 'poi', stylers: [{ visibility: 'off' }] },
      { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#13261F' }] },
      { featureType: 'poi.school', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#141E33' }] },
      { featureType: 'transit.station', stylers: [{ visibility: 'off' }] },
      { featureType: 'transit.line', elementType: 'geometry', stylers: [{ color: '#334155' }] },
      { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
      { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#253248' }] },
      { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#2E3B52' }] },
      { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3A4760' }] },
      { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },
      { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: '#131C2E' }] },
      { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0B1E33' }] },
      { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#5F7F95' }] },
      { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#334155' }] },
      { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] }];
  }
  /** Satellite + labels: keep street, campus-building (poi.school), park and place names; hide shops, clinics and transit stops. */
  function hybridStyles() {
    return [
      { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
      { featureType: 'poi.medical', stylers: [{ visibility: 'off' }] },
      { featureType: 'poi.attraction', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
      { featureType: 'transit.station', stylers: [{ visibility: 'off' }] },
      { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] }];
  }
  var googleP = null;
  function loadGoogle(key) {
    if (window.google && window.google.maps && window.google.maps.Map) return Promise.resolve();
    if (googleP) return googleP;
    googleP = new Promise(function (ok, no) {
      window.__cvmGoogleReady = function () { ok(); };
      window.gm_authFailure = function () { hooks.fail('Google Maps rejected the key (check that it allows this site and has the Maps JavaScript API on).'); };
      var s = el('script', { src: 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(key) + '&v=weekly&loading=async&libraries=marker&callback=__cvmGoogleReady', async: true });
      s.onerror = function () { googleP = null; no(new Error('Google Maps could not load (offline or blocked).')); };
      document.head.appendChild(s);
    });
    return googleP;
  }
  function GoogleEngine(box, ll, cfg) {
    var self = this, P = palette(true), map, markers = {}, clusterer = null;   // dark street map
    var useAdvanced = !!cfg.mapId;   // AdvancedMarkerElement needs a Map ID (its base-map look then comes from Google Cloud map styling)
    this.ready = Promise.all([loadGoogle(cfg.key), loadScript(CLUSTERER_JS, function () { return !!window.markerClusterer; }).catch(function () { return null; })]).then(function () {
      var g = window.google.maps;
      var opts = { center: { lat: ll[0], lng: ll[1] }, zoom: HOME_ZOOM_PHONE, disableDefaultUI: true, gestureHandling: 'cooperative', clickableIcons: false, keyboardShortcuts: true,
        mapTypeId: S.base === 'satellite' ? 'hybrid' : 'roadmap', tilt: 0, maxZoom: 21 };   // hybrid = satellite + street names; our own Satellite | Map toggle replaces Google's mapTypeControl
      // with a Map ID, colours come from Google Cloud: ask for Google's dark scheme; without one, our dark JSON style
      if (useAdvanced) { opts.mapId = cfg.mapId; opts.colorScheme = g.ColorScheme ? g.ColorScheme.DARK : 'DARK'; } else opts.styles = S.base === 'satellite' ? hybridStyles() : googleStyles(P);
      map = self.map = new g.Map(box, opts);
      box.setAttribute('aria-label', 'Map of deals, events and meeting places. The list has every item.');
      map.addListener('idle', function () { var c = map.getCenter(), b = map.getBounds(); if (c && b) hooks.moved([c.lat(), c.lng()], { n: b.getNorthEast().lat(), s: b.getSouthWest().lat(), e: b.getNorthEast().lng(), w: b.getSouthWest().lng() }); });
    });
    function pinEl(p, hl) {   // the same canvas pins as the open map
      var size = hl ? 38 : 30, img = el('img', { src: icon(p.cat, hl ? 'hl' : p.approx ? 'ring' : 'pin', size).toDataURL(), alt: '', width: size, height: size });
      if (p.n <= 1) return img;
      var b = el('b', { text: String(p.n) });
      b.setAttribute('style', 'position:absolute;top:-6px;right:-8px;min-width:18px;height:18px;padding:0 4px;box-sizing:border-box;border-radius:9px;background:' + CLUSTER.fill + ';color:' + CLUSTER.text + ';font:700 10.5px/15px Figtree,system-ui,sans-serif;text-align:center;border:1.5px solid ' + CLUSTER.ring);
      var w = el('span', null, [img, b]); w.setAttribute('style', 'position:relative;display:inline-block'); return w;
    }
    function clear() { if (clusterer) clusterer.clearMarkers(); Object.keys(markers).forEach(function (k) { var m = markers[k].m; if (m.setMap) m.setMap(null); else m.map = null; }); markers = {}; }
    this.setPlaces = function (places) {
      var g = window.google.maps; clear();
      var list = places.map(function (p) {
        var m;
        if (useAdvanced) m = new g.marker.AdvancedMarkerElement({ position: { lat: p.ll[0], lng: p.ll[1] }, content: pinEl(p, false), title: p.name, gmpClickable: true });
        else m = new g.Marker({ position: { lat: p.ll[0], lng: p.ll[1] }, title: p.name, optimized: false,
          icon: { url: icon(p.cat, p.approx ? 'ring' : 'pin', 30).toDataURL(), scaledSize: new g.Size(30, 30), anchor: new g.Point(15, 15), labelOrigin: new g.Point(30, 2) },
          label: p.n > 1 ? { text: String(p.n), color: P.cluster, fontSize: '11px', fontWeight: '700' } : null });
        m.addListener(useAdvanced ? 'gmp-click' : 'click', function () { hooks.select(p.key); });
        if (!useAdvanced) { m.addListener('mouseover', function () { hooks.hover(p.key); }); m.addListener('mouseout', function () { hooks.hover(''); }); }
        m.__n = p.n; markers[p.key] = { m: m, p: p }; return m;
      });
      if (window.markerClusterer) {
        var renderer = { render: function (c) {
          var total = c.markers.reduce(function (a, m) { return a + (m.__n || 1); }, 0), r = total < 10 ? 13 : total < 50 ? 15 : 18;
          var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + (2 * r + 4) + '" height="' + (2 * r + 4) + '"><circle cx="' + (r + 2) + '" cy="' + (r + 2) + '" r="' + r + '" fill="' + CLUSTER.fill + '" stroke="' + CLUSTER.ring + '" stroke-width="1.5"/></svg>';
          return new g.Marker({ position: c.position, icon: { url: 'data:image/svg+xml,' + encodeURIComponent(svg), anchor: new g.Point(r + 2, r + 2) }, label: { text: String(total), color: CLUSTER.text, fontSize: '12px', fontWeight: '700' }, zIndex: 1000 + total });
        } };
        var MC = window.markerClusterer, algo = MC.SuperClusterAlgorithm ? new MC.SuperClusterAlgorithm({ maxZoom: CLUSTER_MAX_ZOOM, radius: 60 }) : undefined;   // no clusters at zoom 15+
        clusterer = new MC.MarkerClusterer({ map: map, markers: list, renderer: renderer, algorithm: algo });
      } else list.forEach(function (m) { if (m.setMap) m.setMap(map); else m.map = map; });
    };
    this.fit = function (places, c) {
      var g = window.google.maps;
      if (!places.length) { if (c) { map.setCenter({ lat: c[0], lng: c[1] }); map.setZoom(13); } return; }
      var b = new g.LatLngBounds(); places.forEach(function (p) { b.extend({ lat: p.ll[0], lng: p.ll[1] }); });
      map.fitBounds(b, { top: 70, bottom: 60, left: 50, right: 70 });
      g.event.addListenerOnce(map, 'idle', function () { if (map.getZoom() > 15) map.setZoom(15); });
    };
    this.focus = function (p) { map.panTo({ lat: p.ll[0], lng: p.ll[1] }); if (map.getZoom() < 16) map.setZoom(16); };
    this.setView = function (ll, z) { map.panTo({ lat: ll[0], lng: ll[1] }); map.setZoom(z); };
    var meetMarks = [];
    this.setMeets = function (ms) {
      var g = window.google.maps;
      meetMarks.forEach(function (m) { if (m.setMap) m.setMap(null); else m.map = null; }); meetMarks = [];
      ms.forEach(function (mt) {
        var m;
        if (useAdvanced) { var img = el('img', { src: meetIcon(44).toDataURL(), alt: '', width: 44, height: 44 }); m = new g.marker.AdvancedMarkerElement({ map: map, position: { lat: mt.ll[0], lng: mt.ll[1] }, content: img, title: 'Agreed meetup: ' + mt.place, zIndex: 1000000, gmpClickable: true }); }
        else m = new g.Marker({ map: map, position: { lat: mt.ll[0], lng: mt.ll[1] }, title: 'Agreed meetup: ' + mt.place, zIndex: 1000000, optimized: false,
          icon: { url: meetIcon(44).toDataURL(), scaledSize: new g.Size(44, 44), anchor: new g.Point(22, 22) } });
        m.addListener(useAdvanced ? 'gmp-click' : 'click', function () { hooks.selectMeet(mt.id); });
        meetMarks.push(m);
      });
    };
    var circ = null;
    this.setBase = function (mode) {
      map.setMapTypeId(mode === 'satellite' ? 'hybrid' : 'roadmap'); map.setTilt(0);
      if (!useAdvanced) map.setOptions({ styles: mode === 'satellite' ? hybridStyles() : googleStyles(P) });
      if (circ) circ.setOptions({ strokeColor: ringColor(P), fillColor: ringColor(P) });
    };
    this.setCircle = function (c) {
      var g = window.google.maps;
      if (!c) { if (circ) circ.setMap(null); return; }
      if (!circ) circ = new g.Circle({ clickable: false, strokeColor: ringColor(P), strokeOpacity: 0.75, strokeWeight: 2, fillColor: ringColor(P), fillOpacity: 0.05 });
      circ.setCenter({ lat: c.ll[0], lng: c.ll[1] }); circ.setRadius(c.miles * 1609.344); circ.setMap(map);
    };
    this.fitCircle = function (ll, mi) { var b = circleBox(ll, mi); map.fitBounds({ north: b.n, south: b.s, east: b.e, west: b.w }, 24); };
    this.highlight = function (key, on) {
      var r = markers[key]; if (!r) return; var g = window.google.maps;
      if (useAdvanced) { r.m.content = pinEl(r.p, on); r.m.zIndex = on ? 999 : null; }
      else { r.m.setIcon({ url: icon(r.p.cat, on ? 'hl' : r.p.approx ? 'ring' : 'pin', on ? 38 : 30).toDataURL(), scaledSize: new g.Size(on ? 38 : 30, on ? 38 : 30), anchor: new g.Point(on ? 19 : 15, on ? 19 : 15), labelOrigin: new g.Point(on ? 38 : 30, 2) }); r.m.setZIndex(on ? 999 : null); }
    };
    this.zoom = function (d) { map.setZoom(map.getZoom() + (d > 0 ? 1 : -1)); };
    this.view = function () { var c = map.getCenter(); return { center: [c.lng(), c.lat()], zoom: map.getZoom() }; };
    this.jump = function (v) { map.setCenter({ lat: v.center[1], lng: v.center[0] }); map.setZoom(v.zoom); };
    this.resize = function () {};
    this.destroy = function () { clear(); if (circ) circ.setMap(null); meetMarks.forEach(function (m) { if (m.setMap) m.setMap(null); else m.map = null; }); box.textContent = ''; };
  }

  function mapsConfig() {   // website only: the Worker says whether a Google Maps key is set
    if (S.cfg) return Promise.resolve(S.cfg);
    if (!WEBSITE || !window.fetch) return Promise.resolve(S.cfg = {});
    return fetch('/api/maps-config', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })
      .then(function (j) { S.cfg = { key: typeof j.googleMapsKey === 'string' ? j.googleMapsKey : '', mapId: typeof j.googleMapId === 'string' ? j.googleMapId : '' }; return S.cfg; });
  }
  function startEngine(forceOpen) {
    var box = S.canvas; if (!box || S.engine || S.mapState === 'loading') return;
    var c = center() || [39.5, -98.35];
    S.mapState = 'loading'; S.mapErr = ''; S.tone = dark() ? 'dark' : 'light'; renderMapMsg();
    mapsConfig().then(function (cfg) {
      var google = !forceOpen && cfg && cfg.key;
      var eng = google ? new GoogleEngine(box, c, cfg) : new MapLibreEngine(box, c);
      S.engine = eng; S.engineName = google ? 'google' : 'open';
      if (google) S.engineNote = 'Map: Google Maps';
      else if (!/couldn’t load/.test(S.engineNote)) S.engineNote = WEBSITE ? 'Map: OpenStreetMap. Google Maps turns on once the site has a key.' : 'Map: OpenStreetMap';
      return eng.ready.then(function () {
        if (S.engine !== eng) return;
        S.mapState = 'ready'; renderMapMsg(); renderEngineNote();
        eng.setPlaces(S.places);
        drawCircle();
        eng.setMeets(meetPins());
        if (S.keepView) { try { eng.jump(S.keepView); } catch (e) {} S.keepView = null; } else if (!focusMeets(false)) goHome();
        if (S.sel) eng.highlight(S.sel, true);
      });
    }).catch(function (e) { fallback(String((e && e.message) || e)); });
  }
  function freshCanvas() {   // a clean map container (Google leaves its own inline styles and listeners on the old one)
    var old = S.canvas, n = el('div', { class: 'cvm-canvas' });
    if (old && old.parentNode) old.parentNode.replaceChild(n, old);
    S.canvas = n; if (S.els) S.els.canvas = n;
  }
  function fallback(why) {   // Google failed: use the open map instead; the open map failed too: say so, the list still works
    console.error('Caravan Map:', why);
    var wasGoogle = S.engineName === 'google';
    if (S.engine) try { S.engine.destroy(); } catch (e) {}
    S.engine = null; S.mapState = 'idle'; freshCanvas();
    if (wasGoogle) { S.engineName = 'open'; S.engineNote = 'Google Maps couldn’t load, so this is OpenStreetMap. ' + why; renderEngineNote(); startEngine(true); return; }
    S.mapState = 'error'; S.mapErr = 'The map couldn’t load (no connection, or the map service is blocked). The list still has everything.'; renderMapMsg();
  }

  // ---------- selection ----------
  function hoverPlace(key, from) {
    if (key === S.hl) return;
    if (S.engine && S.mapState === 'ready') { if (S.hl && S.hl !== S.sel) S.engine.highlight(S.hl, false); if (key) S.engine.highlight(key, true); }
    S.hl = key;
    if (from === 'map' && S.els.list) [].forEach.call(S.els.list.querySelectorAll('li[data-place]'), function (li) { li.classList.toggle('cvm-hl', !!key && li.getAttribute('data-place') === key); });
  }
  function selectPlace(key, fly) {
    var p = S.places.filter(function (x) { return x.key === key; })[0]; if (!p) return;
    if (S.engine && S.mapState === 'ready') { if (S.sel && S.sel !== key) S.engine.highlight(S.sel, false); S.engine.highlight(key, true); if (fly) S.engine.focus(p); }
    S.sel = key; S.hl = key; renderCard(p);
    if (S.els.list) [].forEach.call(S.els.list.querySelectorAll('li[data-place]'), function (li) { li.classList.toggle('cvm-hl', li.getAttribute('data-place') === key); });
  }
  function closeCard() {
    if (S.sel && S.engine && S.mapState === 'ready') S.engine.highlight(S.sel, false);
    S.sel = ''; S.selMeet = ''; if (S.els.card) { S.els.card.remove(); S.els.card = null; }
    if (S.els.list) [].forEach.call(S.els.list.querySelectorAll('.cvm-meet'), function (c) { c.classList.remove('cvm-hl'); });
  }
  function meetWhen(m) { return m.when ? new Date(m.when).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Time to decide in your chat'; }
  function meetWhere(m) { return m.kind === 'event' && m.title ? m.title + ' · ' + m.place : m.place + (m.area ? ' · ' + m.area : ''); }
  function meetDirections(m) { return m.ll ? directions(m.ll) : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(m.place + ', ' + S.city); }
  function openChat(m) { try { if (window.CaravanDM && window.CaravanDM.open) window.CaravanDM.open({ id: m.withId, name: m.withName }); } catch (e) {} }
  function meetActions(m, inCard) {
    return el('div', { class: inCard ? 'cvm-cta' : 'cvm-meet-acts' }, [
      !inCard && m.ll ? el('button', { type: 'button', class: 'cvm-meet-pri', text: 'Center on map', onclick: function () { selectMeet(m.id, true); if (window.innerWidth <= 900 && S.els.mapbox) S.els.mapbox.scrollIntoView({ behavior: RM.matches ? 'auto' : 'smooth', block: 'center' }); } }) : null,
      el('a', { class: inCard ? 'cvm-sec' : '', href: meetDirections(m), target: '_blank', rel: 'noopener noreferrer', text: m.ll ? 'Get directions ↗' : 'Find on Google Maps ↗' }),
      el('button', { type: 'button', class: inCard ? 'cvm-pri' : '', text: 'Open chat with ' + m.withName.split(' ')[0], onclick: function () { openChat(m); } })]);
  }
  function selectMeet(id, fly) {
    var m = S.meets.filter(function (x) { return x.id === id; })[0]; if (!m) return;
    closeCard(); S.selMeet = id;
    if (fly && m.ll && S.engine && S.mapState === 'ready') S.engine.focus(m);
    if (S.els.list) [].forEach.call(S.els.list.querySelectorAll('.cvm-meet'), function (c) { c.classList.toggle('cvm-hl', c.getAttribute('data-meet') === id); });
    var badge = el('span', { class: 'cvm-badge' }, [dot('meet'), 'Agreed meetup']); badge.style.color = 'var(--m-meet)';
    var card = el('section', { class: 'cvmap-card cvmap-card-meet', role: 'dialog', 'aria-labelledby': 'cvmap-card-t' }, [
      el('span', { class: 'cvm-grab', 'aria-hidden': 'true' }), el('button', { type: 'button', class: 'cvm-x', 'aria-label': 'Close', text: '×', onclick: function () { closeCard(); } }), badge,
      el('h3', { id: 'cvmap-card-t', text: 'Meeting ' + m.withName }), el('p', { class: 'cvm-deal', text: meetWhere(m) }), el('p', { text: meetWhen(m) }), meetActions(m, true)]);
    S.els.mapbox.appendChild(card); S.els.card = card;
  }
  function meetSection() {   // featured cards at the top of the list
    var wrap = el('div', { class: 'cvm-meets', role: 'region', 'aria-label': 'Agreed meetups' });
    wrap.appendChild(el('h3', { class: 'cvm-sec-h', style: 'position:static;margin:-12px -12px 0;border-radius:0' }, [dot('meet'), CATS.meet.label + ' · ' + S.meets.length]));
    S.meets.forEach(function (m) {
      wrap.appendChild(el('div', { class: 'cvm-meet' + (S.selMeet === m.id ? ' cvm-hl' : ''), 'data-meet': m.id }, [
        el('span', { class: 'cvm-meet-badge' }, ['Agreed meetup']),
        el('h4', { text: 'Meeting ' + m.withName }),
        el('p', null, [el('b', { text: meetWhere(m) })]),
        el('p', { text: meetWhen(m) + (m.ll ? '' : ' · not on the map yet') }),
        meetActions(m, false)]));
    });
    return wrap;
  }

  // ---------- render ----------
  var SVG = {
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg>',
    fit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>' };
  function iconBtn(kind, label, fn) { var b = el('button', { type: 'button', 'aria-label': label, title: label, onclick: fn }); b.innerHTML = SVG[kind]; return b; }   // authored SVG only
  function dot(cat) { var i = el('span', { class: 'cvm-dot', 'aria-hidden': 'true' }); i.style.setProperty('background', 'var(--m-' + cat + ')', 'important'); return i; }   // a span: the light theme recolours some <i> elements with !important
  function build() {
    var h = S.host; h.textContent = ''; h.className = 'cv-map';
    var cities = ((S.index && S.index.cities) || []).map(function (c) { return c.city; });
    var sel = el('select', { id: 'cv-map-city', 'aria-label': 'Area', onchange: function () { S.city = sel.value; loadCity(); } }, cities.map(function (c) { return el('option', { value: c, text: c }); }));
    sel.value = S.city;
    var q = el('input', { type: 'search', id: 'cv-map-q', placeholder: 'Search deals, events and places', 'aria-label': 'Search the map', value: S.q,
      oninput: function () { S.q = q.value; S.more = {}; closeCard(); refresh(false); } });
    var scope = el('div', { class: 'cvm-scope', role: 'group', 'aria-label': 'What the map shows' });
    var ints = el('div', { class: 'cvm-ints' });
    var layers = el('div', { class: 'cvm-pills', role: 'group', 'aria-label': 'Type' });
    var range = el('div', { class: 'cvm-pills', role: 'group', 'aria-label': 'When' });
    var dist = el('div', { class: 'cvm-pills', role: 'group', 'aria-label': 'Distance' });
    var home = el('button', { type: 'button', class: 'cvm-home', onclick: function () { closeCard(); if (S.view) { S.view = null; refresh(false); } goHome(); } });
    var area = el('button', { type: 'button', class: 'cvm-area', hidden: true, text: 'Search this area', onclick: function () {
      if (!S.lastBounds) return; S.view = S.lastBounds; S.more = {}; closeCard(); area.hidden = true; refresh(false); } });
    var baseTog = el('div', { class: 'cvm-base', role: 'group', 'aria-label': 'Map view' });
    var sub = el('p', { class: 'cvm-sub' });
    var tog = el('button', { type: 'button', class: 'cvm-tog', 'aria-pressed': String(!S.listOpen), text: S.listOpen ? 'Hide list' : 'Show list', onclick: function () {
      S.listOpen = !S.listOpen; tog.textContent = S.listOpen ? 'Hide list' : 'Show list'; tog.setAttribute('aria-pressed', String(!S.listOpen));
      S.els.body.classList.toggle('cvm-full', !S.listOpen); setTimeout(function () { if (S.engine && S.engine.resize) S.engine.resize(); }, 30); } });
    var canvas = S.canvas || (S.canvas = el('div', { class: 'cvm-canvas' }));
    var msg = el('div', { class: 'cvm-mapmsg', role: 'status' }), engineNote = el('p', { class: 'cvm-engine' });
    var ctl = el('div', { class: 'cvm-ctl' }, [iconBtn('plus', 'Zoom in', function () { if (S.engine && S.mapState === 'ready') S.engine.zoom(1); }), iconBtn('minus', 'Zoom out', function () { if (S.engine && S.mapState === 'ready') S.engine.zoom(-1); }),
      iconBtn('fit', 'Show everything', function () { closeCard(); if (S.engine && S.mapState === 'ready') S.engine.fit(S.places, center()); })]);
    var mapbox = el('div', { class: 'cvm-mapbox', role: 'region', 'aria-label': 'Map' }, [canvas, home, area, ctl, baseTog, engineNote, msg]);   // no legend over the map: the colour-coded pills above are the key
    var list = el('div', { class: 'cvm-scroll', id: 'cv-map-list' }), lhead = el('div', { class: 'cvm-lhead', role: 'status', 'aria-live': 'polite' });
    var body = el('div', { class: 'cvm-body' + (S.listOpen ? '' : ' cvm-full') }, [mapbox, el('section', { class: 'cvm-list', 'aria-label': 'Everything on the map' }, [lhead, list])]);
    h.appendChild(el('div', null, [el('h1', { text: 'Map' }), sub]));
    h.appendChild(scope);
    h.appendChild(el('div', { class: 'cvm-bar' }, [sel, q]));
    h.appendChild(el('div', { class: 'cvm-row' }, [layers, tog]));
    h.appendChild(ints);
    h.appendChild(range);
    h.appendChild(dist);
    h.appendChild(body);
    h.appendChild(el('p', { class: 'cvm-note' }, [el('span', { class: 'cvm-ring', 'aria-hidden': 'true' }), ' A ringed pin is an event on campus whose exact place isn’t listed. Event places are matched from each venue name using OpenStreetMap, so a pin can be slightly off. Check the organiser’s or restaurant’s page before you go.']));
    S.els = { scope: scope, ints: ints, canvas: canvas, msg: msg, list: list, lhead: lhead, sel: sel, layers: layers, range: range, dist: dist, home: home, area: area, baseTog: baseTog, sub: sub, mapbox: mapbox, body: body, engineNote: engineNote, card: null };
    renderPills(); renderEngineNote(); renderScope(); renderBase();
    if (S.engine) setTimeout(function () { if (S.engine && S.engine.resize) S.engine.resize(); }, 0);
  }
  function pill(text, on, onclick, extra) { return el('button', Object.assign({ type: 'button', class: 'cvm-pill', 'aria-pressed': String(on), onclick: onclick }, extra || {}), typeof text === 'string' ? [text] : text); }
  function renderPills() {
    var L = S.els.layers, R = S.els.range, Dd = S.els.dist; if (!L) return;
    var counts = { deal: 0, event: 0, spot: 0 }; S.items.forEach(function (it) { counts[it.cat]++; });
    var all = ORDER.every(function (k) { return S.layers[k]; });
    var go = function (fit) { S.more = {}; closeCard(); refresh(fit); };
    var Sc = S.els.scope;
    if (Sc) { Sc.textContent = '';
      [['foryou', '✨ For You'], ['all', '🌐 Show All Campus Events']].forEach(function (o) {
        Sc.appendChild(el('button', { type: 'button', 'aria-pressed': String(S.scope === o[0]), text: o[1], onclick: function () { if (S.scope === o[0]) return; S.scope = o[0]; go(false); } })); }); }
    renderInterests();
    L.textContent = ''; L.appendChild(el('span', { class: 'cvm-lbl', text: 'Show' }));
    if (S.scope === 'foryou') {   // For You: colour-coded toggles that double as the map key
      var fc = { invited: 0, saved: 0, match: 0, deal: 0 }; S.items.forEach(function (it) { if (it.cat === 'deal') fc.deal++; else if (it.why) fc[it.why.kind]++; });
      fc.invited += S.meets.length;
      Object.keys(FY).forEach(function (k) {
        var b = pill([dotFor(FY[k].color, S.fy[k]), FY[k].label, el('small', { text: String(fc[k]) })], S.fy[k], function () { S.fy[k] = !S.fy[k]; go(false); }, { class: 'cvm-pill cvm-cat', 'aria-label': FY[k].label + ', ' + fc[k] + (S.fy[k] ? ', shown' : ', hidden') });
        if (S.fy[k]) b.style.setProperty('border-color', 'var(--m-' + FY[k].color + ')', 'important');
        L.appendChild(b);
      });
    } else {
    L.appendChild(pill('All', all, function () { ORDER.forEach(function (k) { S.layers[k] = true; }); saveLayers(); go(false); }));
    ORDER.forEach(function (k) {   // each type switches on and off on its own
      var b = pill([dotFor(k, S.layers[k]), CATS[k].label, S.layers[k] ? el('small', { text: String(counts[k]) }) : null], S.layers[k],
        function () { S.layers[k] = !S.layers[k]; saveLayers(); go(false); }, { class: 'cvm-pill cvm-cat', 'aria-label': CATS[k].label + (S.layers[k] ? ', ' + counts[k] + ', shown' : ', hidden') });
      if (S.layers[k]) b.style.setProperty('border-color', 'var(--m-' + k + ')', 'important');
      L.appendChild(b);
    });
    }
    R.textContent = ''; R.appendChild(el('span', { class: 'cvm-lbl', text: 'When' }));
    RANGES.forEach(function (r) { R.appendChild(pill(r.label, S.range === r.k, function () { S.range = r.k; go(false); })); });
    Dd.textContent = ''; Dd.appendChild(el('span', { class: 'cvm-lbl', text: 'Distance' }));
    DISTANCES.forEach(function (d) { Dd.appendChild(pill(isFinite(d) ? d + ' mi' : 'Any', S.dist === d && !S.view, function () { S.dist = d; S.distAuto = false; S.view = null; go('dist'); })); });
  }
  function renderInterests() {   // For You: the profile interests that drive matches, each removable; Manage / Clear
    var box = S.els.ints; if (!box) return; box.textContent = '';
    if (S.scope !== 'foryou') { box.hidden = true; return; }
    box.hidden = false;
    var act = interests(), all = allInterests(), muted = all.filter(function (x) { return S.muted.indexOf(x.name) >= 0; });
    box.appendChild(el('span', { class: 'cvm-lbl', text: 'Matching' }));
    if (!all.length) { box.appendChild(el('span', { class: 'cvm-ints-t', text: 'No interests on your profile yet.' })); box.appendChild(el('button', { type: 'button', class: 'cvm-linkbtn', text: 'Add clubs & interests', onclick: goProfile })); return; }
    if (!act.length) box.appendChild(el('span', { class: 'cvm-ints-t', text: 'Interest matches are off.' }));
    act.forEach(function (x) { box.appendChild(el('span', { class: 'cvm-int' }, [x.name, el('button', { type: 'button', 'aria-label': 'Stop matching ' + x.name, title: 'Stop matching ' + x.name, text: '×', onclick: function () { muteInterest(x.name); } })])); });
    if (act.length > 1) box.appendChild(el('button', { type: 'button', class: 'cvm-linkbtn', text: 'Clear matched interests', onclick: clearInterests }));
    if (muted.length) box.appendChild(el('button', { type: 'button', class: 'cvm-linkbtn', text: 'Restore ' + muted.length + ' removed', onclick: function () { S.muted = S.muted.filter(function (n) { return !all.some(function (x) { return x.name === n; }); }); saveMuted(); refresh(false); } }));
  }
  function goProfile() { try { window.dispatchEvent(new CustomEvent('caravan-go', { detail: 'profile' })); } catch (e) {} }
  function dotFor(cat, on) { var i = dot(cat); if (!on) { i.style.setProperty('background', 'transparent', 'important'); i.style.boxShadow = 'inset 0 0 0 2px var(--m-' + cat + ')'; } return i; }
  function renderBase() {   // Satellite | Map
    var t = S.els.baseTog; if (!t) return; t.textContent = '';
    [['satellite', 'Satellite'], ['map', 'Map']].forEach(function (o) {
      t.appendChild(el('button', { type: 'button', 'aria-pressed': String(S.base === o[0]), text: o[1], onclick: function () {
        if (S.base === o[0]) return; S.base = o[0];
        try { localStorage.setItem('caravan.map.base.v2', S.base); } catch (e) {}
        if (S.engine && S.mapState === 'ready' && S.engine.setBase) S.engine.setBase(S.base);
        renderBase();
      } }));
    });
  }
  function renderScope() {   // the line under the title and the map's "Back to …" button
    var a = anchor(), n = housingOf(a).length;
    if (S.els.sub) S.els.sub.textContent = (a && a.school ? 'Around ' + a.name + '. ' : '') + (S.scope === 'foryou'
      ? 'For You shows your invites and meetups, saved events, events that match your interests, and every nearby food deal.'
      : 'Every campus event, deal and meeting place' + (n ? ' (1.5 mi covers all ' + n + ' campus housing locations)' : '') + '.') + ' Tap a pin for details; use two fingers (or Ctrl + scroll) to move the map.';
    if (S.els.home) S.els.home.textContent = 'Back to ' + (a ? a.name : 'campus');
  }
  function suggestions() {   // ways to widen an empty search: time / type first, then distance, then the keyword
    var out = [], i = RANGES.findIndex(function (r) { return r.k === S.range; }), j = DISTANCES.indexOf(S.dist);
    if (S.layers.event) RANGES.slice(i + 1, i + 3).forEach(function (r) { out.push({ g: 'first', label: r.k === 'week' ? 'Show this week' : 'Show ' + r.label.toLowerCase(), apply: function () { S.range = r.k; } }); });
    ORDER.filter(function (k) { return !S.layers[k]; }).forEach(function (k) { out.push({ g: 'first', label: 'Add ' + CATS[k].label.toLowerCase(), apply: function () { S.layers[k] = true; saveLayers(); } }); });
    DISTANCES.slice(j + 1, j + 3).forEach(function (d) { out.push({ g: 'area', fit: 'dist', label: isFinite(d) ? 'Expand to ' + d + (d === 1 ? ' mile' : ' miles') : 'Any distance', apply: function () { S.dist = d; S.distAuto = false; } }); });
    if (S.q.trim()) out.push({ g: 'search', label: 'Clear “' + S.q.trim().slice(0, 24) + '”', apply: function () { S.q = ''; var box = document.getElementById('cv-map-q'); if (box) box.value = ''; } });
    return out;
  }
  function emptyCard() {
    var tips = suggestions(), rg = RANGES.filter(function (r) { return r.k === S.range; })[0];
    var what = [ORDER.filter(function (k) { return S.layers[k]; }).map(function (k) { return CATS[k].label.toLowerCase(); }).join(' or '),
      S.layers.event && rg ? rg.label.toLowerCase() : '', isFinite(S.dist) ? 'within ' + S.dist + ' mi' : '', S.q.trim() ? 'matching “' + S.q.trim() + '”' : ''].filter(Boolean).join(', ');
    var box = el('div', { class: 'cvm-none', role: 'status' }, [el('p', { class: 'cvm-none-t', text: 'Nothing matches yet' }), el('p', { text: 'No ' + what + '.' + (tips.length ? ' Widen the search:' : '') })]);
    [['first', 'Try first'], ['area', 'Then a wider area'], ['search', 'Or']].forEach(function (grp) {
      var list = tips.filter(function (t) { return t.g === grp[0]; }); if (!list.length) return;
      box.appendChild(el('p', { class: 'cvm-none-h', text: grp[1] }));
      box.appendChild(el('div', { class: 'cvm-sugs' }, list.map(function (t) { return el('button', { type: 'button', class: 'cvm-sug', text: t.label, onclick: function () { t.apply(); S.more = {}; closeCard(); if (t.fit) S.view = null; refresh(t.fit ? 'dist' : false); } }); })));
    });
    if (!tips.length) box.appendChild(el('p', { text: 'Everything is already as wide as it goes. Try another area in the menu above.' }));
    return box;
  }
  function renderEngineNote() { var n = S.els.engineNote; if (!n) return; n.textContent = S.engineNote || ''; n.hidden = !S.engineNote; }
  function renderMapMsg() {
    var m = S.els.msg; if (!m) return; m.textContent = ''; m.hidden = S.mapState === 'ready';
    if (S.mapState === 'error') m.appendChild(el('div', null, [el('p', { text: S.mapErr }), el('button', { type: 'button', class: 'cvm-more', text: 'Try again', onclick: function () { S.mapState = 'idle'; startEngine(true); } })]));
    else if (S.mapState !== 'ready') m.appendChild(el('p', { text: 'Loading the map…' }));
  }
  function whenText(e, t) {
    var d = new Date(t);
    if (t < Date.now() && e.end) return 'Runs until ' + new Date(Date.parse(e.end)).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) + (e.all_day ? ' · all day' : ' · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }));
  }
  function distText(it) { var o = origin(); return it.miles == null || !o ? '' : (it.miles < 0.1 ? 'On ' + o.name + ' campus' : it.miles.toFixed(it.miles < 10 ? 1 : 0) + ' mi from ' + o.name); }
  function goDeals() { try { window.dispatchEvent(new CustomEvent('caravan-go', { detail: 'deals' })); } catch (e) {} }
  function renderCard(p) {
    if (S.els.card) S.els.card.remove();
    var first = p.items[0], kids = [el('span', { class: 'cvm-grab', 'aria-hidden': 'true' }), el('button', { type: 'button', class: 'cvm-x', 'aria-label': 'Close', text: '×', onclick: function () { closeCard(); } })];
    var badge = el('span', { class: 'cvm-badge' }, [dot(p.cat), CATS[p.cat].one]); badge.style.color = 'var(--m-' + p.cat + ')'; kids.push(badge);
    var cta = el('div', { class: 'cvm-cta' });
    var kinds = ORDER.filter(function (k) { return p.items.some(function (it) { return it.cat === k; }); });
    if (kinds.length > 1 || (p.n > 1 && p.cat !== 'event')) {   // everything at this spot in one card
      badge.textContent = ''; badge.appendChild(dot(p.cat)); badge.appendChild(document.createTextNode(p.n + ' things here'));
      var label = p.items.filter(function (it) { return it.cat === 'spot'; })[0] || p.items.filter(function (it) { return !it.approx; })[0] || first;
      kids.push(el('h3', { id: 'cvmap-card-t', text: label.cat === 'deal' ? label.d.restaurant : label.cat === 'spot' ? label.v.name : label.name }));
      kids.push(el('p', { text: kinds.map(function (k) { var c = p.items.filter(function (it) { return it.cat === k; }).length; return c + ' ' + (c === 1 ? CATS[k].one.toLowerCase() : CATS[k].label.toLowerCase()); }).join(' · ') + (distText(first) ? ' · ' + distText(first) : '') }));
      var ul2 = el('ol');
      p.items.slice().sort(function (a, b) { return ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat) || (a.sortKey - b.sortKey); }).slice(0, 6).forEach(function (it) {
        var head = it.cat === 'deal' ? it.d.restaurant + ': ' + it.d.title : it.cat === 'spot' ? it.v.name : it.e.title;
        var sub2 = it.cat === 'deal' ? (it.d.until ? 'Valid until ' + dayText(it.d.until) : 'Food deal') : it.cat === 'spot' ? (SPOT_KIND[it.v.kind] || 'Meeting place') : whenText(it.e, it.t);
        ul2.appendChild(el('li', null, [dot(it.cat), ' ', head, el('span', { text: sub2 })]));
      });
      kids.push(ul2);
      if (p.n > 6) kids.push(el('p', { text: 'And ' + (p.n - 6) + ' more in the list.' }));
      if (kinds.indexOf('deal') >= 0) cta.appendChild(el('button', { type: 'button', class: 'cvm-pri', text: 'View deals', onclick: goDeals }));
      if (!p.approx) cta.appendChild(el('a', { class: 'cvm-sec', href: directions(p.ll), target: '_blank', rel: 'noopener noreferrer', text: 'Directions ↗' }));
      kids.push(cta);
      var card0 = el('section', { class: 'cvmap-card', role: 'dialog', 'aria-labelledby': 'cvmap-card-t' }, kids);
      S.els.mapbox.appendChild(card0); S.els.card = card0; return;
    }
    if (p.cat === 'deal') {
      var d = first.d;
      kids.push(el('h3', { id: 'cvmap-card-t', text: d.restaurant }), el('p', { class: 'cvm-deal', text: d.title }));
      if (d.details) kids.push(el('p', { text: d.details.length > 180 ? d.details.slice(0, 177) + '…' : d.details }));
      kids.push(el('p', { text: [d.address, distText(first)].filter(Boolean).join(' · ') }));
      var valid = [d.until ? 'Valid until ' + dayText(d.until) : '', d.kind === 'listed' && d.checked ? 'Checked ' + dayText(d.checked) : ''].filter(Boolean).join(' · ');
      if (valid) kids.push(el('p', { text: valid }));
      cta.appendChild(el('button', { type: 'button', class: 'cvm-pri', text: 'View deal', onclick: goDeals }));
    } else if (p.cat === 'spot') {
      var v = first.v;
      kids.push(el('h3', { id: 'cvmap-card-t', text: v.name }), el('p', { text: [SPOT_KIND[v.kind] || 'Meeting place', shortName(v.school)].filter(Boolean).join(' · ') }));
      if (v.note) kids.push(el('p', { text: v.note }));
      if (distText(first)) kids.push(el('p', { text: distText(first) }));
    } else {
      kids.push(el('h3', { id: 'cvmap-card-t', text: p.n === 1 ? first.e.title : p.name }));
      if (p.n === 1) {
        if (first.why) kids.push(whyPill(first));
        kids.push(el('p', { text: whenText(first.e, first.t) }), el('p', { text: p.approx ? ((first.e.venue && !JUNK.test(first.e.venue) ? first.e.venue + ' · ' : '') + p.name + ' (exact place not listed)') : p.name }));
        if (first.e.url) cta.appendChild(el('a', { class: 'cvm-pri', href: first.e.url, target: '_blank', rel: 'noopener noreferrer', text: 'View details ↗' }));
      } else {
        kids.push(el('p', { text: p.n + ' events' + (p.approx ? ' · exact places not listed' : '') + (distText(first) ? ' · ' + distText(first) : '') }));
        var ol = el('ol'); p.items.filter(visible).slice(0, 4).forEach(function (it) { ol.appendChild(el('li', null, [it.e.title, whyPill(it, true), el('span', { text: whenText(it.e, it.t) })])); }); kids.push(ol);
        if (p.n > 4) kids.push(el('p', { text: 'And ' + (p.n - 4) + ' more in the list.' }));
      }
    }
    if (!(p.cat === 'event' && p.approx)) cta.appendChild(el('a', { class: 'cvm-sec', href: directions(p.ll), target: '_blank', rel: 'noopener noreferrer', text: 'Directions ↗' }));
    if (cta.children.length) kids.push(cta);
    var card = el('section', { class: 'cvmap-card', role: 'dialog', 'aria-labelledby': 'cvmap-card-t' }, kids);
    S.els.mapbox.appendChild(card); S.els.card = card;
  }
  function itemRow(it) {
    var lead, lines = [], acts = [];
    if (it.cat === 'event') {
      var d = new Date(it.t);
      lead = el('div', { class: 'cvm-date', 'aria-hidden': 'true' }, [el('small', { text: d.toLocaleDateString('en-US', { weekday: 'short' }) }), el('b', { text: String(d.getDate()) }), el('small', { text: d.toLocaleDateString('en-US', { month: 'short' }) })]);
      lines.push(el('h4', { text: it.e.title }), whyPill(it, true), el('p', { text: whenText(it.e, it.t) }),
        el('p', { text: (it.approx ? ((it.e.venue && !JUNK.test(it.e.venue) ? it.e.venue + ' · ' : '') + it.name + ' (exact place not listed)') : it.name) + ((it.e.schools || [])[0] ? ' · ' + shortName(it.e.schools[0]) : '') }));
      if (it.e.url) acts.push(el('a', { href: it.e.url, target: '_blank', rel: 'noopener noreferrer', text: 'Details ↗' }));
    } else {
      var cv = el('canvas', { width: 60, height: 60, 'aria-hidden': 'true' }); cv.getContext('2d').drawImage(icon(it.cat, 'pin', 30), 0, 0);
      lead = el('div', { class: 'cvm-ico' }, [cv]);
      if (it.cat === 'deal') lines.push(el('h4', { text: it.d.restaurant }), el('p', { text: it.d.title }), el('p', { text: [distText(it), it.d.until ? 'until ' + dayText(it.d.until) : ''].filter(Boolean).join(' · ') }));
      else lines.push(el('h4', { text: it.v.name }), el('p', { text: [SPOT_KIND[it.v.kind] || 'Meeting place', distText(it)].filter(Boolean).join(' · ') }));
    }
    var pk = it.pin || it.place;
    acts.unshift(el('button', { type: 'button', class: 'cvm-linkbtn', text: 'Show on map', 'aria-label': 'Show ' + (it.e ? it.e.title : it.name) + ' on the map',
      onfocus: function () { hoverPlace(pk, 'list'); },
      onclick: function () { selectPlace(pk, true); if (window.innerWidth <= 900 && S.els.mapbox) S.els.mapbox.scrollIntoView({ behavior: RM.matches ? 'auto' : 'smooth', block: 'center' }); } }));
    lines.push(el('div', { class: 'cvm-acts' }, acts));
    var li = el('li', { 'data-place': pk, onmouseenter: function () { hoverPlace(pk, 'list'); }, onmouseleave: function () { hoverPlace(S.sel || '', 'list'); } }, [lead, el('div', { class: 'cvm-it' }, lines)]);
    if (S.hl === pk) li.classList.add('cvm-hl');
    return li;
  }
  function renderList() {
    var list = S.els.list, head = S.els.lhead; if (!list) return;
    list.textContent = ''; head.textContent = '';
    if (S.loading) {   // still placeholder rows in the list's shape (no shimmer)
      head.appendChild(el('span', { text: 'Loading…' }));
      for (var k = 0; k < 5; k++) list.appendChild(el('div', { class: 'calm-skel-row', 'aria-hidden': 'true' }, [el('span', { class: 'calm-skel' }), el('div', null, [el('span', { class: 'calm-skel', style: 'height:13px;width:' + (70 - k * 6) + '%' }), el('span', { class: 'calm-skel', style: 'height:11px;width:45%' })])]));
      return; }
    if (S.err) { list.appendChild(el('p', { class: 'cvm-empty', text: S.err })); return; }
    var shown = S.items.filter(visible);
    if (S.scope === 'foryou') { forYouList(shown); return; }
    if (S.meets.length) list.appendChild(meetSection());   // agreed meetups: first, whatever the filters
    if (!ORDER.some(function (k) { return S.layers[k]; })) { head.appendChild(el('span', { text: 'No types selected' })); list.appendChild(el('p', { class: 'cvm-empty', text: 'Pick at least one type to see places.' })); return; }
    if (S.view) head.appendChild(el('span', { class: 'chip' }, ['In this map area ', el('button', { type: 'button', class: 'cvm-linkbtn', text: 'Back to ' + ((anchor() || {}).name || 'campus'), onclick: function () { S.view = null; closeCard(); refresh(false); goHome(); } })]));
    head.appendChild(el('span', null, [el('b', { text: String(shown.length) }), shown.length === 1 ? ' item at ' : ' items at ', el('b', { text: String(S.places.length) }), S.places.length === 1 ? ' place' : ' places', S.meets.length ? ' · ' : '', S.meets.length ? el('b', { text: S.meets.length + ' agreed meetup' + (S.meets.length === 1 ? '' : 's') }) : null]));
    if (!shown.length) { list.appendChild(emptyCard()); return; }
    ORDER.forEach(function (cat) {
      if (!S.layers[cat]) return;
      var rows = shown.filter(function (it) { return it.cat === cat; }).sort(function (a, b) { return a.sortKey - b.sortKey; });
      list.appendChild(el('h3', { class: 'cvm-sec-h' }, [dot(cat), CATS[cat].label + ' · ' + rows.length]));
      var ul = el('ul');
      if (!rows.length) {
        var why = cat === 'deal' ? (S.dealsErr || (S.q ? 'No deals match your search here.' : 'No student deals listed in this area yet.'))
          : cat === 'spot' ? (S.q ? 'No meeting places match your search.' : 'No meeting places for this area yet.')
          : (S.q ? 'No events match your search in this time range.' : 'No in-person events in this time range. Try a longer range.');
        ul.appendChild(el('li', { class: 'cvm-empty', text: why }));
      }
      var cap = S.more[cat] ? rows.length : Math.min(rows.length, cat === 'event' ? 60 : 30);
      rows.slice(0, cap).forEach(function (it) { ul.appendChild(itemRow(it)); });
      if (rows.length > cap) ul.appendChild(el('li', { class: 'cvm-empty' }, [el('button', { type: 'button', class: 'cvm-more', text: 'Show all ' + rows.length + ' ' + CATS[cat].label.toLowerCase(), onclick: function () { S.more[cat] = true; renderList(); } })]));
      list.appendChild(ul);
    });
  }
  // For You list: three collapsible sections in priority order
  function section(key, title, color, count, fill) {
    var open = !S.collapsed[key], ul = el('div', { class: 'cvm-secbody', id: 'cvm-sec-' + key });
    var hd = el('button', { type: 'button', class: 'cvm-sec-h cvm-sec-tog', 'aria-expanded': String(open), 'aria-controls': 'cvm-sec-' + key, onclick: function () { S.collapsed[key] = open; renderList(); } },
      [dot(color), title + ' · ' + count, el('span', { class: 'cvm-chev', 'aria-hidden': 'true', text: open ? '▾' : '▸' })]);
    var w = el('div', { class: 'cvm-sec' }, [hd]); if (open) { fill(ul); w.appendChild(ul); }
    return w;
  }
  function forYouList(shown) {
    var list = S.els.list, head = S.els.lhead, ev = shown.filter(function (it) { return it.cat === 'event'; }), deals = shown.filter(function (it) { return it.cat === 'deal'; });
    var inv = ev.filter(function (it) { return it.why.kind === 'invited'; }), mine = ev.filter(function (it) { return it.why.kind !== 'invited'; }).sort(function (a, b) { return (a.why.kind === 'saved' ? 0 : 1) - (b.why.kind === 'saved' ? 0 : 1) || a.sortKey - b.sortKey; });
    var rg = (RANGES.filter(function (r) { return r.k === S.range; })[0] || {}).label || '';
    head.appendChild(el('span', null, [el('b', { text: 'For You' }), ' · ' + rg.toLowerCase() + ' · ' + (inv.length + S.meets.length) + ' invited, ' + mine.length + ' for you, ' + deals.length + ' food deals']));
    if (S.fy.invited) list.appendChild(section('inv', 'Invited & Upcoming', 'meet', inv.length + S.meets.length, function (b) {
      if (S.meets.length) b.appendChild(meetSection());
      var ul = el('ul'); inv.sort(function (a, b2) { return a.sortKey - b2.sortKey; }).forEach(function (it) { ul.appendChild(itemRow(it)); });
      if (!inv.length && !S.meets.length) ul.appendChild(el('li', { class: 'cvm-empty', text: 'No invites or meetups ' + (rg ? rg.toLowerCase() : 'yet') + '. When a friend invites you to an event, it shows up here.' }));
      b.appendChild(ul); }));
    if (S.fy.saved || S.fy.match) list.appendChild(section('mine', 'Interested & Matched For You', 'spot', mine.length, function (b) {
      var ul = el('ul'), cap = S.more.mine ? mine.length : Math.min(mine.length, 25);
      mine.slice(0, cap).forEach(function (it) { ul.appendChild(itemRow(it)); });
      if (mine.length > cap) ul.appendChild(el('li', { class: 'cvm-empty' }, [el('button', { type: 'button', class: 'cvm-more', text: 'Show all ' + mine.length, onclick: function () { S.more.mine = true; renderList(); } })]));
      if (!mine.length) {
        var none = !allInterests().length || !interests().length;
        ul.appendChild(el('li', { class: 'cvm-empty cvm-fyempty' }, [el('p', { text: none ? 'Add your clubs & interests to personalize your campus map, or switch to Show All Campus Events.' : 'Nothing matches your interests ' + (rg ? rg.toLowerCase() : '') + '. Try a longer time range, or see everything on campus.' }),
          el('div', { class: 'cvm-sugs' }, [none ? el('button', { type: 'button', class: 'cvm-sug', text: 'Add clubs & interests', onclick: goProfile }) : null,
            el('button', { type: 'button', class: 'cvm-sug', text: '🌐 Show All Campus Events', onclick: function () { S.scope = 'all'; S.more = {}; closeCard(); refresh(false); } })])]));
      }
      b.appendChild(ul); }));
    if (S.fy.deal) list.appendChild(section('deal', 'Food Deals Nearby', 'deal', deals.length, function (b) {
      var ul = el('ul'); deals.sort(function (a, b2) { return a.sortKey - b2.sortKey; }).forEach(function (it) { ul.appendChild(itemRow(it)); });
      if (!deals.length) ul.appendChild(el('li', { class: 'cvm-empty', text: S.dealsErr || 'No student deals listed in this area yet.' }));
      b.appendChild(ul); }));
    if (!S.fy.invited && !S.fy.saved && !S.fy.match && !S.fy.deal) list.appendChild(el('p', { class: 'cvm-empty', text: 'Switch on at least one of the pills above.' }));
  }
  function render() { if (!S.host) return; if (!S.els.list || !S.host.contains(S.els.list)) build(); renderList(); renderMapMsg(); }

  // ---------- mount ----------
  function kick() {
    if (!S.db || !S.index || !S.host || !S.root) return;
    if (!S.city) S.city = cityFor(S.school);
    if (!S.els.list || !S.host.contains(S.els.list)) build();
    if (S.loadedCity !== S.city) loadCity(); else refresh(false);
    if (S.engine) setTimeout(function () { if (S.engine && S.engine.resize) S.engine.resize(); }, 0); else if (S.mapState !== 'error') startEngine(false);
  }
  function connect() {
    if (!window.claude || !window.claude.use) { console.error('Caravan Map: no page database (window.claude).'); return; }
    window.claude.use('db').then(function (db) {
      if (!db) { console.error('Caravan Map: the page database is not available.'); return; }
      S.db = db;
      loadIndex().then(function () {
        if (!S.index) { S.err = 'The map data isn’t available here.'; if (S.host && S.root) { build(); renderList(); } return; }
        kick();
      });
    });
  }
  function readProfile(root) {   // clubs, hobbies, major from the app (empty while the template is still filling in)
    var g = function (k) { var v = root.getAttribute('data-' + k) || ''; return /\{\{/.test(v) ? '' : v; };
    var next = { orgs: g('orgs').split('|').filter(Boolean), hobbies: g('hobbies').split('|').filter(Boolean), major: g('major'), field: g('field') };
    var changed = JSON.stringify(next) !== JSON.stringify(S.prof); S.prof = next; return changed;
  }
  window.addEventListener('storage', function (e) { if (e.key === 'caravan.events.saved' && S.root) refresh(false); });
  function attach() {
    var root = document.getElementById('caravan-map-root');
    if (!root) { S.root = null; return; }
    if (!S.host) { S.host = el('div', { class: 'cv-map' }); addCss(); }
    var fresh = root !== S.root || S.host.parentNode !== root;
    if (root !== S.root) {
      S.root = root;
      readProfile(root);
      new MutationObserver(function () { if (readProfile(root) && S.index) refresh(false); }).observe(root, { attributes: true, attributeFilter: ['data-orgs', 'data-hobbies', 'data-major', 'data-field'] });
      loadInvites(); syncMuted();
      var sch = root.getAttribute('data-school') || ''; if (/\{\{/.test(sch)) sch = '';
      if (sch !== S.school) { S.school = sch; if (S.index) { var c = cityFor(sch); if (c) S.city = c; } }
    }
    if (S.host.parentNode !== root) root.appendChild(S.host);
    if (fresh) kick();
  }
  // light / Dusk switch: rebuild the map and pins in the other palette, keeping the view
  new MutationObserver(function () {
    var t = dark() ? 'dark' : 'light'; if (!S.engine || t === S.tone) return;
    iconCache = {};
    if (S.mapState === 'ready' && S.engine.view) try { S.keepView = S.engine.view(); } catch (e) {}
    try { S.engine.destroy(); } catch (e) {}
    var wasOpen = S.engineName === 'open';
    S.engine = null; S.mapState = 'idle'; freshCanvas();
    if (S.root) startEngine(wasOpen && !!(S.cfg && S.cfg.key));
    renderList(); if (S.sel) { var p = S.places.filter(function (x) { return x.key === S.sel; })[0]; if (p) renderCard(p); }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tone'] });

  var started = false;
  function boot() {
    if (!started) { started = true; connect(); }
    attach();
    new MutationObserver(attach).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
