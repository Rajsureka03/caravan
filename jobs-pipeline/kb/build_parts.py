"""Turn the collected official pages into one file per school (kb/<school>.js) plus a small index file
(caravan-kb-extra.js: window.CARAVAN_KB_EXTRA = {SCHOOLS, PARTS, BASE}). The app loads a school's file the first
time a student asks about that school.
Usage: python3 build_parts.py <app_folder>"""
import json, glob, hashlib, re, sys, collections, os
SCHOOLS = {
  'mit': {'unitid': 166683, 'name': 'MIT', 'full': 'Massachusetts Institute of Technology', 'office': 'International Students Office (ISO)', 'alias': ['mit', 'massachusetts institute of technology']},
  'upenn': {'unitid': 215062, 'name': 'Penn', 'full': 'University of Pennsylvania', 'office': 'International Student and Scholar Services (ISSS), Penn Global', 'alias': ['penn', 'upenn', 'university of pennsylvania']},
  'cmu': {'unitid': 211440, 'name': 'CMU', 'full': 'Carnegie Mellon University', 'office': 'Office of International Education (OIE)', 'alias': ['cmu', 'carnegie mellon']},
}
OFFICE_URL = {'mit': 'https://iso.mit.edu', 'upenn': 'https://global.upenn.edu/isss/new', 'cmu': 'https://www.cmu.edu/oie'}
if os.path.exists('schools_meta2.json'):   # the 28 schools added from Caravan's directory
    for k, v in json.load(open('schools_meta2.json')).items():
        if k == 'us': continue
        SCHOOLS[k] = {kk: v[kk] for kk in ('unitid', 'name', 'full', 'office', 'alias') if v.get(kk) is not None}
        if v.get('officeUrl'): OFFICE_URL[k] = v['officeUrl']
CAP = 1300          # chunks per school, keeping international/visa/cost pages first
PER_URL = 10        # chunks per page, so one long page cannot crowd out others
GOOD = re.compile(r'international|isss|iso\.mit|/oie|visa|i-?20|sevis|opt|cpt|employ|tax|ssn|english|toefl|apply|deadline|cost|tuition|aid|scholar|insurance|health|immuni|orientation|arriv|check-?in|housing|dining|meal|transport|shuttle|counsel|career', re.I)
NOISE = re.compile(r'careerservices\.upenn\.edu/channels/(?!international)|/majors-programs/|/veterans|military|/news-and-events/20(1|2[0-4])|meet-the-team|/our-team|/jobs/|/job/|/postings?/|/profiles?/|/bios?/|studyinthestates\.dhs\.gov/20\d\d/|/news/|/press-releases?/|e-catalogue\.jhu\.edu/(?!university-wide)|/departments/', re.I)

rows = collections.defaultdict(list); seen = set()
import os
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
OFFICE_MAIL = re.compile(r'^(international|intl|isss?|iso|oie|ois|oiss|isso|global|admission|admissions|apply|grad|gradschool|graduate|info|help|housing|reslife|dining|health|insurance|immuniz|counsel|caps|career|careers|finaid|aid|sfs|bursar|registrar|student|students|orientation|visa|travel|ask|contact|office|support|uhs|shc|wellness|pts|parking|transport)', re.I)
MAIL = re.compile(r'\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b')
def scrub(t):   # keep office addresses; drop anything that may be a person's email
    return MAIL.sub(lambda m: m.group(0) if OFFICE_MAIL.match(m.group(0).split('@')[0]) else '[email removed]', t)
KB = []
for s, lst in rows.items():
    lst.sort(key=lambda r: (0 if {'isss', 'web', 'guide'} & set(r.get('tags', [])) else 1, 0 if GOOD.search(r['url'] + ' ' + r['title']) else 1))
    per = collections.Counter(); pool = []
    for r in lst:
        if per[r['url']] < PER_URL: per[r['url']] += 1; pool.append(r)
    keep = pool[:CAP]
    if s in OFFICE_URL:   # one office chunk so the app can point to the right office
        first = next((r for r in keep if r['url'].rstrip('/').startswith(OFFICE_URL[s].rstrip('/'))), None)
        if first: KB.append(dict(first, topic='intl_office'))
    for r in keep:
        KB.append(dict({k: r[k] for k in ('school', 'url', 'degree', 'tags')}, text=scrub(r['text']), title=re.sub(r'\s+', ' ', r['title']).strip(), topic=fix_topic(r)))
    print(s, 'kept', len(keep), 'of', len(lst))
app = sys.argv[1]; os.makedirs(os.path.join(app, 'kb'), exist_ok=True)
today = __import__('datetime').date.today().isoformat(); total = 0
by = collections.defaultdict(list)
for c in KB: by[c['school']].append(c)
for k, lst in by.items():
    part = {'key': k, 'SCHOOLS': {k: SCHOOLS[k]} if k in SCHOOLS else {}, 'KB': lst}
    js = '/* ' + k + ': official pages for Ask Caravan, collected ' + today + ' (robots.txt respected). */\n' + \
         'window.CaravanEngine&&window.CaravanEngine.addSchoolPart(' + json.dumps(part, ensure_ascii=False, separators=(',', ':')) + ');\n'
    open(os.path.join(app, 'kb', k + '.js'), 'w').write(js); total += len(js)
idx = '/* Index of the per-school official page files in kb/. Penn ISSS facts were read with the web-reading tool. */\n' + \
      'window.CARAVAN_KB_EXTRA = ' + json.dumps({'SCHOOLS': SCHOOLS, 'PARTS': sorted(by), 'BASE': 'kb/'}, separators=(',', ':')) + ';\n'
open(os.path.join(app, 'caravan-kb-extra.js'), 'w').write(idx)
print('schools', len(by), 'chunks', len(KB), 'total_mb', round(total / 1e6, 1), 'largest_kb', max(os.path.getsize(os.path.join(app, 'kb', k + '.js')) for k in by) // 1024)
