# Verify every upcoming Caravan event against its source page (status, title match, not cancelled/removed).
import json, re, sys, datetime, html, concurrent.futures as cf, urllib.request, ssl
src = sys.argv[1]; out = sys.argv[2]; limit = int(sys.argv[3]) if len(sys.argv) > 3 else 0
d = json.load(open(src)); now = datetime.datetime.now(datetime.timezone.utc)
uniq = {}
for city, v in d['cities'].items():
    for r, arr in v['ev'].items():
        for e in arr: uniq.setdefault(e['id'], e)
def when(e):
    try: x = datetime.datetime.fromisoformat(e['start'].replace('Z', '+00:00')); return x if x.tzinfo else x.replace(tzinfo=datetime.timezone.utc)
    except Exception: return None
todo = [e for e in uniq.values() if when(e) and when(e) > now]
if limit: todo = todo[:limit]
STOP = set('the a an and or of for to in at on with by from your our is are be this that event events meeting club'.split())
def toks(s): return [w for w in re.findall(r"[a-z0-9]+", s.lower()) if len(w) > 2 and w not in STOP]
UA = 'CaravanEventCheck/1.0 (+https://caravan.rajsureka03.workers.dev)'   # Nov 29, 2026: identify honestly
def check(e):
    u = e.get('url') or ''
    if not u.startswith('http'): return e['id'], 'no_url', 0
    try:
        req = urllib.request.Request(u, headers={'User-Agent': UA, 'Accept': 'text/html,application/json'})
        with urllib.request.urlopen(req, timeout=12, context=ssl.create_default_context()) as r:
            code = r.status; body = r.read(600000).decode('utf-8', 'ignore')
    except urllib.error.HTTPError as x: return e['id'], 'http_%d' % x.code, 0
    except Exception as x: return e['id'], 'error', 0
    text = html.unescape(re.sub(r'\s+', ' ', body)).lower()
    m = re.search(r'"eventstatus"\s*:\s*"(?:https?://schema\.org/)?(event\w+)"', text)
    if m and m.group(1) in ('eventcancelled', 'eventpostponed'): return e['id'], 'cancelled', 0
    if re.search(r'(this event (was|has been) cancel+ed|event not found|page not found|jspagename = "error page"|404 not found|this event is no longer available)', text): return e['id'], 'gone', 0
    t = toks(e['title']); hit = sum(1 for w in t if w in text) / max(1, len(t))
    if hit >= 0.6: return e['id'], 'ok', round(hit, 2)
    return e['id'], 'page_live', round(hit, 2)   # page loads and isn't an error/cancel page, but renders its title with script
res = {}
with cf.ThreadPoolExecutor(24) as ex:
    for i, s, h in ex.map(check, todo): res[i] = {'s': s, 'h': h}
json.dump(res, open(out, 'w'))
import collections
by = collections.defaultdict(collections.Counter)
for e in todo: by[e['source']][res[e['id']]['s']] += 1
print(len(todo), 'checked'); [print(k, dict(v)) for k, v in by.items()]
