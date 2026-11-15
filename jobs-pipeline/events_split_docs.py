"""Split events.json into per-school database documents for the Caravan preview.
Writes docs/<slug>.json, docs/<slug>--2.json … docs/<slug>--8.json (empty {"events": []} for unused parts)
and docs/_meta.json. Each document stays under ~230 KB (the database limit is 256 KiB)."""
import json, re, os
HERE = os.path.dirname(os.path.abspath(__file__))
E = json.load(open(os.path.join(HERE, 'events.json')))
import sys; sys.path.insert(0, HERE)
from collect import METROS  # every school Caravan covers, grouped by city
SCHOOLS = [sc for v in METROS.values() for sc in v[2]]
slug = lambda n: re.sub(r'^-|-$', '', re.sub(r'[^a-z0-9]+', '-', n.lower()))
KEYS = ['id','title','start','end','all_day','venue','city','schools','source','source_name','url','description','online','free','tags','regions','host','event_types','cultural_group','group_regions']
out = os.path.join(HERE, 'docs'); os.makedirs(out, exist_ok=True)
upd = max((e['fetched_at'] for e in E), default=None)
for s in SCHOOLS:
    L = sorted(({k: e.get(k) for k in KEYS} for e in E if s in e['schools']), key=lambda x: x['start'])
    parts, cur = [], []
    for x in L:
        if len(json.dumps(cur + [x], ensure_ascii=False).encode()) > 230000: parts.append(cur); cur = []
        cur.append(x)
    parts.append(cur)
    if len(parts) > 8: parts = parts[:8]  # keep the soonest events if a school ever exceeds 8 parts
    for i in range(8):
        p = parts[i] if i < len(parts) else []
        did = slug(s) + ('' if i == 0 else f'--{i+1}')
        json.dump({"school": s, "events": p, "updated": upd}, open(os.path.join(out, did + '.json'), 'w'), ensure_ascii=False)
json.dump({"updated": upd, "count": len(E), "schools": len(SCHOOLS)}, open(os.path.join(out, '_meta.json'), 'w'))
print('ok', len(E))
