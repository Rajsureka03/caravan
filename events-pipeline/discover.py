"""Probe candidate feeds from config.py and write feeds.json with the ones that work.

Run directly (`python3 discover.py`) or let collect.py run it when feeds.json is missing / --discover.
Every probe goes through http_client (robots.txt, 1 req/s/host, cache), so re-running is cheap.
"""
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import config  # noqa: E402
import http_client as H  # noqa: E402
from sources import campusgroups, engage, ical, localist, luma  # noqa: E402

FEEDS = os.path.join(HERE, 'feeds.json')


def run(log=print, workers=24):
    t0 = time.time()
    jobs = []
    for school, city, slugs, hosts in config.SCHOOLS:
        for s in slugs:
            jobs.append(('engage', s, school, city))
        for h in hosts:
            jobs.append(('localist', h, school, city))
    for slug, city in config.LUMA.items():
        jobs.append(('luma', slug, '', city))
    for url, name, city, school in config.ICAL:
        jobs.append(('ical', url, school, city, name))
    for slug, name, city in getattr(config, 'MEETUP_GROUPS', []):
        jobs.append(('meetup', 'https://www.meetup.com/%s/events/ical/' % slug, '', city, name, slug))

    def probe(job):
        kind, target = job[0], job[1]
        mod = {'campusgroups': campusgroups, 'engage': engage, 'localist': localist, 'luma': luma, 'ical': ical, 'meetup': ical}[kind]
        try:
            return job, mod.probe(target)
        except Exception as e:  # never let one probe kill discovery
            return job, None

    found = {'campusgroups': [], 'engage': [], 'localist': [], 'luma': [], 'ical': [], 'rejected': []}
    seen_engage = set()
    with ThreadPoolExecutor(workers) as ex:
        for job, ok in ex.map(probe, jobs):
            kind, target, school, city = job[:4]
            if not ok:
                found['rejected'].append('%s %s' % (kind, target))
                continue
            if kind == 'engage':
                if school in seen_engage:      # vanity domain and tenant slug are the same site
                    continue
                seen_engage.add(school)
                found['engage'].append({'url': ok, 'school': school, 'city': city})
            elif kind == 'campusgroups':
                if school in seen_engage:
                    continue
                seen_engage.add(school)
                found['campusgroups'].append({'url': ok, 'school': school, 'city': city})
            elif kind == 'localist':
                found['localist'].append({'host': ok, 'school': school, 'city': city})
            elif kind == 'luma':
                if any(f['city'] == city for f in found['luma']):
                    continue
                found['luma'].append({'slug': ok, 'city': city})
            elif kind == 'meetup':
                found['ical'].append({'url': ok, 'school': '', 'city': city, 'name': job[4], 'source': 'Meetup', 'page': 'https://www.meetup.com/%s/' % job[5], 'host': job[4]})
            else:
                found['ical'].append({'url': ok, 'school': school, 'city': city, 'name': job[4]})
    # Phase 2: CampusGroups for schools that have no Engage site
    jobs2 = []
    for school, city, slugs, hosts in config.SCHOOLS:
        if school in seen_engage:
            continue
        cands = list(config.CAMPUSGROUPS.get(school, []))
        if '.' not in slugs[0] and slugs[0] + '.campusgroups.com' not in cands:
            cands.append(slugs[0] + '.campusgroups.com')
        jobs2 += [('campusgroups', h, school, city) for h in cands]
    with ThreadPoolExecutor(workers) as ex:
        for job, ok in ex.map(probe, jobs2):
            kind, target, school, city = job[:4]
            if not ok:
                found['rejected'].append('%s %s' % (kind, target))
            elif school not in seen_engage:
                seen_engage.add(school)
                found['campusgroups'].append({'url': ok, 'school': school, 'city': city})
    jobs += jobs2
    for k in ('campusgroups', 'engage', 'localist', 'ical'):
        kept = []
        for f in found[k]:
            u = f.get('url') or f.get('host')
            if u in config.EXCLUDE_FEEDS:
                found['rejected'].append('%s %s (excluded in config)' % (k, u))
                continue
            f.update(config.FEED_OVERRIDES.get(u, {}))
            kept.append(f)
        found[k] = kept
    found['generated'] = time.strftime('%Y-%m-%dT%H:%M:%S%z')
    with open(FEEDS, 'w', encoding='utf-8') as f:
        json.dump(found, f, indent=1)
    log('discover: %d campusgroups, %d engage, %d localist, %d luma, %d ical (%d Meetup groups) (of %d candidates) in %.0fs' % (
        len(found['campusgroups']), len(found['engage']), len(found['localist']), len(found['luma']), len(found['ical']), sum(f.get('source') == 'Meetup' for f in found['ical']), len(jobs),
        time.time() - t0))
    return found


if __name__ == '__main__':
    run()
