"""Merge the collected official pages into caravan-kb-extra.js (window.CARAVAN_KB_EXTRA = {SCHOOLS, KB}).
Usage: python3 build_extra.py <out_js>"""
import json, glob, hashlib, re, sys, collections
SCHOOLS = {
  'mit': {'unitid': 166683, 'name': 'MIT', 'full': 'Massachusetts Institute of Technology', 'office': 'International Students Office (ISO)', 'alias': ['mit', 'massachusetts institute of technology']},
  'upenn': {'unitid': 215062, 'name': 'Penn', 'full': 'University of Pennsylvania', 'office': 'International Student and Scholar Services (ISSS), Penn Global', 'alias': ['penn', 'upenn', 'university of pennsylvania']},
  'cmu': {'unitid': 211440, 'name': 'CMU', 'full': 'Carnegie Mellon University', 'office': 'Office of International Education (OIE)', 'alias': ['cmu', 'carnegie mellon']},
}
OFFICE_URL = {'mit': 'https://iso.mit.edu', 'upenn': 'https://global.upenn.edu/isss/new', 'cmu': 'https://www.cmu.edu/oie'}
CAP = 1300          # chunks per school, keeping international/visa/cost pages first
PER_URL = 10        # chunks per page, so one long page cannot crowd out others
GOOD = re.compile(r'international|isss|iso\.mit|/oie|visa|i-?20|sevis|opt|cpt|employ|tax|ssn|english|toefl|apply|deadline|cost|tuition|aid|scholar|insurance|health|immuni|orientation|arriv|check-?in|housing|dining|meal|transport|shuttle|counsel|career', re.I)
NOISE = re.compile(r'careerservices\.upenn\.edu/channels/(?!international)|/majors-programs/|/veterans|/news-and-events/20(1|2[0-4])', re.I)

rows = collections.defaultdict(list); seen = set()
for f in sorted(glob.glob('out/*.jsonl')) + sorted(glob.glob('out_v1/*.jsonl')):
    for line in open(f):
        r = json.loads(line)
        h = hashlib.md5((r['school'] + r['text']).encode()).hexdigest()
        if h in seen or NOISE.search(r['url']): continue
        seen.add(h); rows[r['school']].append(r)
URL_TOPIC = [  # page address decides the topic when it is clear (the crawler's text guess can be wrong)
  (r'employment|/opt|-opt|practical-training|/cpt|academic-training|on-campus-job|social-security|/ssn', 'work'),
  (r'i-20|ds-2019|/visa|sevis|immigration|maintaining-status|travel-signature', 'visa'),
  (r'sfs\.mit|srfs|finaid|financial-aid|/tuition|bursar|student-accounts|cost-of-attendance|/aid/', 'cost'),
  (r'insurance|health|immuniz|counsel|caps', 'health'),
  (r'housing|residential|residence', 'housing'),
  (r'orientation|arriv|check-?in|new-students|getting-started', 'orientation_events'),
  (r'admissions|/apply', 'admissions_ug'),
]
def fix_topic(r):
    for pat, t in URL_TOPIC:
        if re.search(pat, r['url'], re.I):
            if t == 'admissions_ug' and r.get('topic') == 'admissions_grad': return r['topic']
            return t
    return r['topic']
KB = []
for s, lst in rows.items():
    lst.sort(key=lambda r: (0 if 'isss' in r.get('tags', []) else 1, 0 if GOOD.search(r['url'] + ' ' + r['title']) else 1))
    per = collections.Counter(); pool = []
    for r in lst:
        if per[r['url']] < PER_URL: per[r['url']] += 1; pool.append(r)
    keep = pool[:CAP]
    if s in OFFICE_URL:   # one office chunk so the app can point to the right office
        first = next((r for r in keep if r['url'].rstrip('/').startswith(OFFICE_URL[s].rstrip('/'))), None)
        if first: KB.append(dict(first, topic='intl_office'))
    for r in keep:
        KB.append(dict({k: r[k] for k in ('school', 'text', 'url', 'degree', 'tags')}, title=re.sub(r'\s+', ' ', r['title']).strip(), topic=fix_topic(r)))
    print(s, 'kept', len(keep), 'of', len(lst))
js = '/* Extra official pages for Ask Caravan, collected ' + __import__('datetime').date.today().isoformat() + \
     ' from official school websites (robots.txt respected). Penn ISSS facts were read with the web-reading tool. */\n' + \
     'window.CARAVAN_KB_EXTRA = ' + json.dumps({'SCHOOLS': SCHOOLS, 'KB': KB}, ensure_ascii=False, separators=(',', ':')) + ';\n'
open(sys.argv[1], 'w').write(js)
print('chunks', len(KB), 'size_kb', len(js) // 1024)
