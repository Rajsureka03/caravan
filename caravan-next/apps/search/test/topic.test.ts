import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from '../src/index';

const msg = (text: string) => Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } });
const EV = JSON.parse(readFileSync(join(__dirname, '../../web/out-search/_data/events.json'), 'utf8'));
const env = (over: Partial<Env> = {}): Env => ({
  ASSETS: { fetch: async (r: Request | string) => { const p = new URL(typeof r === 'string' ? r : r.url).pathname; return p === '/_data/events.json' ? Response.json(EV) : Response.json([]); } },
  SUPABASE_URL: 'https://sb.example', SUPABASE_ANON: 'anon', ...over,
});
const post = (body: unknown) => new Request('https://search.example/api/topic', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
afterEach(() => vi.unstubAllGlobals());

describe('/api/topic', () => {
  it('asks Claude with structured output and the messages as data', async () => {
    const seen: any[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_u: any, init?: RequestInit) => { seen.push(JSON.parse(String(init?.body))); return msg('{"related":false,"topic":"housing","confidence":"high"}'); }));
    const r = await worker.fetch(post({ prev: ['What is the f1 visa'], q: 'Find me an apartment' }), env({ ANTHROPIC_API_KEY: 'k' }));
    expect(await r.json()).toEqual({ related: false, topic: 'housing', confidence: 'high', via: 'claude' });
    expect(seen[0].output_config.format.type).toBe('json_schema');
    expect(seen[0].messages[0].content).toContain('<new>Find me an apartment</new>');
    expect(seen[0].tools).toBeUndefined();
  });
  it('answers 503 when Claude fails (e.g. out of credit) so the app decides itself', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low' } }, { status: 400 })));
    expect((await worker.fetch(post({ prev: ['a'], q: 'b' }), env({ ANTHROPIC_API_KEY: 'k' }))).status).toBe(503);
    expect((await worker.fetch(post({ prev: ['a'], q: 'b' }), env())).status).toBe(503);
  });
  it('rejects empty requests', async () => {
    expect((await worker.fetch(post({ q: 'b' }), env({ ANTHROPIC_API_KEY: 'k' }))).status).toBe(400);
  });
});
