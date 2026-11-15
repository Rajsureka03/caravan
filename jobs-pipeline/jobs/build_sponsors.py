"""Caravan employer sponsorship history from the U.S. Department of Labor's public LCA disclosure data
(H-1B, H-1B1, E-3 Labor Condition Applications; dol.gov/agencies/eta/foreign-labor/performance) and PERM (green card).

Only employer-level facts are kept: no contact names, emails, phone numbers or street addresses.
Outputs:
  sponsors.json  {norm_employer: {...}}   per-employer history
  wages.json     {"SOC|ST|LEVEL": median annual wage}  market pay from certified H-1B filings
"""
import os, re, sys, json, glob, statistics, collections, datetime as dt
from python_calamine import CalamineWorkbook

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, '/home/claude/jobs')

SUFFIX = re.compile(r'\b(inc|incorporated|llc|l l c|ltd|limited|corp|corporation|co|company|plc|lp|llp|pllc|pc|na|the|holdings?|group|usa|us|america|n a)\b')


def norm(n):
    n = (n or '').lower().replace('&', ' and ')
    n = re.sub(r'\(.*?\)', ' ', n)
    n = re.sub(r'[^a-z0-9 ]+', ' ', n)
    n = SUFFIX.sub(' ', n)
    return re.sub(r'\s+', ' ', n).strip()


def annual(v, unit):
    try: v = float(v)
    except (TypeError, ValueError): return None
    m = {'Year': 1, 'Hour': 2080, 'Week': 52, 'Bi-Weekly': 26, 'Month': 12}.get(unit)
    if not m or v <= 0: return None
    a = v * m
    return a if 15000 <= a <= 1500000 else None


ENTRY = {'I', 'II'}
NUM = {'TOTAL_WORKER_POSITIONS', 'NEW_EMPLOYMENT', 'CHANGE_EMPLOYER', 'WAGE_RATE_OF_PAY_FROM'}
H1 = {'H-1B', 'H-1B1 Chile', 'H-1B1 Singapore', 'E-3 Australian'}


def rows(path):
    s = CalamineWorkbook.from_path(path).get_sheet_by_index(0)
    it = s.iter_rows(); head = next(it)
    ix = {h: i for i, h in enumerate(head)}
    for r in it:
        yield ix, r


PAGE = 'https://www.dol.gov/agencies/eta/foreign-labor/performance'


def download():
    """Fetch the newest two fiscal years of LCA disclosure files and the newest PERM file from DOL's public
    performance-data page (dol.gov robots.txt allows these paths). Skips files already downloaded."""
    import urllib.request, urllib.parse
    import subprocess
    get = lambda u, out=None: subprocess.run(['curl', '-sSfL', '--max-time', '1200'] + (['-o', out] if out else []) + [u],
                                             check=True, capture_output=out is None).stdout
    page = get(PAGE).decode('utf-8', 'replace')
    links = {urllib.parse.urljoin(PAGE, h).replace('gov//', 'gov/') for h in re.findall(r'href="([^"]+\.xlsx)"', page)}
    lca = [(int(m.group(1)), int(m.group(2)), u) for u in links for m in [re.search(r'LCA_Disclosure_Data_FY(\d{4})_Q(\d)', u)] if m]
    perm = sorted([(int(m.group(1)), int(m.group(2)), u) for u in links for m in [re.search(r'PERM_Disclosure_Data_FY(\d{4})_Q(\d)', u)] if m])
    fys = sorted({y for y, _, _ in lca})[-2:]
    want = [u for y, q, u in lca if y in fys] + ([perm[-1][2]] if perm else [])
    for u in want:
        name = os.path.basename(urllib.parse.urlsplit(u).path)
        if name.startswith('PERM'): name = 'PERM_' + name.split('PERM_Disclosure_Data_')[-1]
        dest = os.path.join(HERE, name)
        if os.path.exists(dest) and os.path.getsize(dest) > 1_000_000: continue
        print('downloading', u, flush=True)
        get(u, dest + '.part')
        os.replace(dest + '.part', dest)
    return want


def main():
    if '--download' in sys.argv: download()
    cases = {}   # case number -> compact record (latest file wins)
    files = sorted(glob.glob(os.path.join(HERE, 'LCA_Disclosure_Data_FY*.xlsx')))
    for f in files:
        n0 = len(cases)
        for ix, r in rows(f):
            g = lambda k: (lambda v: v if not isinstance(v, float) or k in NUM else str(int(v)) if v == int(v) else str(v))(r[ix[k]]) if k in ix else None
            if g('VISA_CLASS') not in H1: continue
            st = g('CASE_STATUS') or ''
            if not st.startswith('Certified'):
                cases.pop(g('CASE_NUMBER'), None); continue
            if str(g('FULL_TIME_POSITION')) != 'Y': continue
            d = g('DECISION_DATE')
            cases[g('CASE_NUMBER')] = (
                g('EMPLOYER_NAME') or '', g('TRADE_NAME_DBA') or '', d.isoformat() if hasattr(d, 'isoformat') else str(d)[:10],
                (g('JOB_TITLE') or '').strip()[:80], (g('SOC_CODE') or '')[:7], (g('SOC_TITLE') or '')[:60],
                int(float(g('TOTAL_WORKER_POSITIONS') or 1) or 1), float(g('NEW_EMPLOYMENT') or 0), float(g('CHANGE_EMPLOYER') or 0),
                (g('WORKSITE_CITY') or '').strip().title()[:40], (g('WORKSITE_STATE') or '').strip()[:2],
                annual(g('WAGE_RATE_OF_PAY_FROM'), g('WAGE_UNIT_OF_PAY')), (g('PW_WAGE_LEVEL') or '').strip(),
                str(g('NAICS_CODE') or '')[:3], g('VISA_CLASS'))
        print(os.path.basename(f), 'cases now', len(cases), '(+%d)' % (len(cases) - n0), flush=True)

    emp = collections.defaultdict(lambda: {'names': collections.Counter(), 'filings': 0, 'positions': 0, 'new_hires': 0,
                                           'transfers': 0, 'entry': 0, 'levels': 0, 'titles': collections.Counter(),
                                           'socs': collections.Counter(), 'states': collections.Counter(),
                                           'cities': collections.Counter(), 'wages': [], 'entry_wages': [], 'last': '',
                                           'first': '9999', 'naics': collections.Counter(), 'by_soc_entry': collections.Counter()})
    wages = collections.defaultdict(list)
    for (name, dba, d, title, soc, soct, pos, new, chg, city, st, wage, lvl, naics, vc) in cases.values():
        for key in {norm(name), norm(dba)} - {''}:
            e = emp[key]
            e['names'][name] += 1
            e['filings'] += 1; e['positions'] += pos
            e['new_hires'] += 1 if new > 0 else 0; e['transfers'] += 1 if chg > 0 else 0
            if lvl: e['levels'] += 1
            if lvl in ENTRY: e['entry'] += 1; e['by_soc_entry'][soc[:2]] += 1
            if title: e['titles'][title.lower()] += 1
            if soc: e['socs'][soc + '|' + soct] += 1
            if st: e['states'][st] += 1
            if city and st: e['cities'][f'{city}, {st}'] += 1
            if wage:
                e['wages'].append(wage)
                if lvl in ENTRY: e['entry_wages'].append(wage)
            e['last'] = max(e['last'], d); e['first'] = min(e['first'], d)
            if naics: e['naics'][naics] += 1
            if key != norm(name): break   # count the DBA alias, but only once
        if wage and soc and st and lvl:
            wages[f'{soc}|{st}|{lvl}'].append(wage)
            wages[f'{soc}|US|{lvl}'].append(wage)

    perm = collections.Counter()
    pf = glob.glob(os.path.join(HERE, 'PERM*.xlsx'))
    for f in pf:
        for ix, r in rows(f):
            k = next((h for h in ('EMP_BUSINESS_NAME', 'EMPLOYER_NAME') if h in ix), None)
            stc = next((h for h in ('CASE_STATUS',) if h in ix), None)
            if not k: print('PERM columns', list(ix)[:30]); break
            if stc and not str(r[ix[stc]]).lower().startswith('certified'): continue
            perm[norm(r[ix[k]])] += 1
        print(os.path.basename(f), 'PERM employers', len(perm), flush=True)

    med = lambda L: int(statistics.median(L)) if L else None
    out = {}
    for k, e in emp.items():
        if e['filings'] < 1: continue
        out[k] = {
            'name': e['names'].most_common(1)[0][0], 'filings': e['filings'], 'positions': e['positions'],
            'new_hires': e['new_hires'], 'transfers': e['transfers'],
            'entry_share': round(e['entry'] / e['levels'], 2) if e['levels'] else None, 'entry_filings': e['entry'],
            'median_wage': med(e['wages']), 'entry_median_wage': med(e['entry_wages']),
            'titles': [t for t, _ in e['titles'].most_common(12)],
            'socs': [s.split('|')[0] for s, _ in e['socs'].most_common(10)],
            'entry_soc_groups': [s for s, _ in e['by_soc_entry'].most_common(6)],
            'states': [s for s, _ in e['states'].most_common(8)], 'cities': [c for c, _ in e['cities'].most_common(8)],
            'first': e['first'], 'last': e['last'], 'perm': perm.get(k, 0),
        }
    for k, n in perm.items():
        if k not in out and n >= 1: out[k] = {'name': k, 'filings': 0, 'perm': n}
    W = {k: int(statistics.median(v)) for k, v in wages.items() if len(v) >= 5}
    meta = {'built': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
            'source': 'U.S. Department of Labor, OFLC LCA & PERM disclosure data',
            'files': [os.path.basename(f) for f in files + pf], 'cases': len(cases),
            'range': [min(c[2] for c in cases.values()), max(c[2] for c in cases.values())]}
    json.dump({'meta': meta, 'employers': out}, open(os.path.join(HERE, 'sponsors.json'), 'w'), separators=(',', ':'))
    json.dump({'meta': meta, 'wages': W}, open(os.path.join(HERE, 'wages.json'), 'w'), separators=(',', ':'))
    print(json.dumps(meta), len(out), 'employers', len(W), 'wage cells')


if __name__ == '__main__':
    main()
