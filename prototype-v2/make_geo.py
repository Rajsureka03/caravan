"""Build geo.json for the prototype's onboarding pickers from GeoNames (CC BY 4.0, geonames.org).

    curl -O https://download.geonames.org/export/dump/countryInfo.txt
    curl -O https://download.geonames.org/export/dump/cities15000.zip && unzip cities15000.zip
    python3 make_geo.py <dir-with-those-files>

geo.json = {
  "countries": {"356": {"n": "India", "a2": "IN", "r": "south-asia", "hi": "नमस्ते", "rl": "..."}},   # every country
  "cities":    {"356": [["Mumbai", 19.07, 72.88, "Bombay"], ...]},   # biggest cities first, capital always in
  "us":        [["Atlanta", "GA", 33.75, -84.39], ...]                # every US city of 50k+ people
}
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else '.'
PER_COUNTRY = 15        # always keep this many (small countries keep all their cities)
PER_COUNTRY_MAX = 60    # big countries: keep more, but only cities of 100k+
US_MIN_POP = 50000
SKIP_CODES = {'PPLX', 'PPLH', 'PPLQ', 'PPLW', 'PPLCH'}   # city sections, historical, abandoned, destroyed

# Region per country, matching the app's 9 cultures (events are tagged with the same regions)
CW = json.load(open(os.path.join(HERE, '..', 'events-pipeline', 'culture_words.json'), encoding='utf-8'))
REGION = {}
for r, names in CW['REGIONS'].items():
    for n in names:
        REGION[n.lower()] = r
ALIASES = {'czechia': 'czech republic', 'ivory coast': "côte d'ivoire", 'turkey': 'türkiye', 'myanmar': 'myanmar',
           'macao': 'macau', 'palestinian territory': 'palestine', 'republic of the congo': 'congo',
           'democratic republic of the congo': 'democratic republic of the congo', 'east timor': 'timor-leste', 'timor leste': 'timor-leste',
           'cape verde': 'cabo verde', 'swaziland': 'eswatini', 'u.s. virgin islands': 'puerto rico',
           'sao tome and principe': 'são tomé and príncipe', 'vatican': 'vatican city'}
CARIBBEAN_EXTRA = {'AI', 'AW', 'BQ', 'CW', 'GP', 'KY', 'MQ', 'MS', 'SX', 'MF', 'BL', 'TC', 'VG', 'VI', 'PR', 'BM'}
CENTRAL_ASIA = {'KZ', 'UZ', 'TM', 'KG', 'TJ'}
COUNTRY_ALT = {'CI': "Côte d'Ivoire Cote dIvoire", 'TR': 'Türkiye Turkiye', 'CZ': 'Czech Republic', 'MM': 'Burma', 'AE': 'UAE Emirates Dubai',
               'GB': 'UK Britain England Scotland Wales', 'KR': 'Korea', 'KP': 'Korea DPRK', 'CD': 'DRC Congo-Kinshasa Zaire', 'CG': 'Congo-Brazzaville',
               'SZ': 'Swaziland', 'CV': 'Cape Verde Cabo Verde', 'TL': 'East Timor Timor-Leste', 'MK': 'Macedonia', 'NL': 'Holland Netherlands',
               'PS': 'Palestine', 'IR': 'Persia', 'VA': 'Holy See', 'FM': 'Micronesia', 'BA': 'Bosnia', 'LA': 'Laos', 'RU': 'Russian Federation',
               'SY': 'Syrian', 'ST': 'Sao Tome', 'VC': 'St Vincent', 'KN': 'St Kitts', 'LC': 'St Lucia', 'TW': 'Republic of China'}
SKIP_COUNTRIES = {'US', 'AQ', 'BV', 'HM', 'TF', 'GS', 'UM', 'IO', 'CS', 'AN'}   # US is "where you live"; uninhabited/obsolete

# Hello in each country's first-listed language (GeoNames language codes)
HELLO = {
    'hi': 'नमस्ते', 'ur': 'السلام علیکم', 'bn': 'নমস্কার', 'ne': 'नमस्ते', 'si': 'ආයුබෝවන්', 'ta': 'வணக்கம்', 'dz': 'Kuzu zangpo',
    'dv': 'Assalaamu alaikum', 'fa': 'سلام', 'ps': 'سلام', 'prs': 'سلام',
    'es': '¡Hola!', 'pt': 'Olá', 'fr': 'Bonjour', 'en': 'Hello', 'de': 'Hallo', 'it': 'Ciao', 'nl': 'Hallo',
    'ar': 'مرحبا', 'he': 'שלום', 'tr': 'Merhaba', 'ku': 'Silav',
    'zh': '你好', 'ja': 'こんにちは', 'ko': '안녕하세요', 'mn': 'Сайн байна уу',
    'vi': 'Xin chào', 'th': 'สวัสดี', 'id': 'Halo', 'ms': 'Selamat datang', 'tl': 'Mabuhay', 'fil': 'Mabuhay',
    'km': 'សួស្តី', 'lo': 'ສະບາຍດີ', 'my': 'မင်္ဂလာပါ', 'tet': 'Bondia',
    'am': 'ሰላም', 'ti': 'ሰላም', 'so': 'Salaan', 'sw': 'Karibu', 'yo': 'Ẹ káàbọ̀', 'ha': 'Sannu', 'ig': 'Nnọọ',
    'zu': 'Sawubona', 'xh': 'Molo', 'af': 'Hallo', 'rw': 'Muraho', 'rn': 'Bwakeye', 'mg': 'Salama', 'wo': 'Na nga def',
    'ln': 'Mbote', 'sn': 'Mhoro', 'ny': 'Moni', 'st': 'Dumela', 'tn': 'Dumela', 'ss': 'Sawubona', 'ber': 'Azul',
    'ht': 'Bonjou', 'pap': 'Bon dia', 'srn': 'Fa waka',
    'ru': 'Привет', 'uk': 'Привіт', 'be': 'Прывітанне', 'pl': 'Cześć', 'cs': 'Ahoj', 'sk': 'Ahoj', 'hu': 'Szia',
    'ro': 'Bună', 'bg': 'Здравей', 'sr': 'Здраво', 'hr': 'Bok', 'bs': 'Zdravo', 'sl': 'Živjo', 'mk': 'Здраво',
    'sq': 'Përshëndetje', 'el': 'Γειά σου', 'lt': 'Labas', 'lv': 'Sveiki', 'et': 'Tere', 'fi': 'Hei', 'sv': 'Hej',
    'no': 'Hei', 'nb': 'Hei', 'da': 'Hej', 'is': 'Halló', 'ga': 'Dia duit', 'mt': 'Bonġu', 'lb': 'Moien',
    'ca': 'Hola', 'hy': 'Բարև', 'ka': 'გამარჯობა', 'az': 'Salam', 'kk': 'Сәлем', 'uz': 'Salom', 'tk': 'Salam',
    'ky': 'Салам', 'tg': 'Салом', 'ro-MD': 'Bună',
    'ak': 'Akwaaba', 'tw': 'Akwaaba', 'ee': 'Woezɔ', 'kik': 'Wĩmwega', 'lg': 'Gyebale ko', 'ff': 'Jam waali', 'mi': 'Kia ora', 'sm': 'Talofa', 'to': 'Mālō e lelei', 'fj': 'Bula', 'tpi': 'Halo', 'bi': 'Halo',
    'mh': 'Iọkwe', 'gil': 'Mauri', 'na': 'Ekamowir omo', 'pau': 'Alii', 'tvl': 'Talofa', 'ch': 'Håfa adai',
}


def tsv(path):
    with open(path, encoding='utf-8') as f:
        for line in f:
            if line.startswith('#') or not line.strip():
                continue
            yield line.rstrip('\n').split('\t')


countries, by_a2 = {}, {}
for c in tsv(os.path.join(SRC, 'countryInfo.txt')):
    a2, num, name, cont, langs, pop = c[0], c[2], c[4], c[8], c[15], int(c[7] or 0)
    if a2 in SKIP_COUNTRIES or pop == 0:
        continue
    key = name.lower()
    r = REGION.get(key) or REGION.get(ALIASES.get(key, ''))
    rl = None
    if a2 in CARIBBEAN_EXTRA:
        r = 'caribbean'
    if not r:
        if a2 in CENTRAL_ASIA:
            r, rl = 'all', 'Central Asian'
        elif cont == 'EU':
            r = 'europe'
        elif cont == 'AF':
            r = 'africa'
        elif cont == 'SA':
            r = 'latin-america'
        elif cont == 'OC':
            r, rl = 'all', 'Pacific Islander'
        elif cont == 'NA':
            r = 'latin-america' if a2 in {'GT', 'HN', 'SV', 'NI', 'CR', 'PA', 'BZ', 'MX'} else ('caribbean' if a2 != 'CA' and a2 != 'GL' and a2 != 'PM' else 'all')
        elif a2 in {'HK', 'MO'}:
            r = 'east-asia'
        elif a2 in {'IL', 'PS', 'CY'}:
            r = 'middle-east' if a2 != 'CY' else 'europe'
        else:
            r = 'all'
    if r == 'oceania':
        r, rl = 'all', 'Pacific Islander'
    if r == 'north-america':
        r, rl = 'all', 'North American'
    # first listed language we have a greeting for, preferring a local language over English
    codes = [x.strip() for x in langs.split(',') if x.strip()]
    found = [HELLO.get(x) or HELLO.get(x.split('-')[0]) for x in codes]
    local = [h for x, h in zip(codes, found) if h and x.split('-')[0] != 'en']
    local_codes = [x.split('-')[0] for x in codes if x.split('-')[0] != 'en']
    hi = (local or [h for h in found if h] or ['Hello'])[0]
    rec = {'n': name, 'a2': a2, 'r': r, 'hi': hi, 'lc': (local_codes or [x.split('-')[0] for x in codes] or ['en'])[0]}   # main local language
    if a2 in ('GB', 'IE', 'CA', 'AU', 'NZ'):   # English is the majority language here
        rec['lc'] = 'en'
    if a2 in COUNTRY_ALT:
        rec['alt'] = COUNTRY_ALT[a2]
    if rl:
        rec['rl'] = rl
    countries[num.zfill(3)] = rec
    by_a2[a2] = num.zfill(3)

cities, us = {}, []
rows = {}
for c in tsv(os.path.join(SRC, 'cities15000.txt')):
    name, ascii_, lat, lon, fcode, a2, admin1, pop = c[1], c[2], float(c[4]), float(c[5]), c[7], c[8], c[10], int(c[14] or 0)
    if fcode in SKIP_CODES:
        continue
    if a2 == 'US':
        if pop >= US_MIN_POP:
            us.append((pop, name, admin1, lat, lon))
        continue
    if a2 not in by_a2:
        continue
    rows.setdefault(a2, []).append((pop, fcode == 'PPLC', name, ascii_, lat, lon))

for a2, L in rows.items():
    L.sort(key=lambda x: -x[0])
    keep, seen = [], set()
    for i, (pop, cap, name, ascii_, lat, lon) in enumerate(L):
        if name in seen:
            continue
        if len(keep) < PER_COUNTRY or (len(keep) < PER_COUNTRY_MAX and pop >= 100000) or cap:
            seen.add(name)
            row = [name, round(lat, 2), round(lon, 2)]
            if ascii_ and ascii_ != name:
                row.append(ascii_)
            keep.append(row)
    cities[by_a2[a2]] = keep

# Former names people still search for
ALT = {'Mumbai': 'Bombay', 'Chennai': 'Madras', 'Kolkata': 'Calcutta', 'Bengaluru': 'Bangalore', 'Ho Chi Minh City': 'Saigon',
       'Yangon': 'Rangoon', 'Beijing': 'Peking', 'Kyiv': 'Kiev', 'Chattogram': 'Chittagong', 'Mexico City': 'CDMX Ciudad de México'}
for L in cities.values():
    for row in L:
        if row[0] in ALT:
            row[3:] = [((row[3] + ' ') if len(row) > 3 else '') + ALT[row[0]]]

us.sort(key=lambda x: -x[0])
seen, us_out = set(), []
for pop, name, st, lat, lon in us:
    if (name, st) in seen:
        continue
    seen.add((name, st))
    us_out.append([name, st, round(lat, 2), round(lon, 2)])

out = {'source': 'GeoNames (geonames.org), CC BY 4.0', 'countries': countries, 'cities': cities, 'us': us_out}
with open(os.path.join(HERE, 'geo.json'), 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
missing = [v['n'] for k, v in countries.items() if k not in cities]
print('countries', len(countries), '| with cities', len(cities), '| city rows', sum(len(v) for v in cities.values()),
      '| US cities', len(us_out), '| bytes', os.path.getsize(os.path.join(HERE, 'geo.json')))
print('no city data:', missing)
print('region all:', sorted(v['n'] + '(' + v.get('rl', '') + ')' for v in countries.values() if v['r'] == 'all'))
print('Hello fallback:', sorted(v['n'] for v in countries.values() if v['hi'] == 'Hello' and v['r'] not in ('europe',)))
