import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth', () => ({ accessToken: async () => null, getSession: () => null }));
import { SearchError, universalSearchStream } from '@/lib/search';

const sseBody = (blocks: string[]) => new ReadableStream<Uint8Array>({
  start(c) { const enc = new TextEncoder(); for (const b of blocks) c.enqueue(enc.encode(b)); c.close(); },
});
const ev = (e: string, d: unknown) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`;

afterEach(() => vi.unstubAllGlobals());

describe('universalSearchStream', () => {
  it('passes the answer along as it arrives, even split across chunks, then returns the final result', async () => {
    const all = ev('text', { t: 'Bring a' }) + ev('text', { t: 'Bring a jacket.' }) + ev('done', { query: 'q', general: { status: 'answered', answer: 'Bring a jacket.' } });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(sseBody([all.slice(0, 17), all.slice(17, 60), all.slice(60)]), { headers: { 'content-type': 'text/event-stream' } })));
    const seen: string[] = [];
    const r = await universalSearchStream('pack for winter', null, [], { onText: t => seen.push(t) });
    expect(seen).toEqual(['Bring a', 'Bring a jacket.']);
    expect((r as { general: { answer: string } }).general.answer).toBe('Bring a jacket.');
  });
  it('turns an error event into a SearchError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(sseBody([ev('error', { error: 'limited', status: 429 })]), { headers: { 'content-type': 'text/event-stream' } })));
    await expect(universalSearchStream('x', null, [])).rejects.toEqual(new SearchError(429, 'limited'));
  });
  it('uses the plain request when the service has no streaming route', async () => {
    const f = vi.fn(async (u: string) => u.endsWith('/api/search/stream') ? new Response('{"error":"not_found"}', { status: 404 }) : Response.json({ query: 'q', categories: ['general'] }));
    vi.stubGlobal('fetch', f);
    const r = await universalSearchStream('x', null, []);
    expect(r.query).toBe('q');
    expect(f.mock.calls.map(c => String(c[0]).replace(/^.*\/api/, '/api'))).toEqual(['/api/search/stream', '/api/search']);
  });
});
