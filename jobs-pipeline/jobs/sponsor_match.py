"""Match a job posting's company name to employers in the DOL sponsorship history (sponsors.json from build_sponsors.py).

A brand can file under several legal entities (Amazon.com Services LLC, Amazon Web Services Inc., ...), so a match sums
every entity whose normalized name equals the brand or starts with it. Single generic words never match by prefix.
"""
import re, json, os, collections

SUFFIX = re.compile(r'\b(inc|incorporated|llc|l l c|ltd|limited|corp|corporation|co|company|plc|lp|l p|llp|l l p|pllc|pc|na|the|holdings?|group|usa|us|america|n a)\b')
NOISE = re.compile(r'\b(early careers?|campus (recruiting|hiring)|university (recruiting|programs?)|co ?op (program|opportunities)|'
                   r'internships?|careers?( page)?|jobs|hiring|north america|global|recruiting|talent|20\d\d)\b')
GENERIC = set('''american general applied national united international global first advanced digital data health medical
energy capital financial systems solutions technologies technology tech services software labs lab network networks the new
north south east west central pacific atlantic consulting partners associates industries enterprises group management
research science sciences engineering power bank insurance care university college institute foundation city state
county school schools community family together freeform amplify antares fab2 evr atoms legion standtogether'''.split())
BRAND_FIX = {'jp morgan chase': 'jpmorgan chase', 'jp morgan': 'jpmorgan chase', 'j p morgan': 'jpmorgan chase', 'bny': 'bank of new york mellon',
             'bny mellon': 'bank of new york mellon', 'meta': 'meta platforms', 'facebook': 'meta platforms', 'google': 'google',
             'alphabet': 'google', 'aws': 'amazon web services', 'amazon': 'amazon', 'shieldai': 'shield ai', 'rivianvw tech': 'rivian',
             'motorola': 'motorola solutions', 'navy federal': 'navy federal credit union', 'ge vernova': 'ge vernova',
             'booz allen': 'booz allen hamilton', 'imc': 'imc', 'cvs health': 'cvs', 'cvs': 'cvs', 'onsemi': 'semiconductor components industries',
             'together ai': 'together computer', 'dell technologies': 'dell', 'dell': 'dell', 'hp': 'hp', 'ibm': 'ibm', 'sap': 'sap',
             'ey': 'ernst and young', 'pwc': 'pricewaterhousecoopers', 'kpmg': 'kpmg', 'bcg': 'boston consulting', 'ups': 'united parcel service'}


def norm(n):
    n = (n or '').lower().replace('&', ' and ')
    n = re.sub(r'\(.*?\)', ' ', n)
    n = re.sub(r'[^a-z0-9 ]+', ' ', n)
    n = SUFFIX.sub(' ', n)
    return re.sub(r'\s+', ' ', n).strip()


class Matcher:
    def __init__(self, path):
        d = json.load(open(path))
        self.meta = d['meta']
        self.E = {}
        for k, v in d['employers'].items():          # re-normalize (suffix rules may be newer than sponsors.json) and merge
            if not (v.get('filings') or v.get('perm')): continue
            k2 = norm(k)
            if not k2: continue
            if k2 in self.E and self.E[k2].get('filings', 0) >= v.get('filings', 0):
                self.E[k2] = dict(self.E[k2], filings=self.E[k2].get('filings', 0) + v.get('filings', 0),
                                  new_hires=self.E[k2].get('new_hires', 0) + v.get('new_hires', 0),
                                  entry_filings=self.E[k2].get('entry_filings', 0) + v.get('entry_filings', 0),
                                  perm=self.E[k2].get('perm', 0) + v.get('perm', 0))
            elif k2 in self.E:
                o = self.E[k2]
                self.E[k2] = dict(v, filings=o.get('filings', 0) + v.get('filings', 0), new_hires=o.get('new_hires', 0) + v.get('new_hires', 0),
                                  entry_filings=o.get('entry_filings', 0) + v.get('entry_filings', 0), perm=o.get('perm', 0) + v.get('perm', 0))
            else:
                self.E[k2] = v
        self.by_first = collections.defaultdict(list)
        self.nospace = {}
        for k in self.E:
            self.by_first[k.split(' ')[0]].append(k)
            self.nospace.setdefault(k.replace(' ', ''), k)
        self.cache = {}

    def keys_for(self, company):
        q = norm(NOISE.sub(' ', (company or '').lower()))
        q = re.sub(r'\s+', ' ', q).strip()
        fixed = q in BRAND_FIX
        q = BRAND_FIX.get(q, q)
        if not q: return [], q, None
        if q in self.E and len(q.split()) > 1: exact = [q]
        else: exact = [q] if q in self.E else []
        if not exact and q.replace(' ', '') in self.nospace: exact = [self.nospace[q.replace(' ', '')]]
        toks = q.split()
        generic_single = not fixed and len(toks) == 1 and (toks[0] in GENERIC or len(toks[0]) < 4)
        out = list(exact); how = 'exact' if exact else None
        if not generic_single:
            for k in self.by_first.get(toks[0], []):
                if k in out: continue
                if k.startswith(q + ' '):             # brand -> its legal entities (amazon -> amazon web services)
                    out.append(k); how = how or 'brand'
            if not out:                                 # 'dell technologies' -> 'dell'; 'astera labs early' -> 'astera labs'
                for n in range(len(toks) - 1, 0, -1):
                    p = ' '.join(toks[:n])
                    if n == 1 and (p in GENERIC or len(p) < 4): break
                    if p in self.E:
                        out.append(p); how = 'partial'; break
        return out, q, how

    def lookup(self, company):
        if company in self.cache: return self.cache[company]
        keys, q, how = self.keys_for(company)
        r = None
        if keys:
            es = [self.E[k] for k in keys]
            f = sum(e.get('filings', 0) for e in es)
            ent = sum(e.get('entry_filings', 0) for e in es)
            lv = [e for e in es if e.get('entry_share') is not None]
            biggest = max(es, key=lambda e: e.get('filings', 0))
            wages = [(e.get('entry_median_wage'), e.get('entry_filings', 0)) for e in es if e.get('entry_median_wage')]
            ew = int(sum(w * n for w, n in wages) / max(1, sum(n for _, n in wages))) if wages and sum(n for _, n in wages) else None
            soc = collections.Counter()
            for e in es:
                for i, s in enumerate(e.get('socs') or []): soc[s] += 10 - i
            grp = collections.Counter()
            for e in es:
                for i, s in enumerate(e.get('entry_soc_groups') or []): grp[s] += 6 - i
            r = {'employer': biggest.get('name'), 'match': how, 'entities': len(keys), 'filings': f, 'new_hires': sum(e.get('new_hires', 0) for e in es),
                 'entry_filings': ent, 'entry_share': round(ent / max(1, sum(e.get('filings', 0) for e in lv)), 2) if lv else None,
                 'entry_wage': ew, 'perm': sum(e.get('perm', 0) for e in es), 'last': max((e.get('last') or '') for e in es) or None,
                 'socs': [s for s, _ in soc.most_common(8)], 'entry_groups': [s for s, _ in grp.most_common(5)],
                 'titles': (biggest.get('titles') or [])[:6], 'states': (biggest.get('states') or [])[:6]}
        if r and r['match'] != 'exact' and not norm(r['employer'] or '').startswith(q.split()[0]):
            r['match'] = 'partial'          # matched through a trade name / DBA only
        if r and r['match'] == 'brand' and len(q.split()) == 1 and r['filings'] < 5:
            r['match'] = 'partial'
        self.cache[company] = r
        return r


if __name__ == '__main__':
    import sys
    M = Matcher(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sponsors.json'))
    jobs = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '/home/claude/jobs/jobs.json'))
    hit = 0; miss = collections.Counter(); sample = {}
    for j in jobs:
        r = M.lookup(j['company'])
        if r and r['filings']: hit += 1; sample.setdefault(j['company'], (r['employer'], r['match'], r['filings'], r['entry_filings']))
        else: miss[j['company']] += 1
    print('matched', hit, 'of', len(jobs))
    print('missed top:', miss.most_common(40))
    import random; random.seed(1)
    for c in random.sample(sorted(sample), 40): print(' ', c, '->', sample[c])
