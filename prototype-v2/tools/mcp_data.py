"""Pass 416 (Dec 13, 2026, Raj): stable data files for the curation MCP tools (search_events, search_jobs, search_feed).

    python3 tools/mcp_data.py <out_dir>        # caravan-site/build.sh runs it into site/mcp-data/

Reads only Caravan's own collected public data — nothing is invented:
  data.json   jobs (Workday / Greenhouse / Ashby / Lever / Oracle / Eightfold postings, audited live in Pass 403b)
  events.json events from the events pipeline (Eventbrite, Meetup, Campus Engage = Campus Labs, Localist, Luma, iCal)
  ../preview-site/src/routes/curatedSeed.ts  checked YouTube videos + channels and team-picked Instagram posts
Writes jobs.json, events.json, feed.json and meta.json (counts + build time)."""
import json, os, re, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..')
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
D = json.load(open(os.path.join(ROOT, 'data.json'), encoding='utf-8'))
jobs = [{k: j.get(k) for k in ('company', 'title', 'cat', 'type', 'loc', 'workplace', 'apply_url', 'states', 'ev', 'quote', 'f1', 'source', 'posted', 'live', 'filings')} for j in D.get('jobs', [])]
# Pass 417: free live company boards (tools/ats_live.py: Greenhouse + Workday public APIs), merged after Caravan's audited list
A = os.path.join(ROOT, 'ats-live.json'); seen = {j['apply_url'] for j in jobs}; n_live = 0
if os.path.exists(A):
    for rows in json.load(open(A, encoding='utf-8')).get('boards', {}).values():
        for r in rows:
            if r.get('apply_url') and r['apply_url'] not in seen: seen.add(r['apply_url']); jobs.append(r); n_live += 1
evs = []
E = os.path.join(ROOT, 'events.json')
if os.path.exists(E):
    C = json.load(open(E, encoding='utf-8')).get('cities', {})
    for city, c in C.items():
        for grp in (c.get('ev') or {}).values():
            for e in grp:
                evs.append({'id': e.get('id'), 'title': e.get('title'), 'desc': (e.get('desc') or '')[:700], 'start': e.get('start'), 'end': e.get('end'), 'venue': e.get('venue') or '', 'addr': e.get('addr') or '',
                            'host': e.get('host') or '', 'school': e.get('school') or '', 'url': e.get('url'), 'free': e.get('free'), 'online': e.get('online'), 'tags': e.get('tags') or [], 'source': e.get('source') or '', 'city': city})
seed = open(os.path.join(ROOT, '..', 'preview-site', 'src', 'routes', 'curatedSeed.ts'), encoding='utf-8').read()
def block(name):
    m = re.search(r'export const ' + name + r'\s*:[^=]*=\s*\[(.*?)\n\];', seed, re.S)
    return [json.loads(l.strip().rstrip(',')) for l in (m.group(1).split('\n') if m else []) if l.strip().startswith('{')]
feed = {'youtube': block('SEED_YT_ALL'), 'channels': block('SEED_CHANNELS'), 'instagram': block('SEED_IG')}
for name, obj in (('jobs', jobs), ('events', evs), ('feed', feed)):
    json.dump(obj, open(os.path.join(out, name + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump({'built': time.strftime('%Y-%m-%dT%H:%M:%S'), 'jobs': len(jobs), 'jobs_live_boards': n_live, 'events': len(evs), 'youtube': len(feed['youtube']), 'channels': len(feed['channels']), 'instagram': len(feed['instagram'])}, open(os.path.join(out, 'meta.json'), 'w'))
print('mcp-data:', len(jobs), f'jobs ({n_live} from live boards),', len(evs), 'events,', len(feed['youtube']), 'videos,', len(feed['channels']), 'channels,', len(feed['instagram']), 'instagram')
