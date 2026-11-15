"""Faith-based and food/culinary student-organization events -> structured JSON (Raj's schema, 2026-10-25).
Input: Caravan's collected events (events/events.json: university calendars, Campus Labs Engage and CampusGroups
student-org feeds). Eventbrite/Meetup are excluded (not university organizations)."""
import json, re, datetime as dt, collections, sys
from zoneinfo import ZoneInfo
TODAY = dt.date(2026, 10, 25)
E = json.load(open('/home/claude/events/events.json'))

FAITH = re.compile(r"\bhillel\b|\bchabad\b|\bjewish\b|\bjudaism\b|\bmuslim\b|\bmsa\b|\bislamic\b|\bislam\b|\bcatholic\b|\bnewman\b|\bchristian|\bchrist\b|"
                   r"\bchurch\b|\bministr(y|ies)\b|\bchaplain|religious life|spiritual life|\binterfaith\b|intervarsity|\bcru\b|\bnavigators\b|"
                   r"\bbaptist\b|\bmethodist\b|\blutheran\b|\bepiscopal\b|\bpresbyterian\b|\borthodox christian|\bcoptic\b|\bhindu\b|\byuva\b|"
                   r"\bsikh\b|\bbuddhis|\bbah[aá]'?i\b|\bjain\b|latter-day|\blds\b|\bbible\b|\bgospel\b|\bfaith\b|\btorah\b|\bshabbat\b|"
                   r"\bjummah\b|\bjumu'?ah\b|\bquran\b|\bmosque\b|\bmass\b(?! (comm|spec|transit|media|production))|\bworship\b|\bfellowship\b|\bchi alpha\b|\bagape\b", re.I)
FOOD = re.compile(r"culinary|cooking club|\bcook(ing)? (club|society)|baking (club|society)|\bbakers\b|food (club|society|science club|recovery)|"
                  r"foodie|gastronom|\btea (club|society)|coffee (club|society)|\bboba\b|chocolate (club|society)|cheese (club|society)|"
                  r"pastry|\bchefs?\b|epicure|slow food|nutrition (club|society)|food lovers|\bdining club\b", re.I)
FOOD_WORDS = re.compile(r"free food|food (will be )?(provided|served)|provide food|\bdinner\b|\blunch\b|\bbreakfast\b|\bbrunch\b|refreshments|snacks|"
                        r"\bpizza\b|\bmeal\b|potluck|iftar|\bbagels?\b|desserts?|cookies|\bdonuts?\b|light bites|\bfood\b|\btacos?\b|\bboba\b|"
                        r"\bcake\b|\bsamosas?\b|\bchai\b|\bhot chocolate\b|\bcoffee\b|\btea\b|\bfeast\b|\bbbq\b|barbecue|cook-?off|tasting", re.I)
MEAL = re.compile(r"\bdinner\b|\blunch\b|\bbreakfast\b|\bbrunch\b|\bmeal\b|iftar|\bfeast\b|\bbbq\b|barbecue|\bpizza\b|\btacos?\b", re.I)
SNACK = re.compile(r"snacks?|pastr(y|ies)|refreshments|cookies|light bites|desserts?|\bbagels?\b|\bdonuts?\b|treats|\bchai\b|hot chocolate|\bcoffee\b|\btea\b", re.I)
FREE = re.compile(r"\bfree\b(?! (to|of charge to) (attend|join|enter))|complimentary|no cost|at no charge|on us", re.I)
DIET = [('Halal', r'\bhalal\b'), ('Kosher', r'\bkosher\b'), ('Vegan', r'\bvegan\b'), ('Vegetarian', r'\bvegetarian\b|\bveggie\b'),
        ('Gluten-Free', r'gluten[- ]free')]
TZ = lambda c: 'America/Los_Angeles' if re.search(r', (CA|WA)$', c or '') else 'America/Chicago' if re.search(r', (TX|IL|TN|WI|MO)$|Champaign', c or '') else 'America/New_York'
SHORT = {}  # school -> short label for the by-university file


def slug(s):
    return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', (s or '').lower())).strip('-')[:80]


def summary(desc, title):
    if not desc: return None
    d = re.sub(r'\s+', ' ', desc).strip()
    d = re.sub(r'\s*-{2,}\s*Event Details:\s*\S+.*$', '', d).strip()
    if not d: return None
    sents = re.split(r'(?<=[.!?])\s+', d)
    out = ' '.join(sents[:2]).strip()
    if len(out) > 260: out = out[:257].rsplit(' ', 1)[0] + '…'
    return out or None


def org_of(e):
    host = (e.get('host') or '').strip()
    if host: return host
    # calendar events: take an explicit organization name from the title/description
    t = f"{e.get('title','')} {e.get('description') or ''}"
    m = re.search(r"\b(Hillel(?: [A-Z][\w&'.-]*)*|Chabad(?: [A-Z][\w&'.-]*)*|Muslim Students?'? Association|MSA|Newman (?:Center|Club|Catholic (?:Center|Club|Community|Student Association))|Catholic Campus Ministry|"
                  r"Campus Ministry|InterVarsity[\w ]*|Cru|Chi Alpha|[A-Z][\w&'. -]{2,40} (?:Culinary|Cooking|Baking|Food|Tea|Coffee) (?:Club|Society))\b", t)
    return m.group(1).strip() if m else None


rows = []
skipped = collections.Counter()
for e in E:
    if e['source'] in ('Eventbrite', 'Meetup', 'Partiful'):
        skipped['not a university organization'] += 1; continue
    org = org_of(e)
    text = f"{e.get('title','')} {e.get('description') or ''}"
    probe = f"{org or ''} || {e.get('title','')}"
    if org and FAITH.search(org): gtype = 'Faith-Based'
    elif org and FOOD.search(org): gtype = 'Food/Culinary'
    elif not e.get('host') and FAITH.search(probe) and re.search(r'hillel|chabad|msa\b|muslim|newman|ministr|chaplain|religious life|interfaith|intervarsity|christian fellowship|bible study|shabbat|jummah|jumu', text, re.I):
        gtype = 'Faith-Based'
    else:
        skipped['not a faith or food organization'] += 1; continue
    tz = ZoneInfo(TZ(e.get('city')))
    st = dt.datetime.fromisoformat(e['start']).astimezone(tz)
    en = dt.datetime.fromisoformat(e['end']).astimezone(tz) if e.get('end') else None
    if (en or st).date() < TODAY:
        skipped['past'] += 1; continue
    food = bool(FOOD_WORDS.search(text))
    tags = []
    if food and MEAL.search(text) and (e.get('free') is True or FREE.search(text)): tags.append('Free Meal')
    for name, rx in DIET:
        if re.search(rx, text, re.I): tags.append(name)
    if food and SNACK.search(text) and 'Free Meal' not in tags: tags.append('Snacks')
    for sch in e.get('schools') or [None]:
        org_name = org   # null when the posting doesn't name the hosting group (never the calendar's name)
        title = re.sub(r'\s+', ' ', e['title']).strip()
        date = st.date().isoformat() if st.date() >= TODAY else TODAY.isoformat()   # ongoing multi-day events: shown from today
        rows.append({
            'event_id': f"{slug(org_name or 'unnamed-org')[:40].strip('-')}-{st.date().isoformat()}-{slug(title)[:48].strip('-')}",
            'organization_name': org_name,
            'group_type': gtype,
            'event_title': title,
            'description': summary(e.get('description'), title),
            'date': st.date().isoformat(),
            'start_time': None if e.get('all_day') or (st.strftime('%H:%M') == '00:00' and not en) else st.strftime('%H:%M'),
            'end_time': en.strftime('%H:%M') if en and not e.get('all_day') else None,
            'location': None if re.search(r'sign in to|private location', e.get('venue') or '', re.I) else ('Online' if e.get('online') and not e.get('venue') else (e.get('venue') or None)),
            'food_provided': food,
            'dietary_tags': tags,
            'source_url': e.get('url') or None,
            '_university': sch,
        })

# deduplicate: same organization + date + title (and the same event listed on two feeds), merging missing fields
by = collections.OrderedDict()
for r in rows:
    k = (r['_university'], slug(r['organization_name'] or ''), r['date'], slug(r['event_title']))
    k2 = (r['_university'], r['date'], slug(r['event_title']))
    hit = by.get(k) or next((v for kk, v in by.items() if (kk[0], kk[2], kk[3]) == k2), None)
    if hit:
        for f in ('description', 'start_time', 'end_time', 'location', 'source_url'):
            if not hit[f] and r[f]: hit[f] = r[f]
        hit['food_provided'] = hit['food_provided'] or r['food_provided']
        hit['dietary_tags'] = sorted(set(hit['dietary_tags']) | set(r['dietary_tags']), key=['Free Meal', 'Halal', 'Kosher', 'Vegetarian', 'Vegan', 'Gluten-Free', 'Snacks'].index)
        skipped['merged duplicate'] += 1; continue
    by[k] = r
out = sorted(by.values(), key=lambda r: (r['date'], r['start_time'] or '', r['organization_name'] or ''))
# event_id must be unique across universities
seen = collections.Counter()
for r in out:
    base = r['event_id']; seen[base] += 1
    if seen[base] > 1: r['event_id'] = f"{base}-{slug(r['_university'] or '')[:24].strip('-')}"
    if seen[base] > 1 and seen[r['event_id']]: r['event_id'] = f"{base}-{seen[base]}"
    seen[r['event_id']] += (r['event_id'] != base)
strict = [{k: v for k, v in r.items() if not k.startswith('_')} for r in out]
withu = [dict({'university': r['_university']}, **{k: v for k, v in r.items() if not k.startswith('_')}) for r in out]
json.dump(strict, open('faith_food_events.json', 'w'), ensure_ascii=False, indent=1)
json.dump(withu, open('faith_food_events_with_university.json', 'w'), ensure_ascii=False, indent=1)
print(len(strict), dict(skipped))
print(collections.Counter(r['group_type'] for r in strict))
print(collections.Counter(t for r in strict for t in r['dietary_tags']))
print(collections.Counter(r['university'] for r in withu).most_common(60))
