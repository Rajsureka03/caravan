"""Polite HTTP client: robots.txt, 1 req/s per host, 20 s timeouts, 12 h on-disk cache.

Standard library only. All network access in the pipeline goes through `fetch()`.
"""
import gzip
import hashlib
import json
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE_DIR = os.path.join(HERE, 'cache')
CACHE_TTL = 12 * 3600
TIMEOUT = 20
MIN_INTERVAL = 1.0  # seconds between requests to the same host
# Nov 29, 2026: slower pacing for busy commercial sites, and a stop for the rest of the run when a site says 429 (too many)
HOST_INTERVAL = {'eventbrite.com': 4.0, 'meetup.com': 2.0, 'luma.com': 1.5}
_backoff = set()

# Generic identity. No personal name/email is ever sent; set CONTACT_EMAIL to add one deliberately.
_contact = os.environ.get('CONTACT_EMAIL', '').strip()
USER_AGENT = 'CaravanEventsBot/0.1 (+contact: %s)' % (_contact or 'set CONTACT_EMAIL env')
ROBOTS_AGENT = 'CaravanEventsBot'

_host_locks = {}
_host_last = {}
_robots = {}
_glock = threading.Lock()

# Per-host log of problems, read by collect.py for report.json
ERRORS = {}
STATS = {'network': 0, 'cache': 0, 'robots_blocked': 0}


def _err(host, msg):
    with _glock:
        ERRORS.setdefault(host, []).append(msg[:300])


class Blocked(Exception):
    pass


class FetchError(Exception):
    pass


def _host_lock(host):
    with _glock:
        if host not in _host_locks:
            _host_locks[host] = threading.Lock()
        return _host_locks[host]


def rate_key(host):
    """Rate-limit bucket: the registrable domain, so all *.campuslabs.com tenants (one service)
    or calendar.x.edu + events.x.edu share one 1 req/s budget."""
    parts = host.split(':')[0].split('.')
    return '.'.join(parts[-2:])


def _raw_get(url, accept=None):
    """One network request, rate-limited per domain. Returns (status, final_url, body bytes)."""
    host = rate_key(urllib.parse.urlsplit(url).netloc.lower())
    lock = _host_lock(host)
    with lock:
        wait = _host_last.get(host, 0) + HOST_INTERVAL.get(host, MIN_INTERVAL) - time.time()
        if wait > 0:
            time.sleep(wait)
        headers = {'User-Agent': USER_AGENT, 'Accept-Encoding': 'gzip'}
        if accept:
            headers['Accept'] = accept
        req = urllib.request.Request(url, headers=headers)
        try:
            STATS['network'] += 1
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                body = r.read()
                if r.headers.get('Content-Encoding') == 'gzip':
                    body = gzip.decompress(body)
                return r.status, r.geturl(), body
        except urllib.error.HTTPError as e:
            return e.code, url, b''
        finally:
            _host_last[host] = time.time()


def robots_ok(url):
    """True if robots.txt for the URL's host allows our agent. Missing robots.txt = allowed."""
    parts = urllib.parse.urlsplit(url)
    base = '%s://%s' % (parts.scheme, parts.netloc.lower())
    with _glock:
        rp = _robots.get(base)
    if rp is None:
        rp = urllib.robotparser.RobotFileParser()
        cached = _cache_read(base + '/robots.txt')
        if cached is not None:
            status, text = cached['status'], cached['body']
        else:
            status, text = -1, ''
            for attempt in range(2):
                try:
                    status, _, body = _raw_get(base + '/robots.txt')
                    text = body.decode('utf-8', 'replace')
                    break
                except Exception as e:  # unreachable: retry once, then treat host as off-limits
                    if 'nodename nor servname' in str(e) or 'Name or service not known' in str(e):
                        status = -2     # host does not exist (DNS): permanent, safe to cache
                        _err(parts.netloc, 'host does not resolve')
                        break
                    if attempt:
                        _err(parts.netloc, 'robots.txt fetch failed: %s: %s' % (type(e).__name__, e))
                    else:
                        time.sleep(2)
            if status != -1:        # never cache a transient network failure
                _cache_write(base + '/robots.txt', {'status': status, 'body': text})
        if status in (401, 403) or status < 0:     # forbidden, or host unreachable / nonexistent
            rp.disallow_all = True
        elif status >= 400:                        # no robots.txt: everything allowed
            rp.allow_all = True
        else:
            rp.parse(text.splitlines())
        with _glock:
            _robots[base] = rp
    path = urllib.parse.urlunsplit(('', '', parts.path or '/', parts.query, ''))
    return rp.can_fetch(ROBOTS_AGENT, base + path)


def _cache_path(url):
    return os.path.join(CACHE_DIR, hashlib.sha1(url.encode('utf-8')).hexdigest() + '.json')


def _cache_read(url):
    p = _cache_path(url)
    try:
        if time.time() - os.path.getmtime(p) < CACHE_TTL:
            with open(p, encoding='utf-8') as f:
                o = json.load(f)
            if isinstance(o, dict) and (o.get('status') in (0, 429) or 500 <= (o.get('status') or 0) < 600):
                return None   # temporary failures are retried, not remembered
            return o
    except (OSError, ValueError):
        pass
    return None


def _cache_write(url, obj):
    os.makedirs(CACHE_DIR, exist_ok=True)
    obj = dict(obj, url=url, fetched=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()))
    tmp = _cache_path(url) + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(obj, f)
    os.replace(tmp, _cache_path(url))


def fetch(url, accept=None, quiet_404=False):
    """GET a URL politely. Returns text. Raises Blocked (robots) or FetchError (HTTP/network)."""
    host = urllib.parse.urlsplit(url).netloc.lower()
    cached = _cache_read(url)
    if cached is not None:
        STATS['cache'] += 1
        if cached['status'] != 200:
            raise FetchError('HTTP %s (cached)' % cached['status'])
        return cached['body']
    if rate_key(host) in _backoff:
        raise FetchError('HTTP 429 earlier this run: pausing ' + rate_key(host))
    if not robots_ok(url):
        STATS['robots_blocked'] += 1
        _err(host, 'blocked by robots.txt: ' + url)
        raise Blocked(url)
    try:
        status, final, body = _raw_get(url, accept)
    except Exception as e:
        _err(host, '%s: %s' % (type(e).__name__, e))
        raise FetchError(str(e))
    text = body.decode('utf-8', 'replace')
    if status == 429:
        _backoff.add(rate_key(host)); _err(host, 'HTTP 429: pausing this site for the rest of the run')
        raise FetchError('HTTP 429')
    if status == 200 or status == 404 or status == 410:   # never cache temporary failures (429 / 5xx)
        _cache_write(url, {'status': status, 'final_url': final, 'body': text if status == 200 else ''})
    if status != 200:
        if not (quiet_404 and status == 404):
            _err(host, 'HTTP %s: %s' % (status, url))
        raise FetchError('HTTP %s' % status)
    return text


def fetch_json(url, quiet_404=False):
    text = fetch(url, accept='application/json', quiet_404=quiet_404)
    try:
        return json.loads(text)
    except ValueError:
        raise FetchError('not JSON: ' + url)


def api_request(url, data=None, headers=None, cache_key=None):
    """Call an official, authenticated API (Eventbrite / Meetup). Rate-limited and cached like fetch();
    robots.txt is not consulted because these are documented API endpoints, not crawled pages.
    Tokens are sent in headers only and are never written to the cache."""
    key = cache_key or (url + '|' + (hashlib.sha1(data).hexdigest() if data else ''))
    cached = _cache_read(key)
    if cached is not None:
        STATS['cache'] += 1
        if cached['status'] != 200:
            raise FetchError('HTTP %s (cached)' % cached['status'])
        return json.loads(cached['body'])
    host = urllib.parse.urlsplit(url).netloc.lower()
    lock = _host_lock(rate_key(host))
    with lock:
        wait = _host_last.get(rate_key(host), 0) + MIN_INTERVAL - time.time()
        if wait > 0:
            time.sleep(wait)
        h = {'User-Agent': USER_AGENT, 'Accept': 'application/json'}
        h.update(headers or {})
        req = urllib.request.Request(url, data=data, headers=h, method='POST' if data else 'GET')
        try:
            STATS['network'] += 1
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                status, body = r.status, r.read().decode('utf-8', 'replace')
        except urllib.error.HTTPError as e:
            status, body = e.code, ''
        except Exception as e:
            _err(host, '%s: %s' % (type(e).__name__, e))
            raise FetchError(str(e))
        finally:
            _host_last[rate_key(host)] = time.time()
    _cache_write(key, {'status': status, 'body': body if status == 200 else ''})
    if status != 200:
        _err(host, 'HTTP %s: %s' % (status, url))
        raise FetchError('HTTP %s' % status)
    return json.loads(body)
