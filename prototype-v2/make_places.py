"""Build places.json for Food & nightlife: real restaurants, cafes, bars, clubs and music venues around every Caravan
city, from OpenStreetMap (c) OpenStreetMap contributors, ODbL 1.0 (openstreetmap.org/copyright) via the Overpass API.

    python3 make_places.py                 # all cities in data.json
    python3 make_places.py "Atlanta, GA"   # just one (merged into an existing places.json)

places.json = {"source": ..., "built": "YYYY-MM-DD", "c": {"Atlanta, GA": [[name, lat, lon, kind, cuisine, addr, chain], ...]}}
  chain: 1 when OSM tags a brand (Chipotle, Panda Express...), so independent places can be listed first
  kind: r = restaurant/cafe/fast food, n = bar/pub/nightclub, m = music venue/theatre/arts centre
  cuisine: OSM cuisine tag(s), lower-case, ';'-separated (only for kind r)
Restaurants without a cuisine tag are skipped (we can't place them in a culture). Per city we keep every place whose
cuisine maps to a culture (nearest first, up to CAP_CULT), plus the nearest generic ones and nightlife.
Deals are NOT taken from here or any online source: they come from restaurants that partner with Caravan.
"""
import json, math, os, sys, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'places.json')
RADIUS_M = int(os.environ.get('RADIUS_M', 22000))          # ~14 mi: Atlanta's centre reaches Georgia Tech, Decatur, Northlake, Buford Hwy
CAP_CULT, CAP_GEN, CAP_NIGHT, CAP_MUSIC = 1500, 80, 150, 40
ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
UA = 'caravan-prototype-places/1.0 (OpenStreetMap data build)'

# cuisine tag -> culture group used across Caravan (anything else counts as "all")
CULT = {
 'south-asia': 'indian pakistani bangladeshi nepalese nepali sri_lankan afghan himalayan tibetan punjabi south_indian north_indian gujarati bengali hyderabadi biryani dosa curry',
 'latin-america': 'mexican latin_american colombian peruvian brazilian venezuelan salvadoran argentinian argentine chilean honduran guatemalan ecuadorian bolivian nicaraguan tex-mex taco tacos burrito empanada arepa pupusa churrasco',
 'middle-east': 'lebanese middle_eastern turkish persian iranian arab arabic syrian iraqi israeli jewish palestinian yemeni egyptian kurdish armenian falafel shawarma kebab doner halal',
 'east-asia': 'chinese japanese korean sushi ramen dim_sum taiwanese hong_kong cantonese szechuan sichuan hot_pot hotpot noodle noodles dumpling dumplings udon izakaya korean_bbq bubble_tea mongolian',
 'southeast-asia': 'vietnamese thai filipino malaysian indonesian laotian lao burmese cambodian khmer singaporean pho banh_mi asian',
 'africa': 'ethiopian african nigerian ghanaian eritrean somali senegalese moroccan west_african east_african kenyan south_african cameroonian sudanese',
 'caribbean': 'caribbean jamaican haitian trinidadian puerto_rican cuban dominican guyanese',
 'europe': 'italian french greek spanish german polish russian ukrainian portuguese irish british georgian hungarian balkan bosnian czech austrian scandinavian tapas pasta',
}
TAG2CULT = {t: k for k, v in CULT.items() for t in v.split()}

def culture(cuisine):
    for t in cuisine.split(';'):
        t = t.strip().lower().replace(' ', '_')
        if t in TAG2CULT: return TAG2CULT[t]
    return 'all'

def miles(a, b):
    r = math.pi / 180; dla, dlo = (b[0] - a[0]) * r, (b[1] - a[1]) * r
    x = math.sin(dla / 2) ** 2 + math.cos(a[0] * r) * math.cos(b[0] * r) * math.sin(dlo / 2) ** 2
    return 2 * 3959 * math.asin(math.sqrt(x))

def overpass(lat, lon):
    q = f'''[out:json][timeout:150];
(
  nwr["amenity"~"^(restaurant|fast_food|cafe|food_court)$"]["name"]["cuisine"](around:{RADIUS_M},{lat},{lon});
  nwr["amenity"~"^(bar|pub|nightclub|biergarten)$"]["name"](around:{RADIUS_M},{lat},{lon});
  nwr["amenity"~"^(music_venue|theatre|arts_centre)$"]["name"](around:{RADIUS_M},{lat},{lon});
);
out center tags;'''
    data = urllib.parse.urlencode({'data': q}).encode()
    last = None
    for ep in ENDPOINTS:
        for attempt in range(2):
            try:
                req = urllib.request.Request(ep, data=data, headers={'User-Agent': UA})
                with urllib.request.urlopen(req, timeout=200) as r:
                    return json.load(r)['elements']
            except Exception as e:
                last = e; time.sleep(8 * (attempt + 1))
    raise last

def build(key, ll):
    lat, lon = ll
    els = overpass(lat, lon)
    seen, rows = set(), []
    for e in els:
        t = e.get('tags', {}); name = (t.get('name') or '').strip()
        la = e.get('lat') or (e.get('center') or {}).get('lat'); lo = e.get('lon') or (e.get('center') or {}).get('lon')
        if not name or la is None: continue
        a = t.get('amenity', '')
        kind = 'r' if a in ('restaurant', 'fast_food', 'cafe', 'food_court') else 'n' if a in ('bar', 'pub', 'nightclub', 'biergarten') else 'm'
        if t.get('disused:amenity') or t.get('opening_hours') == 'closed': continue
        k = (name.lower(), round(la, 3), round(lo, 3))
        if k in seen: continue
        seen.add(k)
        cui = (t.get('cuisine') or '').lower() if kind == 'r' else ''
        street = ' '.join(x for x in [t.get('addr:housenumber', ''), t.get('addr:street', '')] if x).strip()
        addr = ', '.join(x for x in [street, t.get('addr:city', '')] if x)[:70]
        chain = 1 if (t.get('brand') or t.get('brand:wikidata')) else 0
        rows.append([name[:60], round(la, 5), round(lo, 5), kind, cui[:40], addr, round(miles((lat, lon), (la, lo)), 2), chain])
    rows.sort(key=lambda r: r[6])
    cult = [r for r in rows if r[3] == 'r' and culture(r[4]) != 'all'][:CAP_CULT]
    gen = [r for r in rows if r[3] == 'r' and culture(r[4]) == 'all'][:CAP_GEN]
    night = [r for r in rows if r[3] == 'n'][:CAP_NIGHT]
    music = [r for r in rows if r[3] == 'm'][:CAP_MUSIC]
    keep = [r[:6] + [r[7]] for r in cult + gen + night + music]
    return keep, (len(cult), len(gen), len(night), len(music), len(rows))

def main():
    D = json.load(open(os.path.join(HERE, 'data.json'), encoding='utf-8'))
    E = json.load(open(os.path.join(HERE, 'events.json'), encoding='utf-8')) if os.path.exists(os.path.join(HERE, 'events.json')) else {'cities': {}}
    cities = {k: c['ll'] for k, c in list(D.get('cities', {}).items()) + list(E.get('cities', {}).items()) if c.get('ll')}
    only = sys.argv[1:]
    out = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else {'c': {}}
    for key in (only or sorted(cities)):
        if key not in cities: print('unknown city', key); continue
        try:
            rows, n = build(key, cities[key])
            out['c'][key] = rows
            print(f'{key}: {len(rows)} kept (culture {n[0]}, generic {n[1]}, nightlife {n[2]}, music {n[3]}; {n[4]} found)', flush=True)
        except Exception as e:
            print(f'{key}: FAILED {e}', flush=True)
        json.dump(dict(out, source='OpenStreetMap contributors (ODbL 1.0) via Overpass API', built=time.strftime('%Y-%m-%d')),
                  open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        time.sleep(4)
    print(os.path.getsize(OUT), 'bytes')

if __name__ == '__main__':
    main()
