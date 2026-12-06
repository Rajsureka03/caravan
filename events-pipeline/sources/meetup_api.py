"""Meetup - official GraphQL API only (Meetup's Terms forbid scraping meetup.com pages).

Needs MEETUP_TOKEN (OAuth2 access token; Meetup API access requires a Meetup Pro subscription).
Searches each city by lat/lon for culture/international keywords.
Without a token this adapter logs "skipped: no token" and returns nothing.

NOTE: the query below follows Meetup's documented `eventSearch` schema at api.meetup.com/gql-ext;
it could not be exercised during development because no token was available.
"""
import json
import os
from datetime import timedelta

import http_client as H
import normalize as N

SOURCE = 'Meetup'
ENDPOINT = 'https://api.meetup.com/gql-ext'
KEYWORDS = ['international', 'immigrant', 'cultural', 'language exchange', 'expat']

QUERY = '''
query ($filter: EventSearchFilter!, $first: Int, $after: String) {
  eventSearch(filter: $filter, first: $first, after: $after) {
    pageInfo { hasNextPage endCursor }
    edges { node {
      id title dateTime endTime eventUrl description isOnline eventType
      venue { name address city state }
      group { name urlname }
      feeSettings { amount }
    } }
  }
}'''


def collect(cities, log, max_pages=2):
    token = os.environ.get('MEETUP_TOKEN', '').strip()
    if not token:
        log('Meetup: skipped: no token')
        return []
    hdr = {'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'}
    now = N.now_utc()
    out = []
    for city, (ll, tz) in cities.items():
        for kw in KEYWORDS:
            after = None
            for _ in range(max_pages):
                var = {'filter': {'query': kw, 'lat': ll[0], 'lon': ll[1], 'radius': 25,
                                  'startDateRange': now.isoformat(),
                                  'endDateRange': (now + timedelta(days=N.WINDOW_DAYS)).isoformat()},
                       'first': 50, 'after': after}
                body = json.dumps({'query': QUERY, 'variables': var}).encode('utf-8')
                try:
                    d = H.api_request(ENDPOINT, data=body, headers=hdr)
                except H.FetchError as e:
                    log('Meetup %s/%s: %s' % (city, kw, e))
                    break
                if d.get('errors'):
                    log('Meetup %s/%s: %s' % (city, kw, d['errors'][0].get('message')))
                    break
                res = (d.get('data') or {}).get('eventSearch') or {}
                for edge in res.get('edges', []):
                    n = edge.get('node') or {}
                    v = n.get('venue') or {}
                    online = bool(n.get('isOnline')) or n.get('eventType') == 'ONLINE'
                    if online:
                        continue
                    ev = N.build(SOURCE, 'Meetup', city, n.get('title'), n.get('dateTime'), n.get('endTime'),
                                 venue=', '.join(x for x in [v.get('name'), v.get('address')] if x),
                                 host=(n.get('group') or {}).get('name', ''), url=n.get('eventUrl', ''),
                                 description=n.get('description', ''),
                                 free=(not (n.get('feeSettings') or {}).get('amount')) if 'feeSettings' in n else None,
                                 online=False, uid=n.get('id'), tz=tz)
                    if ev:
                        out.append(ev)
                pi = res.get('pageInfo') or {}
                if not pi.get('hasNextPage'):
                    break
                after = pi.get('endCursor')
    return out
