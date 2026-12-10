// Caravan agent: contract, endpoint and shared client (Nov 29, 2026). Run: npm test (in preview-site/)
import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'node:module';
import { cleanMessages, cleanRoute, cleanTools, GUEST_TOOLS, HttpError, sseFrame, TOOL_NAMES } from '../src/agent/contract';
import { finalReply, handleCaravanAgent, type StepFn } from '../src/routes/caravanAgent';
const client = createRequire(import.meta.url)('../../prototype-v2/agent/agent-client.js');

const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', ANTHROPIC_API_KEY: 'k' };
const URL0 = 'https://caravan.test/api/caravan-agent';
const tools = [{ name: 'find_events', description: 'd', input_schema: { type: 'object', properties: {} } }, { name: 'send_message', description: 'd', input_schema: { type: 'object' } }, { name: 'rm_rf', description: 'x', input_schema: {} }];
const body = (o: Record<string, unknown> = {}) => JSON.stringify({ platform: 'mobile', route: '#home', context: 'ctx', messages: [{ role: 'user', content: 'hi' }], tools, user_text: 'hi', ...o });
let ip = 0;
const post = (b: string, h: Record<string, string> = {}) => new Request(URL0 + '/run', { method: 'POST', body: b, headers: { 'cf-connecting-ip': '10.0.0.' + (++ip), ...h } });
async function events(r: Response) { const t = await r.text(); return client.createParser()(t) as { event: string; data: any }[]; }
const textStep = (txt: string, seen?: { tools?: string[]; context?: string }): StepFn => async a => { if (seen) { seen.tools = a.tools.map(t => t.name); seen.context = a.context; } a.onText(txt.slice(0, 5)); a.onText(txt.slice(5)); return { content: [{ type: 'text', text: txt }], stop_reason: 'end_turn', model: 'm' }; };

describe('contract', () => {
  it('keeps one allow-list and filters unknown tools', () => {
    expect(TOOL_NAMES.size).toBe(46);   // Dec 10, 2026 (Pass 274): + 5 handoff tools (Pass 270) + 7 agent-memory tools; Dec 2, 2026: + propose_task, checklist, saved places, directions
    expect(cleanTools(tools).map(t => t.name)).toEqual(['find_events', 'send_message']);
    expect(cleanTools(tools, GUEST_TOOLS).map(t => t.name)).toEqual(['find_events']);
  });
  it('rejects system messages and bad content', () => {
    expect(() => cleanMessages([{ role: 'system', content: 'x' }])).toThrow(HttpError);
    expect(() => cleanMessages([{ role: 'user', content: [{ nope: 1 }] }])).toThrow(HttpError);
    expect(() => cleanMessages([])).toThrow(HttpError);
  });
  it('normalizes routes and frames SSE on one data line', () => {
    expect(cleanRoute('#/events/123?x')).toBe('events');
    expect(cleanRoute('<script>')).toBe('script');
    expect(sseFrame('text.delta', { text: 'a\nb' }, 3)).toBe('id: 3\nevent: text.delta\ndata: {"text":"a\\nb"}\n\n');
  });
  it('reads the final reply', () => { expect(finalReply('{"reply":"Hi","show":["e1"]}')).toEqual({ reply: 'Hi', show: ['e1'] }); expect(finalReply('plain').reply).toBe('plain'); });
});

describe('endpoint', () => {
  it('reports availability and tool lists', async () => {
    const j = await (await handleCaravanAgent(new Request(URL0), ENV, new URL(URL0))).json() as any;
    expect(j.enabled).toBe(true); expect(j.tools.read).toContain('find_events');
  });
  it('is off without the API key and refuses other sites', async () => {
    expect((await handleCaravanAgent(post(body()), { ...ENV, ANTHROPIC_API_KEY: undefined }, new URL(URL0 + '/run'))).status).toBe(503);
    expect((await handleCaravanAgent(post(body(), { origin: 'https://evil.test' }), ENV, new URL(URL0 + '/run'), { step: textStep('x') })).status).toBe(403);
  });
  it('validates input', async () => {
    expect((await handleCaravanAgent(post('{bad'), ENV, new URL(URL0 + '/run'))).status).toBe(400);
    expect((await handleCaravanAgent(post(body({ messages: [{ role: 'system', content: 'x' }] })), ENV, new URL(URL0 + '/run'))).status).toBe(400);
  });
  it('streams a guest answer with read-only tools and the device in context', async () => {
    const seen: { tools?: string[]; context?: string } = {};
    const r = await handleCaravanAgent(post(body()), ENV, new URL(URL0 + '/run'), { step: textStep('{"reply":"Hello there","show":[]}', seen) });
    expect(r.headers.get('content-type')).toContain('text/event-stream');
    const ev = await events(r);
    expect(ev.map(e => e.event)).toEqual(['run.started', 'text.delta', 'text.delta', 'step.done', 'run.ended']);
    expect(ev[4].data.status).toBe('done');
    expect(seen.tools).toEqual(['find_events']);
    expect(seen.context).toContain('[device: mobile; page: #home; signed_in: false]');
  });
  it('hands tool calls to the client', async () => {
    const step: StepFn = async () => ({ content: [{ type: 'tool_use', id: 't1', name: 'find_events', input: { q: 'diwali' } }], stop_reason: 'tool_use', model: 'm' });
    const ev = await events(await handleCaravanAgent(post(body()), ENV, new URL(URL0 + '/run'), { step }));
    expect(ev.find(e => e.event === 'tool.call')!.data).toEqual({ id: 't1', name: 'find_events', input: { q: 'diwali' } });
    expect(ev.at(-1)!.data.status).toBe('awaiting_tools');
  });
  it('reports upstream failures as retryable errors', async () => {
    const ev = await events(await handleCaravanAgent(post(body()), ENV, new URL(URL0 + '/run'), { step: async () => { throw new Error('boom'); } }));
    expect(ev.at(-1)).toMatchObject({ event: 'error', data: { code: 'server_error', retryable: true } });
  });
  it('rate-limits a burst from one visitor', async () => {
    let last = 0; const h = { 'cf-connecting-ip': '10.9.9.9' };
    for (let i = 0; i < 21; i++) last = (await handleCaravanAgent(new Request(URL0 + '/run', { method: 'POST', body: body(), headers: h }), ENV, new URL(URL0 + '/run'), { step: textStep('{"reply":"ok","show":[]}') })).status;
    expect(last).toBe(429);
  });

  describe('signed in', () => {
    let calls: { url: string; method: string; body?: any }[] = [];
    const sb: typeof fetch = async (input, init) => {
      const url = String(input), method = init?.method || 'GET'; calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const auth = String((init?.headers as any)?.authorization || '');
      if (url.endsWith('/auth/v1/user')) return auth === 'Bearer good' ? Response.json({ id: 'u1' }) : new Response('{}', { status: 401 });
      if (url.includes('/agent_threads') && method === 'POST') return Response.json([{ id: '11111111-2222-3333-4444-555555555555' }], { status: 201 });
      if (url.includes('/agent_messages') && method === 'POST') return Response.json([{ seq: 42 }], { status: 201 });
      if (url.includes('/agent_messages?select=seq&role=eq.user')) return new Response('[]', { headers: { 'content-range': '0-0/3' } });
      if (url.includes('/agent_threads?select=')) return Response.json([{ id: 't', title: 'x' }]);
      return new Response(null, { status: 204 });
    };
    beforeEach(() => { calls = []; });
    it('stores the turn and the reply in a new thread (words only, never tool payloads)', async () => {
      const r = await handleCaravanAgent(post(body(), { authorization: 'Bearer good' }), ENV, new URL(URL0 + '/run'), { fetch: sb, step: textStep('{"reply":"Saved","show":[]}') });
      const ev = await events(r);
      expect(r.headers.get('x-caravan-thread')).toBe('11111111-2222-3333-4444-555555555555');
      expect(ev.at(-1)!.data).toMatchObject({ status: 'done', seq: 42 });
      const inserts = calls.filter(c => c.url.includes('/agent_messages') && c.method === 'POST').map(c => c.body);
      expect(inserts).toEqual([{ thread_id: '11111111-2222-3333-4444-555555555555', role: 'user', body: { text: 'hi', route: 'home', platform: 'mobile' } },
        { thread_id: '11111111-2222-3333-4444-555555555555', role: 'assistant', body: { text: 'Saved', show: [] } }]);
    });
    it('still answers when history storage is down', async () => {
      const down: typeof fetch = async (input, init) => String(input).endsWith('/auth/v1/user') ? Response.json({ id: 'u1' }) : new Response('{"message":"relation does not exist"}', { status: 404 });
      const ev = await events(await handleCaravanAgent(post(body(), { authorization: 'Bearer good' }), ENV, new URL(URL0 + '/run'), { fetch: down, step: textStep('{"reply":"Still here","show":[]}') }));
      expect(ev.at(-1)!.data.status).toBe('done');
    });
    it('asks the client to refresh an expired session', async () => {
      expect((await handleCaravanAgent(post(body(), { authorization: 'Bearer old' }), ENV, new URL(URL0 + '/run'), { fetch: sb })).status).toBe(401);
    });
    it('lists threads only for signed-in members', async () => {
      expect((await handleCaravanAgent(new Request(URL0 + '/threads'), ENV, new URL(URL0 + '/threads'), { fetch: sb })).status).toBe(401);
      const r = await handleCaravanAgent(new Request(URL0 + '/threads', { headers: { authorization: 'Bearer good' } }), ENV, new URL(URL0 + '/threads'), { fetch: sb });
      expect(((await r.json()) as any).threads).toHaveLength(1);
    });
  });
});

describe('shared client (agent-client.js)', () => {
  it('parses frames split across chunks and skips pings', () => {
    const f = client.createParser();
    expect(f('id: 1\nevent: text.del')).toEqual([]);
    expect(f('ta\ndata: {"text":"a"}\n\n: ping\n\n')).toEqual([{ id: 1, event: 'text.delta', data: { text: 'a' } }]);
  });
  it('shows the reply while the JSON is still streaming', () => { expect(client.partialReply('{"reply":"Hel')).toBe('Hel'); expect(client.partialReply('{"reply":"a\\nb","sh')).toBe('a\nb'); });
  it('runs the tool loop against the endpoint and retries a dropped stream without duplicating the turn', async () => {
    const sent: any[] = []; let n = 0;
    const step: StepFn = async a => {
      n++;
      if (n === 1) return { content: [{ type: 'tool_use', id: 't1', name: 'find_events', input: {} }], stop_reason: 'tool_use', model: 'm' };
      return { content: [{ type: 'text', text: '{"reply":"Found 2","show":["e1"]}' }], stop_reason: 'end_turn', model: 'm' };
    };
    let dropped = false;
    const f: typeof fetch = async (input, init) => {
      const req = new Request(String(input).startsWith('http') ? String(input) : 'https://caravan.test' + input, init as RequestInit);
      const b = JSON.parse(await req.clone().text()); sent.push(b);
      if (b.run_id && !dropped) { dropped = true; return new Response('id: 1\nevent: run.started\ndata: {"run_id":"' + b.run_id + '","thread_id":null,"step":2,"model":"m"}\n\n', { headers: { 'content-type': 'text/event-stream' } }); }   // cut off mid-run
      return handleCaravanAgent(req, ENV, new URL(req.url), { step });
    };
    const ag = client.create({ api: '/api/caravan-agent', fetch: f });
    const toolLog: string[] = [];
    const r = await ag.runTurn({ userText: 'diwali?', tools, platform: 'web', execute: async () => [{ ref: 'e1' }], onTool: (t: any) => toolLog.push(t.status) });
    expect(r.reply).toBe('Found 2'); expect(r.show).toEqual(['e1']);
    expect(toolLog).toEqual(['running', 'done']);
    expect(sent.filter(b => b.user_text).length).toBe(1);             // the member's words were sent once
    expect(sent.at(-1).messages.at(-1).content[0].type).toBe('tool_result');
  });
  it('stops when aborted', async () => {
    const ctl = new AbortController(); ctl.abort();
    const ag = client.create({ fetch: (async () => { throw Object.assign(new Error('aborted'), { name: 'AbortError' }); }) as any });
    await expect(ag.runTurn({ userText: 'x', execute: async () => 1, signal: ctl.signal })).rejects.toMatchObject({ code: 'cancelled' });
  });
});
