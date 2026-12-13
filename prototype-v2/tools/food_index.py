"""Nationwide /food index (Pass 405, Dec 13, 2026, Raj).

Builds prototype-v2/food-idx/ — a static, geo-sharded restaurant index served from Caravan's CDN (Cloudflare static
assets), queried in the browser. No database scan, no Worker CPU per search.

  python3 tools/food_index.py <raw_dir> <gazetteer_dir>

Inputs
  raw_dir/*.json        OpenStreetMap elements (amenity=restaurant|fast_food|cafe|food_court|ice_cream with a name), one
                        file per state or state tile, as fetched from the Overpass API (tools/food_fetch.py).
                        Data (c) OpenStreetMap contributors, ODbL 1.0.
  gazetteer_dir         US Census 2023 Gazetteer: 2023_Gaz_place_national.txt, 2023_Gaz_zcta_national.txt (public domain),
                        used to name the city and ZIP of places whose OSM address leaves them out.

Hygiene
  - one record per OSM object (tiles overlap at their edges);
  - duplicates (same normalized name within ~80 m, e.g. a node and the building way) merged, keeping the richer record;
  - closed/disused places dropped (disused:/abandoned:/was: prefixes, opening_hours=closed|off, name says "closed");
  - missing fields stay empty: no cuisine, hours, website or menu is ever guessed.

Output (food-idx/)
  index.json            {v, built, total, states:{GA:n}, cells:{gh4: n | 0 (0 = split into gh5 files)}}
  c/<geohash>.json      [[name, lat, lng, cuisine, flags, street, city, state, zip, hours, website, menu, kind, brand, osm], ...]
                        gh4 cells (~39 x 20 km); cells over SPLIT places are split into gh5 files (~5 x 5 km)
  cities.json           {"atlanta, ga": [lat, lng, n]}   Census places that have at least one restaurant
  zips.json             {"30332": [lat, lng]}            ZCTA centroids
flags: 1 vegetarian, 2 vegan, 4 halal, 8 kosher, 16 gluten-free, 32 takeaway, 64 delivery, 128 outdoor seating,
       256 drive-through, 512 vegetarian-only, 1024 wheelchair, 2048 ZIP/city inferred from the Census gazetteer
kind: r restaurant, f fast food, c cafe, i ice cream, fc food court
"""
import json, math, os, re, sys, glob, time
RAW, GAZ = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'food-idx')
SPLIT = 1500
B32 = '0123456789bcdefghjkmnpqrstuvwxyz'
def gh(lat, lng, p):
    la, lo, s, ev, bit, ch = [-90.0, 90.0], [-180.0, 180.0], '', True, 0, 0
    while len(s) < p:
        r = lo if ev else la; v = lng if ev else lat; m = (r[0] + r[1]) / 2
        if v >= m: ch = ch * 2 + 1; r[0] = m
        else: ch = ch * 2; r[1] = m
        ev = not ev; bit += 1
        if bit == 5: s += B32[ch]; bit = 0; ch = 0
    return s
def km(a, b, c, d):
    p = math.pi / 180; x = (d - b) * p * math.cos((a + c) / 2 * p); y = (c - a) * p; return 6371 * math.hypot(x, y)
# ---- gazetteer ----
def grid_load(path, name_fn):
    G = {}; rows = []
    with open(path, encoding='latin-1') as f:
        hdr = [h.strip() for h in f.readline().split('\t')]
        for line in f:
            c = [x.strip() for x in line.split('\t')]; r = dict(zip(hdr, c))
            try: la, lo = float(r['INTPTLAT']), float(r['INTPTLONG'])
            except Exception: continue
            n = name_fn(r)
            if n is None: continue
            rows.append((n, la, lo)); G.setdefault((round(la * 5), round(lo * 5)), []).append(len(rows) - 1)
    return rows, G
SUFFIX = re.compile(r'\s+(city|town|village|CDP|borough|municipality|city and borough|metropolitan government.*|unified government.*|consolidated government.*|urban county|comunidad|zona urbana)(\s*\(balance\))?$', re.I)
places, PG = grid_load(os.path.join(GAZ, '2023_Gaz_place_national.txt'), lambda r: (SUFFIX.sub('', r['NAME']).strip(), r['USPS']))
zctas, ZG = grid_load(os.path.join(GAZ, '2023_Gaz_zcta_national.txt'), lambda r: r['GEOID'])
def nearest(rows, G, la, lo, maxkm):
    best, bd = None, maxkm; a, b = round(la * 5), round(lo * 5)
    for i in range(a - 1, a + 2):
        for j in range(b - 1, b + 2):
            for k in G.get((i, j), []):
                n, x, y = rows[k]; d = km(la, lo, x, y)
                if d < bd: best, bd = n, d
    return best
# ---- OSM ----
DEAD = re.compile(r'^(disused|abandoned|was|demolished|razed|removed|closed):', re.I)
KIND = {'restaurant': 'r', 'fast_food': 'f', 'cafe': 'c', 'ice_cream': 'i', 'food_court': 'fc'}
yes = lambda v: str(v or '').lower() in ('yes', 'only', 'limited')
def norm_name(s): return re.sub(r'[^a-z0-9]+', '', s.lower().replace('&', 'and'))
seen = {}; recs = []; per_state = {}; G7 = []
files = sorted(glob.glob(os.path.join(RAW, '*.json')))
for fpath in files:
    st = os.path.basename(fpath).split('_')[0].split('.')[0]
    for e in json.load(open(fpath)):
        oid = e['type'][0] + str(e['id'])
        if oid in seen: continue
        t = e.get('tags', {}); n = (t.get('name') or '').strip()
        if not n or any(DEAD.match(k) for k in t) or str(t.get('opening_hours', '')).lower() in ('closed', 'off') or re.search(r'\b(permanently )?closed\b', n, re.I): continue
        la = e.get('lat', (e.get('center') or {}).get('lat')); lo = e.get('lon', (e.get('center') or {}).get('lon'))
        if la is None or lo is None: continue
        cu = ';'.join(x.strip().lower() for x in re.split(r'[;,]', t.get('cuisine', '')) if x.strip())[:60]
        fl = 0
        if yes(t.get('diet:vegetarian')) or 'vegetarian' in cu: fl |= 1
        if yes(t.get('diet:vegan')) or 'vegan' in cu: fl |= 2
        if yes(t.get('diet:halal')) or 'halal' in cu: fl |= 4
        if yes(t.get('diet:kosher')) or 'kosher' in cu: fl |= 8
        if yes(t.get('diet:gluten_free')): fl |= 16
        if t.get('takeaway') in ('yes', 'only'): fl |= 32
        if t.get('delivery') == 'yes': fl |= 64
        if t.get('outdoor_seating') == 'yes': fl |= 128
        if t.get('drive_through') == 'yes': fl |= 256
        if str(t.get('diet:vegetarian', '')).lower() == 'only' or str(t.get('diet:vegan', '')).lower() == 'only': fl |= 512
        if t.get('wheelchair') == 'yes': fl |= 1024
        street = ' '.join(x for x in [t.get('addr:housenumber', ''), t.get('addr:street', '')] if x).strip()
        city = (t.get('addr:city') or '').strip(); zp = (t.get('addr:postcode') or '').strip()[:5]
        if not re.fullmatch(r'\d{5}', zp): zp = ''
        stt = (t.get('addr:state') or st).strip().upper()[:2]
        if not re.fullmatch(r'[A-Z]{2}', stt): stt = st
        if not city:
            p = nearest(places, PG, la, lo, 12)
            if p: city, stt = p[0], p[1]; fl |= 2048
        if not zp:
            z = nearest(zctas, ZG, la, lo, 8)
            if z: zp = z; fl |= 2048
        web = (t.get('website') or t.get('contact:website') or '').strip()
        if web and not re.match(r'^https?://', web): web = 'https://' + web
        menu = (t.get('website:menu') or t.get('menu:url') or t.get('menu') or '').strip()
        if menu and not re.match(r'^https?://', menu): menu = ''
        r = [n[:80], round(la, 5), round(lo, 5), cu, fl, street[:60], city[:40], stt, zp, (t.get('opening_hours') or '')[:120], web[:160], menu[:160], KIND.get(t.get('amenity'), 'r'), 1 if (t.get('brand') or t.get('brand:wikidata')) else 0, oid]
        seen[oid] = len(recs); recs.append(r); G7.append(gh(la, lo, 7))
# duplicates: same normalized name within ~80 m -> keep the record with more filled fields
cells = {}
for i, r in enumerate(recs): cells.setdefault((norm_name(r[0]), G7[i][:6]), []).append(i)
drop = set()
for (nm, c6), L in cells.items():
    if len(L) < 2: continue
    L = sorted(L, key=lambda i: -sum(1 for v in recs[i] if v not in ('', 0)))
    for a in range(len(L)):
        if L[a] in drop: continue
        for b in range(a + 1, len(L)):
            if L[b] not in drop and km(recs[L[a]][1], recs[L[a]][2], recs[L[b]][1], recs[L[b]][2]) < 0.08: drop.add(L[b])
keep = [i for i in range(len(recs)) if i not in drop]; G7 = [G7[i] for i in keep]; recs = [recs[i] for i in keep]
# shards
os.makedirs(os.path.join(OUT, 'c'), exist_ok=True)
for f in glob.glob(os.path.join(OUT, 'c', '*.json')): os.remove(f)
by4 = {}
for r, g in zip(recs, G7): by4.setdefault(g[:4], []).append(r + [g])
index = {}
def dump(name, L):
    L.sort(key=lambda r: r[-1])
    L = [r[:-1] for r in L]
    with open(os.path.join(OUT, 'c', name + '.json'), 'w') as f: json.dump(L, f, ensure_ascii=False, separators=(',', ':'))
for c4, L in by4.items():
    if len(L) <= SPLIT: dump(c4, L); index[c4] = len(L); continue
    index[c4] = 0; by5 = {}
    for r in L: by5.setdefault(r[-1][:5], []).append(r)
    for c5, M in by5.items(): dump(c5, M)
for r in recs: per_state[r[7]] = per_state.get(r[7], 0) + 1
city_n = {}
for r in recs:
    if r[6]: k = (r[6].lower() + ', ' + r[7].lower()); city_n[k] = city_n.get(k, 0) + 1
cities = {}
for n, la, lo in places:
    k = (n[0].lower() + ', ' + n[1].lower())
    if k in city_n and k not in cities: cities[k] = [round(la, 4), round(lo, 4), city_n[k]]
json.dump(cities, open(os.path.join(OUT, 'cities.json'), 'w'), separators=(',', ':'))
json.dump({z: [round(la, 4), round(lo, 4)] for z, la, lo in zctas}, open(os.path.join(OUT, 'zips.json'), 'w'), separators=(',', ':'))
json.dump({'v': 1, 'built': time.strftime('%Y-%m-%d'), 'total': len(recs), 'dupes_merged': len(drop), 'states': per_state, 'cells': index,
           'source': 'OpenStreetMap contributors (ODbL 1.0) via Overpass; city/ZIP fill-in: US Census 2023 Gazetteer'},
          open(os.path.join(OUT, 'index.json'), 'w'), separators=(',', ':'))
print('records', len(recs), 'dupes', len(drop), 'files', len(glob.glob(os.path.join(OUT, 'c', '*.json'))), 'cities', len(cities))
