"""Build schools.json for the sign-up "Which universities?" step from the U.S. Department of Education's IPEDS
Institutional Characteristics directory (public domain, nces.ed.gov/ipeds).

    curl -O https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip && unzip HD2024.zip
    python3 make_schools.py HD2024.csv

Keeps active, degree-granting colleges and universities (4-year and 2-year) in the 50 states, DC and Puerto Rico.
schools.json = {"source": ..., "s": [[id, name, alias, city, state, lat, lon, size, level], ...]}  biggest first
  web: the school's website domain; size: IPEDS enrollment band 1 (<1,000) … 5 (20,000+); level: 4 = four-year or above, 2 = two-year.
"""
import csv, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1]
STATES = set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR '
             'PA RI SC SD TN TX UT VT VA WA WV WI WY PR'.split())
NICK = {  # common abbreviations students search for (exact IPEDS names); IPEDS aliases cover many others
    'New York University': 'NYU', 'University of Southern California': 'USC', 'University of California-Los Angeles': 'UCLA',
    'University of California-Berkeley': 'UC Berkeley Cal', 'University of California-San Diego': 'UCSD', 'University of California-Irvine': 'UCI',
    'University of California-Davis': 'UC Davis', 'University of California-Santa Barbara': 'UCSB', 'University of California-Santa Cruz': 'UCSC',
    'University of California-Riverside': 'UCR', 'University of Illinois Urbana-Champaign': 'UIUC', 'University of Illinois Chicago': 'UIC',
    'The University of Texas at Austin': 'UT Austin', 'The University of Texas at Dallas': 'UTD UT Dallas', 'The University of Texas at Arlington': 'UTA',
    'University of Michigan-Ann Arbor': 'UMich', 'University of Pennsylvania': 'UPenn Penn', 'Carnegie Mellon University': 'CMU',
    'George Washington University': 'GWU GW', 'Boston University': 'BU', 'Northeastern University': 'NEU', 'Arizona State University': 'ASU',
    'California Institute of Technology': 'Caltech', 'University of North Carolina at Chapel Hill': 'UNC', 'University of Virginia': 'UVA',
    'University of Washington-Seattle Campus': 'UW UDub', 'University of Maryland-College Park': 'UMD', 'Texas A&M University-College Station': 'TAMU',
    'Ohio State University': 'OSU', 'Pennsylvania State University': 'Penn State PSU', 'Florida International University': 'FIU',
    'University of Central Florida': 'UCF', 'University of South Florida': 'USF', 'University of Florida': 'UF', 'Florida State University': 'FSU',
    'North Carolina State University at Raleigh': 'NC State NCSU', 'Virginia Polytechnic Institute and State University': 'Virginia Tech VT',
    'Johns Hopkins University': 'JHU', 'University of Chicago': 'UChicago', 'Georgia Institute of Technology': 'Georgia Tech GT',
    'University of Wisconsin-Madison': 'UW Madison', 'University of Minnesota-Twin Cities': 'UMN', 'Rutgers University-New Brunswick': 'Rutgers',
    'Stony Brook University': 'SUNY Stony Brook', 'University at Buffalo': 'SUNY Buffalo UB', 'Georgia State University': 'GSU',
    'Massachusetts Institute of Technology': 'MIT', 'University of Massachusetts-Amherst': 'UMass Amherst', 'Southern Methodist University': 'SMU',
    'Texas Christian University': 'TCU', 'Brigham Young University': 'BYU', 'Louisiana State University and Agricultural & Mechanical College': 'LSU',
    'Michigan State University': 'MSU', 'Purdue University': 'Purdue', 'Indiana University-Bloomington': 'IU', 'University of Houston': 'UH',
    'Illinois Institute of Technology': 'IIT Illinois Tech', 'Stevens Institute of Technology': 'Stevens', 'Rochester Institute of Technology': 'RIT',
    'Worcester Polytechnic Institute': 'WPI', 'Rensselaer Polytechnic Institute': 'RPI', 'San Jose State University': 'SJSU',
    'San Diego State University': 'SDSU', 'California State University-Long Beach': 'CSULB Long Beach State', 'University of Utah': 'U of U',
    'University of Colorado Boulder': 'CU Boulder', 'Columbia University in the City of New York': 'Columbia', 'Washington University in St Louis': 'WashU'}
rows, FOUND = [], set()
with open(SRC, encoding='latin-1') as f:
    for r in csv.DictReader(f):
        r = {k.lstrip('﻿ï»¿'): v for k, v in r.items()}
        if r['DEGGRANT'] != '1' or r['CYACTIVE'] != '1' or r['STABBR'] not in STATES or r['ICLEVEL'] not in ('1', '2'):
            continue
        try:
            lat, lon = round(float(r['LATITUDE']), 3), round(float(r['LONGITUD']), 3)
        except ValueError:
            continue
        size = int(r['INSTSIZE']) if r['INSTSIZE'] in ('1', '2', '3', '4', '5') else 0
        alias = ' '.join(r['IALIAS'].replace('|', ' ').replace(',', ' ').split())[:120]
        name = r['INSTNM'].strip()
        for suf in ('-Main Campus', ' Main Campus', '-Campus Immersion', ' Campus Immersion'):
            if name.endswith(suf): name = name[:-len(suf)]
        if alias.lower() == name.lower(): alias = ''
        if name in NICK: alias = (NICK[name] + ' ' + alias).strip(); FOUND.add(name)
        web = r['WEBADDR'].strip().lower().replace('https://', '').replace('http://', '').rstrip('/').split('/')[0]
        rows.append([int(r['UNITID']), name, alias, r['CITY'].strip(), r['STABBR'], lat, lon, size, 4 if r['ICLEVEL'] == '1' else 2, web])
rows.sort(key=lambda x: (-x[7], -x[8], x[1]))
json.dump({'source': 'U.S. Department of Education, IPEDS ' + os.path.basename(SRC)[:6], 's': rows},
          open(os.path.join(HERE, 'schools.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('nicknames not matched:', sorted(set(NICK) - FOUND))
print(len(rows), 'schools,', os.path.getsize(os.path.join(HERE, 'schools.json')), 'bytes')
