#!/usr/bin/env python3
"""Copies the real F-1/H-1B job list from prototype-v2/data.json into public/data/jobs-f1.json for /next/jobs (Dec 16, 2026).
Run after jobs-pipeline refreshes data.json:  python3 scripts-jobs-data.py
Only the fields the Jobs page shows are kept. Nothing is added or guessed."""
import json, os
here = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(here, '..', '..', '..', 'prototype-v2', 'data.json')
D = json.load(open(src, encoding='utf-8'))
keep = ['company', 'title', 'cat', 'type', 'loc', 'workplace', 'filings', 'ef', 'wage', 'apply_url', 'states', 'ev', 'quote', 'f1', 'source', 'posted', 'live']
jobs = [{k: j.get(k) for k in keep} for j in D['jobs'] if j.get('apply_url')]
out = {'updated': D.get('jobsUpdated'), 'rule': D.get('jobsRule'), 'jobs': jobs}
os.makedirs(os.path.join(here, 'public', 'data'), exist_ok=True)
p = os.path.join(here, 'public', 'data', 'jobs-f1.json')
json.dump(out, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(jobs), 'jobs ->', p, os.path.getsize(p), 'bytes')
