import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import worker from '../src/index';

/**
 * Crawl4AI verification, API step (Dec 17, 2026; run by events-pipeline/verify_scrape.py): the Worker's GET /api/events,
 * fed the real prototype-v2/events.json, returns at least 5 upcoming Metro Atlanta events that came from the crawler
 * (ids "cx-…"), each with a start time and an https link to register. Skipped when the files aren't on this machine.
 */
const ROOT = join(__dirname, '../../../../prototype-v2');
const ok = existsSync(join(ROOT, 'events.json')) && readFileSync(join(ROOT, 'events.json'), 'utf8').includes('"cx-');
describe.skipIf(!ok)('crawled events through /api/events', () => {
  it('Atlanta: at least 5 real upcoming crawled events', async () => {
    const EV = JSON.parse(readFileSync(join(ROOT, 'events.json'), 'utf8'));
    const SCHOOLS = JSON.parse(readFileSync(join(ROOT, 'schools.json'), 'utf8'));
    const files: Record<string, unknown> = { '/_data/events.json': EV, '/_data/schools.json': SCHOOLS, '/_data/events-removed.json': [] };
    const env = { ASSETS: { fetch: async (r: Request | string) => { const p = new URL(typeof r === 'string' ? r : r.url).pathname; return p in files ? Response.json(files[p]) : new Response('x', { status: 404 }); } },
      SUPABASE_URL: 'https://sb.example', SUPABASE_ANON: 'anon' } as never;
    const ids = new Set<string>(), hits: { id: string; start: string; url: string | null; title: string }[] = [];
    for (const q of ['events in Atlanta', 'tech events in Atlanta', 'free events in Atlanta']) {
      const res = await worker.fetch(new Request('https://search.example/api/events?q=' + encodeURIComponent(q)), env);
      expect(res.status).toBe(200);
      const body = await res.json() as { exact: { id: string; start: string; url: string | null; title: string }[] };
      for (const h of body.exact) if (h.id.startsWith('cx-') && !ids.has(h.id)) { ids.add(h.id); hits.push(h); }
    }
    const now = Date.now();
    const good = hits.filter(h => Date.parse(h.start) > now - 3_600_000 && /^https:\/\//.test(h.url ?? ''));
    console.log(`crawled events returned by /api/events: ${good.length}\n` + good.slice(0, 8).map(h => `  ${h.start}  ${h.title}`).join('\n'));
    expect(good.length).toBeGreaterThanOrEqual(5);
    expect(new Set(good.map(h => h.title.toLowerCase() + h.start)).size).toBe(good.length);   // no duplicate cards
  });
});
