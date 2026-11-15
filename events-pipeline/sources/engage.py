"""Campus Labs Engage (student-organization event sites).

Engage's robots.txt disallows /engage/api/ for all agents, so the JSON search endpoint
(/engage/api/discovery/event/search) is NOT used. Instead we read the public RSS feed every
Engage site publishes at /engage/events.rss (allowed by robots.txt). It lists approved public
events for the next ~30 days with host organization, local start/end time, location and status.
"""
import re
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

import http_client as H
import normalize as N

SOURCE = 'Campus Engage'
NS = '{events}'


def rss_url(slug):
    if '.' in slug:   # vanity domain such as pin.gsu.edu
        return 'https://%s/events.rss' % slug
    return 'https://%s.campuslabs.com/engage/events.rss' % slug


def probe(slug):
    """Return the RSS URL if this tenant serves a public Engage feed, else None."""
    url = rss_url(slug)
    try:
        text = H.fetch(url, quiet_404=True)
    except (H.Blocked, H.FetchError):
        return None
    if '<rss' in text[:500] and 'Engage' in text[:3000]:
        return url
    return None


def collect(feed, tz):
    """feed: {url, school, city}. Returns normalized events."""
    text = H.fetch(feed['url'])
    root = ET.fromstring(text.encode('utf-8'))
    out = []
    for it in root.iter('item'):
        def g(tag):
            el = it.find(tag)
            return (el.text or '').strip() if el is not None and el.text else ''
        desc_html = g('description')
        # The HTML description carries local-time start/end with offset (dt-start / dt-end)
        m1 = re.search(r'class="dt-start[^"]*" datetime="([^"]+)"', desc_html)
        m2 = re.search(r'class="dt-end[^"]*" datetime="([^"]+)"', desc_html)
        md = re.search(r'<div class="p-description description">(.*?)</div>\s*<div>', desc_html, re.S)
        start = m1.group(1) if m1 else g(NS + 'start')
        end = m2.group(1) if m2 else g(NS + 'end')
        if not m1:  # RFC-822 fallback
            try:
                start = parsedate_to_datetime(start)
                end = parsedate_to_datetime(end) if end else None
            except (TypeError, ValueError):
                continue
        cats = [c.text.strip() for c in it.findall('category') if c.text]
        location = g(NS + 'location')
        online = bool(re.search(r'\b(online|virtual|zoom|teams|webex|google meet)\b', location, re.I)) or location.startswith('http')
        base_tags = []
        if any(c.lower() in ('cultural', 'multicultural', 'diversity') for c in cats):
            base_tags.append('cultural')
        free = None  # Engage RSS has no price field
        ev = N.build(
            SOURCE, feed['school'] + ' Engage', feed['city'], g('title'), start, end,
            venue='' if online else location, host=g(NS + 'host'), url=g('link'),
            description=md.group(1) if md else '', free=free, online=online, base_tags=base_tags,
            school=feed['school'], uid=g('guid'), tz=tz, status=g(NS + 'status'))
        if ev:
            if any('free food' in c.lower() for c in cats):
                ev['tags'] = sorted(set(ev['tags']) | {'food'})
            out.append(ev)
    return out
