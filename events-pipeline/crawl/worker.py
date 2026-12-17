"""Crawl4AI async worker (Dec 17, 2026): reads every active entry of sources.json and returns canonical events.

One headless Chromium (local Playwright) for the run. Polite: robots.txt is checked by Crawl4AI (check_robots_txt),
the bot names itself (CaravanEventsBot), and requests to the same host are spaced (4 s Eventbrite, 2 s Meetup,
1.5 s Luma, 1 s elsewhere). A host that answers 429 is skipped for the rest of the run.
"""
import asyncio
import hashlib
import json
import os
import re
import sys
import time
from urllib.parse import urlsplit, urljoin

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)

import http_client as H  # noqa: E402
from sources import ical  # noqa: E402
from crawl import canonical as C, extract as X  # noqa: E402

SPACING = {'eventbrite.com': 4.0, 'meetup.com': 2.0, 'lu.ma': 1.5, 'luma.com': 1.5}
LLM_MODEL = os.environ.get('CRAWL_LLM', 'ollama/qwen2.5:3b')
LLM_BASE = os.environ.get('OLLAMA_URL', 'http://localhost:11434')
LLM_CHARS = 12000          # page text the local model reads at most (cleaned markdown, never raw HTML)
LLM_INSTRUCTION = (
    'List the upcoming events on this page. Use ONLY what the page says; never invent or guess. '
    'For each event give: title (exactly as written), start_time (ISO 8601, e.g. 2026-12-18T18:00:00; skip events with no time), '
    'end_time (or null), venue_name (or null), address (or null), price ("Free", the price as written, or null), '
    'url (the event\'s own link from the page, or null), description (one or two sentences from the page), '
    'online (true only if the page says it is online). Return a JSON array.')
LLM_SCHEMA = {'type': 'object', 'properties': {k: {'type': ['string', 'null']} for k in
              ('title', 'start_time', 'end_time', 'venue_name', 'address', 'price', 'url', 'description')} | {'online': {'type': ['boolean', 'null']}},
              'required': ['title', 'start_time']}


def _host(u):
    h = urlsplit(u).netloc.lower()
    return h[4:] if h.startswith('www.') else h


class Pacer:
    def __init__(self):
        self.locks, self.last, self.blocked = {}, {}, set()

    async def wait(self, url):
        h = _host(url)
        lock = self.locks.setdefault(h, asyncio.Lock())
        await lock.acquire()
        gap = next((v for k, v in SPACING.items() if h.endswith(k)), 1.0)
        dt = time.monotonic() - self.last.get(h, 0)
        if dt < gap:
            await asyncio.sleep(gap - dt)
        return lock

    def done(self, url, lock):
        self.last[_host(url)] = time.monotonic()
        lock.release()


class Worker:
    def __init__(self, log=print, llm=True):
        self.log, self.use_llm = log, llm
        self.pacer = Pacer()
        self.crawler = None
        self.stats = {'pages': 0, 'robots_blocked': 0, 'failed': 0, 'json_ld': 0, 'ics': 0, 'css': 0, 'llm_kept': 0, 'llm_dropped': 0, 'llm_cached': 0}

    async def __aenter__(self):
        from crawl4ai import AsyncWebCrawler, BrowserConfig
        cfg = BrowserConfig(headless=True, user_agent=H.USER_AGENT, verbose=False)
        self.crawler = AsyncWebCrawler(config=cfg)
        await self.crawler.__aenter__()
        return self

    async def __aexit__(self, *a):
        await self.crawler.__aexit__(*a)

    async def page(self, url, strategy=None, wait_for=None, scroll=False, delay=1.5):
        """One crawl: -> CrawlResult or None. Robots, pacing and 429s handled here."""
        from crawl4ai import CrawlerRunConfig, CacheMode, DefaultMarkdownGenerator, PruningContentFilterLXML as PruningContentFilter
        h = _host(url)
        if h in self.pacer.blocked:
            return None
        lock = await self.pacer.wait(url)
        try:
            cfg = CrawlerRunConfig(cache_mode=CacheMode.ENABLED, check_robots_txt=True, extraction_strategy=strategy,
                                   wait_until='domcontentloaded', page_timeout=60000, delay_before_return_html=delay,
                                   wait_for=wait_for, scan_full_page=scroll, verbose=False,
                                   # fit_markdown = the page without menus/footers: what the local model reads
                                   markdown_generator=DefaultMarkdownGenerator(content_filter=PruningContentFilter(threshold=0.4)))
            r = await self.crawler.arun(url, config=cfg)
        except Exception as e:      # noqa: BLE001 (one bad page never stops the run)
            self.stats['failed'] += 1
            self.log('  ! %s: %s' % (url, str(e)[:160]))
            return None
        finally:
            self.pacer.done(url, lock)
        self.stats['pages'] += 1
        code = getattr(r, 'status_code', None)
        if code == 429:
            self.pacer.blocked.add(h)
            self.log('  ! %s said 429: skipping it for the rest of this run' % h)
            return None
        if not r.success:
            msg = str(getattr(r, 'error_message', '') or '')
            if 'robots' in msg.lower():
                self.stats['robots_blocked'] += 1
            else:
                self.stats['failed'] += 1
            self.log('  ! %s: %s' % (url, (msg or 'HTTP %s' % code)[:160]))
            return None
        return r

    @staticmethod
    def _links(r):
        links = getattr(r, 'links', None) or {}
        return [l.get('href') for k in ('internal', 'external') for l in links.get(k, []) if isinstance(l, dict) and l.get('href')]

    @staticmethod
    def _text(r):
        md = getattr(r, 'markdown', None)
        if md is None:
            return ''
        return getattr(md, 'fit_markdown', None) or getattr(md, 'raw_markdown', None) or str(md)

    async def source(self, src):
        """Events from one sources.json entry. -> (events, note)."""
        url, tz = src['url'], src.get('tz', C.DEFAULT_TZ)
        platform = src.get('platform') or C.platform_of(url)
        if src.get('kind') == 'ics' or platform == 'ics':
            text = await asyncio.to_thread(H.fetch, url)                # robots + cache + pacing in http_client
            if not text or 'BEGIN:VCALENDAR' not in text:
                return [], 'no calendar data'
            evs = X.from_ical(ical.parse(text, tz), url, tz)
            self.stats['ics'] += len(evs)
            return evs, 'ics'

        strategy = None
        if src.get('css_schema'):
            from crawl4ai import JsonCssExtractionStrategy
            with open(os.path.join(HERE, 'crawl', 'schemas', src['css_schema']), encoding='utf-8') as f:
                strategy = JsonCssExtractionStrategy(json.load(f))
        r = await self.page(url, strategy, src.get('wait_for'), src.get('scroll', False), src.get('delay', 1.5))
        if r is None:
            return [], 'page not read'
        events, how = [], []
        nodes, follow = X.json_ld_nodes(r.html or '')
        timeless = [n.get('url') for n in nodes if X.date_only(n) and isinstance(n.get('url'), str)]
        for n in nodes:
            e = X.from_json_ld(n, url, platform, tz)
            if e:
                events.append(e)
        if nodes:
            how.append('json-ld %d' % len(events))
            self.stats['json_ld'] += len(events)

        if strategy and r.extracted_content:
            try:
                rows = json.loads(r.extracted_content)
            except ValueError:
                rows = []
            css = [X.from_row(x, url, self._text(r), self._links(r), platform, tz, strict=False) for x in rows]
            css = [e for e in css if e]
            events += css
            self.stats['css'] += len(css)
            how.append('css %d' % len(css))

        # Luma (Dec 17, 2026): the city page names only its featured events; their community calendars list more.
        # Event pages found in the app state (Georgia only) are opened like any followed page.
        known = []
        if platform == 'luma':
            known, cals = X.luma_links(r.html or '')
            for cal in cals[:src.get('calendars', 12)]:
                cr = await self.page(cal)
                if cr is not None:
                    known += X.luma_links(cr.html or '')[0]
            known = list(dict.fromkeys(known))
            how.append('luma calendars %d' % min(len(cals), src.get('calendars', 12)))

        # Listing pages whose items carry no event data: open each event page (JSON-LD there), up to `follow.max`.
        fl = src.get('follow')
        if timeless:                                       # open only the event pages the listing named
            follow = timeless + (follow if fl else [])
            fl = fl or {'pattern': '^https://', 'max': 30}
        if fl:
            rx = re.compile(fl['pattern'])
            seen_urls = {C.canonical_url(e['registration_url']) for e in events}
            cand = []
            for h in known + follow + self._links(r):
                h = urljoin(url, h)
                k = C.canonical_url(h)
                if (h in known or rx.search(h)) and k not in seen_urls and k not in {C.canonical_url(c) for c in cand}:
                    cand.append(h)
            got = 0
            for h in cand[:fl.get('max', 15)]:
                pr = await self.page(h)
                if pr is None:
                    continue
                for n in X.json_ld_nodes(pr.html or '')[0]:
                    e = X.from_json_ld(n, h, platform, tz)
                    if e:
                        events.append(e)
                        got += 1
            self.stats['json_ld'] += got
            how.append('followed %d/%d' % (got, min(len(cand), fl.get('max', 15))))

        if not events and src.get('llm', True) and self.use_llm:
            kept, dropped = await self.llm(url, r, platform, tz)
            events += kept
            how.append('llm %d kept, %d dropped' % (len(kept), dropped))
        return events, ', '.join(how) or 'nothing found'

    @staticmethod
    def _model_text(r):
        """Cleaned page text for the model: fit markdown, minus lines that are only links or images (menus)."""
        md = getattr(r, 'markdown', None)
        t = (getattr(md, 'fit_markdown', None) or '') if md else ''
        if len(t) < 400 and md is not None:
            t = getattr(md, 'raw_markdown', None) or str(md)
        keep = []
        for line in t.splitlines():
            bare = re.sub(r'!?\[[^\]]*\]\([^)]*\)', '', line).strip(' *-#|')
            if len(bare) >= 3:
                keep.append(re.sub(r'\]\((?:https?://[^)]+)\)', ']', line) if len(line) > 160 else line)
        return '\n'.join(keep)

    async def llm(self, url, r, platform, tz):
        """Local model fallback (Crawl4AI LLMExtractionStrategy + Ollama) on the cleaned page text, in chunks.
        Every row is then checked against the page (extract.from_row strict): title and date on the page, price and link
        only when the page shows them."""
        from crawl4ai import LLMExtractionStrategy, LLMConfig
        text = self._model_text(r)[:LLM_CHARS]
        if len(text) < 200:
            return [], 0
        strat = LLMExtractionStrategy(llm_config=LLMConfig(provider=LLM_MODEL, base_url=LLM_BASE), schema=LLM_SCHEMA,
                                      extraction_type='schema', instruction=LLM_INSTRUCTION, input_format='markdown',
                                      apply_chunking=False, extra_args={'temperature': 0, 'max_tokens': 1800}, verbose=False)
        chunks = [text[i:i + 6000] for i in range(0, len(text), 6000)][:2]        # about 3 min a page on this Mac
        rows = []
        for c in chunks:
            key = hashlib.sha256((LLM_MODEL + '\n' + LLM_INSTRUCTION + '\n' + c).encode()).hexdigest()
            if key in _MODEL_CACHE:                        # same page text as a previous run: reuse, no model call
                self.stats['llm_cached'] += 1
                rows += _MODEL_CACHE[key]['rows']
                continue
            try:
                got = await asyncio.to_thread(strat.run, url, [c])
            except Exception as e:   # noqa: BLE001
                self.log('  ! local model failed on %s: %s' % (url, str(e)[:160]))
                continue
            got = [x for x in got or [] if isinstance(x, dict) and not x.get('error')]
            _MODEL_CACHE[key] = {'rows': got, 'at': time.strftime('%Y-%m-%d')}
            _save_model_cache()
            rows += got
        page_text = self._text(r) + '\n' + text
        kept = [e for e in (X.from_row(x, url, page_text, self._links(r), platform, tz, strict=True) for x in rows) if e]
        self.stats['llm_kept'] += len(kept)
        self.stats['llm_dropped'] += len(rows) - len(kept)
        return kept, len(rows) - len(kept)


# Dec 17, 2026: the local model takes minutes per page, so its raw rows are kept per exact chunk of page text. A page
# that hasn't changed costs nothing on the next run; the rows are still checked against the page every time
# (extract.from_row strict). Entries unused for 30 days are dropped.
MODEL_CACHE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'out', 'model-cache.json')


def _load_model_cache():
    try:
        with open(MODEL_CACHE, encoding='utf-8') as f:
            d = json.load(f)
    except (OSError, ValueError):
        return {}
    cut = time.strftime('%Y-%m-%d', time.localtime(time.time() - 30 * 86400))
    return {k: v for k, v in d.items() if v.get('at', '') >= cut}


def _save_model_cache():
    os.makedirs(os.path.dirname(MODEL_CACHE), exist_ok=True)
    tmp = MODEL_CACHE + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(_MODEL_CACHE, f)
    os.replace(tmp, MODEL_CACHE)


_MODEL_CACHE = _load_model_cache()


async def run(sources, log=print, llm=True, only=None):
    """-> list of (source entry, events, note)."""
    out = []
    async with Worker(log, llm) as w:
        sem = asyncio.Semaphore(3)

        async def one(s):
            async with sem:
                t0 = time.time()
                evs, note = await w.source(s)
                evs = X.upcoming(evs)
                log('%-40s %4d upcoming  (%s, %.0fs)' % (s['id'], len(evs), note, time.time() - t0))
                out.append((s, evs, note))
        await asyncio.gather(*(one(s) for s in sources if s.get('active', True) and (not only or s['id'] in only)))
        stats = dict(w.stats)
    return out, stats
