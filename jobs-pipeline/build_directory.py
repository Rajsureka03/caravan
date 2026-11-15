"""Build caravan-directory.js (window.CARAVAN_DIR) from official U.S. Department of Education data.

Inputs (download from NCES, public domain):
  HD2023.csv       IPEDS institutional characteristics (https://nces.ed.gov/ipeds/datacenter/DataFiles.aspx -> HD2023)
  CIPCode2020.csv  Classification of Instructional Programs 2020 (https://nces.ed.gov/ipeds/cipcode/resources.aspx?y=56)

schools: [name, aliases, city, state, web domain, level, IPEDS unitid]  (active, degree-granting, 4-year = 4, 2-year = 2)
majors:  CIP 2020 six-digit program titles (the page skips Fellowship/Residency programs)
fields:  CIP 2020 two-digit program families
Usage: python3 build_directory.py HD2023.csv CIPCode2020.csv caravan-directory.js
"""
import csv, json, re, sys, collections
hd, cip, out = sys.argv[1:4]
rows = list(csv.DictReader(open(hd, encoding='utf-8-sig', errors='replace')))
keep = [x for x in rows if x['ACT'] == 'A' and x['DEGGRANT'] == '1' and x['ICLEVEL'] in ('1', '2')]
clean = lambda n: re.sub(r'-Main Campus$', '', n.strip())
names = collections.Counter(clean(x['INSTNM']) for x in keep)
schools = []
for x in keep:
    n = clean(x['INSTNM'])
    if names[n] > 1: n = f"{n} ({x['CITY']}, {x['STABBR']})"
    dom = re.sub(r'^https?://', '', x['WEBADDR'].strip().lower()).split('/')[0]
    dom = re.sub(r'^www\d?\.', '', dom)
    alias = [a.strip() for a in re.split(r'[|;,]', x['IALIAS'] or '') if a.strip() and len(a.strip()) <= 40][:4]
    schools.append([n, alias, x['CITY'], x['STABBR'], dom, 4 if x['ICLEVEL'] == '1' else 2, int(x['UNITID'])])
schools.sort(key=lambda s: s[0].lower())
c = list(csv.DictReader(open(cip, encoding='utf-8-sig', errors='replace')))
t = lambda x: re.sub(r'\.$', '', x['CIPTitle'].strip())
code = lambda x: x['CIPCode'].strip('="')
fam = {code(x): t(x) for x in c if len(code(x)) == 2}
majors = sorted({t(x) for x in c if len(code(x)) == 7 and (x.get('Action') or '').lower() not in ('deleted', 'moved to')})
fields = sorted({re.sub(r'/', ' / ', v) for v in fam.values()})
d = {'source': 'U.S. Department of Education, NCES: IPEDS HD2023 institutional directory (active, degree-granting, 2- and 4-year) and CIP 2020 program list',
     'schools': schools, 'majors': majors, 'fields': fields}
open(out, 'w').write('window.CARAVAN_DIR = ' + json.dumps(d, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(schools), 'schools', len(majors), 'majors', len(fields), 'fields')
