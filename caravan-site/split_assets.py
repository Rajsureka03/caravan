"""Pass 294 (Dec 11, 2026): make the website's first load light.

Runs after build.sh has written site/index.html. Moves the heavy parts out of the page into separate files that
the browser downloads once and keeps (content-hashed names, cached for a year):
  * embedded photos (data:image... over 3 KB)  -> site/i/<hash>.<ext>
  * the 3D landmarks bundle (<script id="wl-js">)  -> site/js/wl-<hash>.js, loaded only when Culture opens
  * the OpenStreetMap places table (PLACES_RAW)   -> site/d/places-<hash>.json, loaded after the page is idle
The claude.ai artifact (prototype-v2/artifact.html) is not touched and stays one self-contained file.
"""
import base64, hashlib, os, re, sys

site = sys.argv[1] if len(sys.argv) > 1 else 'site'
p = os.path.join(site, 'index.html')
s = open(p, encoding='utf-8').read()
before = len(s.encode())
for d in ('i', 'js', 'd'):
    os.makedirs(os.path.join(site, d), exist_ok=True)
h12 = lambda b: hashlib.sha256(b).hexdigest()[:12]

# 1) embedded images
EXT = {'png': 'png', 'jpeg': 'jpg', 'jpg': 'jpg', 'webp': 'webp', 'gif': 'gif', 'svg+xml': 'svg', 'avif': 'avif'}
n_img = 0
def img(m):
    global n_img
    kind, data = m.group(1), m.group(2)
    if len(data) < 3000 or kind not in EXT: return m.group(0)
    try: raw = base64.b64decode(data, validate=True)
    except Exception: return m.group(0)
    name = h12(raw) + '.' + EXT[kind]
    f = os.path.join(site, 'i', name)
    if not os.path.exists(f): open(f, 'wb').write(raw)
    n_img += 1
    return '/i/' + name
s = re.sub(r'data:image/(png|jpeg|jpg|webp|gif|svg\+xml|avif);base64,([A-Za-z0-9+/]+={0,2})', img, s)

# 2) 3D landmarks bundle
m = re.search(r'<script id="wl-js">([\s\S]*?)</script>', s)
if m and len(m.group(1)) > 10000:
    js = m.group(1).encode()
    name = 'wl-' + h12(js) + '.js'
    open(os.path.join(site, 'js', name), 'wb').write(js)
    s = s[:m.start()] + '<script id="wl-js">window.CARAVAN_WL_URL = "/js/' + name + '";</script>' + s[m.end():]
else:
    sys.exit('split_assets: 3D bundle not found')

# 3) places table
k = s.find('let PLACES_RAW = ')
if k < 0: sys.exit('split_assets: PLACES_RAW not found')
a = k + len('let PLACES_RAW = ')
e = s.find(';   // make_places.py', a)
if e < 0: sys.exit('split_assets: end of PLACES_RAW not found')
body = s[a:e]
if body.strip() != 'null':
    raw = body.encode()
    name = 'places-' + h12(raw) + '.json'
    open(os.path.join(site, 'd', name), 'wb').write(raw)
    s = s[:a] + 'null' + s[e:]
    tag = '<meta charset="utf-8">'
    s = s.replace(tag, tag + '\n<script>window.CARAVAN_PLACES_URL = "/d/' + name + '";</script>', 1)

# 4) Pass 303: US colleges table (SCHOOLS_RAW), fetched as soon as the page starts (schoolsLoad in src.html)
k = s.find('let SCHOOLS_RAW = ')
if k < 0: sys.exit('split_assets: SCHOOLS_RAW not found')
a = k + len('let SCHOOLS_RAW = ')
e = s.find(';\n', a)
body = s[a:e]
if body.strip() != 'null':
    raw = body.encode()
    name = 'schools-' + h12(raw) + '.json'
    open(os.path.join(site, 'd', name), 'wb').write(raw)
    s = s[:a] + 'null' + s[e:]
    tag = '<meta charset="utf-8">'
    s = s.replace(tag, tag + '\n<script>window.CARAVAN_SCHOOLS_URL = "/d/' + name + '";</script>', 1)

# 5) Pass 304: country flags (FLAGS) and the per-country hometown lists (GEO.cities)
import json
k = s.find('let FLAGS = ')
if k < 0: sys.exit('split_assets: FLAGS not found')
a = k + len('let FLAGS = '); e = s.find(';   // country flags', a)
if e < 0: sys.exit('split_assets: end of FLAGS not found')
body = s[a:e]
if body.strip() != 'null':
    raw = body.encode(); name = 'flags-' + h12(raw) + '.json'
    open(os.path.join(site, 'd', name), 'wb').write(raw)
    s = s[:a] + 'null' + s[e:]
    s = s.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<script>window.CARAVAN_FLAGS_URL = "/d/' + name + '";</script>', 1)
k = s.find('const GEO = ')
if k < 0: sys.exit('split_assets: GEO not found')
a = k + len('const GEO = '); e = s.find(';\n', a)
G = json.loads(s[a:e])
if G and G.get('cities'):
    raw = json.dumps(G.pop('cities'), separators=(',', ':'), ensure_ascii=False).replace('</', '<\\/').encode()
    name = 'geo-cities-' + h12(raw) + '.json'
    open(os.path.join(site, 'd', name), 'wb').write(raw)
    s = s[:a] + json.dumps(G, separators=(',', ':'), ensure_ascii=False).replace('</', '<\\/') + s[e:]
    s = s.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<script>window.CARAVAN_GEOCITIES_URL = "/d/' + name + '";</script>', 1)

# 6) Pass 305: the job postings (DATA.jobs); DATA keeps an empty array that jobsLoad() fills in place
k = s.find('const DATA = ')
if k < 0: sys.exit('split_assets: DATA not found')
a = k + len('const DATA = '); e = s.find(';\n', a)
D = json.loads(s[a:e])
urls = []
if D and D.get('jobs'):
    raw = json.dumps(D['jobs'], separators=(',', ':'), ensure_ascii=False).replace('</', '<\\/').encode()
    name = 'jobs-' + h12(raw) + '.json'
    open(os.path.join(site, 'd', name), 'wb').write(raw)
    D['jobs'] = []
    urls.append('window.CARAVAN_JOBS_URL = "/d/' + name + '";')
# 7) Pass 306: every city's events; the page keeps each city's ll/n and empty region arrays that eventsLoad() fills in place
if D and D.get('cities'):
    evs = {k: c.get('ev') or {} for k, c in D['cities'].items()}
    if any(any(L for L in ev.values()) for ev in evs.values()):
        raw = json.dumps(evs, separators=(',', ':'), ensure_ascii=False).replace('</', '<\\/').encode()
        name = 'events-' + h12(raw) + '.json'
        open(os.path.join(site, 'd', name), 'wb').write(raw)
        for k, c in D['cities'].items(): c['ev'] = {r: [] for r in (c.get('ev') or {})}
        urls.append('window.CARAVAN_EVENTS_URL = "/d/' + name + '";')
if urls:
    s = s[:a] + json.dumps(D, separators=(',', ':'), ensure_ascii=False).replace('</', '<\\/') + s[e:]
    s = s.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<script>' + ' '.join(urls) + '</script>', 1)

# drop files from older builds that this page no longer uses
used = set(re.findall(r'/(?:i|js|d)/([A-Za-z0-9._-]+)', s))
for d in ('i', 'js', 'd'):
    for f in os.listdir(os.path.join(site, d)):
        if f not in used:
            try: os.remove(os.path.join(site, d, f))
            except OSError: pass

open(p, 'w', encoding='utf-8').write(s)
print('split_assets: page %.1f MB -> %.1f MB (%d images, 3D bundle, places, schools, flags, hometowns, jobs, events moved out)' % (before / 1e6, len(s.encode()) / 1e6, n_img))
