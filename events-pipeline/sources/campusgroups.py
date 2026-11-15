"""CampusGroups student-organization sites (the other big "engage"-style platform, e.g. win.wisc.edu,
huskylink.washington.edu, dukegroups.com). Public RSS at https://<host>/rss_events (allowed by robots.txt).

Reported under source "Campus Engage" (student-org platforms), with source_name "<school> CampusGroups".
"""
import re
import xml.etree.ElementTree as ET

import http_client as H
import normalize as N

SOURCE = 'Campus Engage'


def rss_url(host):
    return 'https://%s/rss_events' % host


def probe(host):
    try:
        text = H.fetch(rss_url(host), quiet_404=True)
    except (H.Blocked, H.FetchError):
        return None
    return rss_url(host) if '<rss' in text[:400] and 'campusgroups' in text[:600] else None


def collect(feed, tz):
    text = H.fetch(feed['url'])
    root = ET.fromstring(text.encode('utf-8'))
    out = []
    for it in root.iter('item'):
        def g(tag):
            el = it.find(tag)
            return (el.text or '').strip() if el is not None and el.text else ''
        if g('eventDelete') not in ('', '0') or g('privacyLevel') not in ('', '0'):
            continue
        loc = g('eventLocation')
        ltype = g('locationType').lower()
        online = 'online' in ltype or 'virtual' in ltype or bool(re.search(r'\b(zoom|online|virtual)\b', loc, re.I))
        if re.search(r'private location|sign in', loc, re.I):
            loc = ''
        topics = [t.text for t in it.iter('eventTopic') if t.text]
        gtype = g('groupType')
        base = ['cultural'] if re.search(r'cultur|international', gtype + ' ' + ' '.join(topics), re.I) else []
        ev = N.build(
            SOURCE, feed['school'] + ' CampusGroups', feed['city'], g('title'),
            g('eventStartDateTime'), g('eventEndDateTime') or None, all_day=g('allDayEvent') == '1',
            venue='' if online else loc, host=g('group'), url=g('link') or g('eventLink'),
            description=g('fullDescription') or g('description'), online=online, base_tags=base,
            school=feed['school'], uid=g('eventUid') or g('guid'), tz=tz)
        if ev:
            if re.search(r'cultur', gtype, re.I) and not ev['cultural_group']:
                ev['cultural_group'] = True
            out.append(ev)
    return out
