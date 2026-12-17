import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deepTargets, retrieve } from '../src/retrieve';
import { generalAnswer, immigrationAnswer } from '../src/ai';
import { immigrationDomains, GOV_DOMAINS } from '../src/allowlist';
import worker, { type Env } from '../src/index';

type Any = Record<string, any>;
const LONG = 'Official guidance text. '.repeat(10);
const tav = (results: Any[], answer = 'Tavily summary.') => Response.json({ query: 'q', answer, results });
const msg = (text: string) => Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } });

/** One fake internet: each service answers from `on`, official pages answer 200 to the source check. */
function net(on: Partial<Record<'tavily' | 'firecrawl' | 'exa' | 'anthropic', (body: Any) => Response>>) {
  const calls: { host: string; body: Any | null; headers: Headers }[] = [];
  const f = vi.fn(async (input: any, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.url, host = new URL(url).host;
    const raw = init?.body ?? (typeof input !== 'string' ? await input.clone().text() : null);
    const body = raw ? JSON.parse(String(raw)) : null;
    calls.push({ host, body, headers: new Headers(init?.headers ?? (typeof input !== 'string' ? input.headers : undefined)) });
    const k = host === 'api.tavily.com' ? 'tavily' : host === 'api.firecrawl.dev' ? 'firecrawl' : host === 'api.exa.ai' ? 'exa' : host === 'api.anthropic.com' ? 'anthropic' : null;
    if (k) { const h = on[k]; return h ? h(body) : new Response('no', { status: 500 }); }
    return new Response('ok', { status: 200 });   // official page reachable
  });
  return { f, calls };
}
afterEach(() => { vi.unstubAllGlobals(); });

describe('tiered retrieval', () => {
  const lock = immigrationDomains(null);
  it('skips every tier without keys, with no network calls', async () => {
    const { f } = net({});
    const r = await retrieve({}, 'What is the F-1 visa', { lockTo: lock, prefer: lock }, f as never);
    expect(r.tiers.map(t => t.state)).toEqual(['off', 'off', 'off']);
    expect(f).not.toHaveBeenCalled();
  });
  it('Tavily first (locked to official sites); Firecrawl reads the handbook PDF it found; Exa skipped when there is enough', async () => {
    const { f, calls } = net({
      tavily: () => tav([
        { url: 'https://www.uscis.gov/working-in-the-united-states/h-1b-specialty-occupations', title: 'H-1B', content: LONG, score: 0.9 },
        { url: 'https://www.dhs.gov/handbook/f1-students.pdf', title: 'F-1 student handbook', content: LONG, score: 0.8 },
        { url: 'https://random-blog.com/h1b', title: 'Blog', content: LONG, score: 0.95 },
      ]),
      firecrawl: b => Response.json({ success: true, data: { markdown: 'Full handbook. '.repeat(30), metadata: { title: 'F-1 handbook', url: b.url, sourceURL: b.url } } }),
      exa: () => Response.json({ results: [] }),
    });
    const r = await retrieve({ TAVILY_API_KEY: 't', FIRECRAWL_API_KEY: 'f', EXA_API_KEY: 'e' }, 'F-1 student handbook rules', { lockTo: lock, prefer: lock }, f as never);
    expect(r.tiers).toEqual([{ tier: 'tavily', state: 'ok' }, { tier: 'firecrawl', state: 'ok' }, { tier: 'exa', state: 'skipped' }]);
    expect(r.docs.map(d => d.url)).not.toContain('https://random-blog.com/h1b');
    expect(r.docs.find(d => d.url.endsWith('.pdf'))!.tier).toBe('firecrawl');
    const t = calls.find(c => c.host === 'api.tavily.com')!;
    expect(t.headers.get('authorization')).toBe('Bearer t');
    expect(t.body).toMatchObject({ search_depth: 'advanced', include_domains: lock });
    expect(calls.some(c => c.host === 'api.exa.ai')).toBe(false);
  });
  it('falls through to Exa when Tavily is rate-limited, still locked to official sites', async () => {
    const { f, calls } = net({
      tavily: () => new Response('slow down', { status: 429 }),
      exa: () => Response.json({ results: [{ url: 'https://studyinthestates.dhs.gov/students/f-1', title: 'F-1', text: LONG }, { url: 'https://reddit.com/r/f1', title: 'r', text: LONG }] }),
    });
    const r = await retrieve({ TAVILY_API_KEY: 't', EXA_API_KEY: 'e' }, 'what is f1', { lockTo: lock, prefer: lock }, f as never);
    expect(r.tiers).toEqual([{ tier: 'tavily', state: 'error' }, { tier: 'firecrawl', state: 'off' }, { tier: 'exa', state: 'ok' }]);
    expect(r.docs.map(d => d.url)).toEqual(['https://studyinthestates.dhs.gov/students/f-1']);
    expect(calls.find(c => c.host === 'api.exa.ai')!.headers.get('x-api-key')).toBe('e');
  });
  it('reads a link typed in the question in full, never one off the allowed sites', () => {
    expect(deepTargets('summarise https://isss.gatech.edu/handbook.pdf please', [], ['gatech.edu'])).toEqual(['https://isss.gatech.edu/handbook.pdf']);
    expect(deepTargets('read https://evil.com/x.pdf', [], ['gatech.edu'])).toEqual([]);
  });
});

describe('answers from retrieved pages', () => {
  it('H-1B: Tavily pages, written up by Claude from those pages only, official sources re-checked', async () => {
    const { f, calls } = net({
      tavily: () => tav([{ url: 'https://www.uscis.gov/working-in-the-united-states/h-1b-specialty-occupations', title: 'H-1B Specialty Occupations', content: LONG, score: 0.9 }]),
      anthropic: () => msg('QUESTION:\nWhat is the H-1B visa?\nSHORT ANSWER:\nA work visa for specialty occupations, sponsored by an employer.\nELIGIBILITY AND REQUIREMENTS:\n- Bachelor’s degree in a specific specialty\n- Employer files a petition\nIMPORTANT CONSIDERATIONS:\n- Annual cap and registration lottery; cap-exempt employers include universities\n- General information, not legal advice\nUNIVERSITY-SPECIFIC GUIDANCE:\n- Add your school to your profile to see its own guidance.\nUSED: 1'),
    });
    vi.stubGlobal('fetch', f);
    const a = await immigrationAnswer({ TAVILY_API_KEY: 't', ANTHROPIC_API_KEY: 'k' }, 'Find me information about h1b visa', null, immigrationDomains(null), [], f as never);
    expect(a).toMatchObject({ status: 'answered', via: 'tavily', shortAnswer: expect.stringMatching(/specialty occupations/) });
    expect(a.sources.map(s => s.host)).toEqual(['www.uscis.gov']);
    const sent = calls.find(c => c.host === 'api.anthropic.com')!.body!;
    expect(sent.tools).toBeUndefined();
    expect(sent.system).toMatch(/specialty occupation.*cap-exempt.*STEM OPT/s);
    expect(sent.messages[0].content).toMatch(/<page n="1" url="https:\/\/www.uscis.gov/);
  });
  it('without Claude, an immigration question still gets the official pages that cover it', async () => {
    const { f } = net({ tavily: () => tav([{ url: 'https://studyinthestates.dhs.gov/students', title: 'F-1 students', content: LONG, score: 0.9 }]) });
    const a = await immigrationAnswer({ TAVILY_API_KEY: 't' }, 'What is the f1 visa', null, immigrationDomains(null), [], f as never);
    expect(a).toMatchObject({ status: 'answered', via: 'tavily-answer', shortAnswer: 'Tavily summary.' });
    expect(a.sources[0]!.url).toBe('https://studyinthestates.dhs.gov/students');
  });
  it('admissions: the school’s own pages are preferred; Tavily’s summary is used when Claude is not set', async () => {
    const { f, calls } = net({ tavily: () => tav([{ url: 'https://admission.gatech.edu/first-year/apply', title: 'Apply', content: LONG, score: 0.9 }], 'Apply through the Common App with transcripts and test scores.') });
    const g = await generalAnswer({ TAVILY_API_KEY: 't' }, 'What do I need to apply to gatech', { name: 'Georgia Tech', domain: 'gatech.edu' }, [...GOV_DOMAINS, 'gatech.edu'], [], f as never);
    expect(g).toMatchObject({ status: 'answered', via: 'tavily-answer', answer: expect.stringMatching(/Common App/) });
    expect(g.sources[0]).toMatchObject({ host: 'admission.gatech.edu', official: true });
    expect(calls[0]!.body).toMatchObject({ include_domains_mode: 'prefer', include_domains: expect.arrayContaining(['gatech.edu']) });
  });
});

describe('when Claude is refused (e.g. out of API credit)', () => {
  const broke = () => Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }, { status: 400 });
  it('immigration shows the official pages found; the search still answers', async () => {
    const { f } = net({ tavily: () => tav([{ url: 'https://www.uscis.gov/o-1', title: 'O-1 visa', content: LONG, score: 0.9 }], ''), anthropic: broke });
    vi.stubGlobal('fetch', f);
    const a = await immigrationAnswer({ TAVILY_API_KEY: 't', ANTHROPIC_API_KEY: 'k' }, 'information about the o1 visa', null, immigrationDomains(null), [], f as never);
    expect(a.status).toBe('sources');
    expect(a.sources[0]!.url).toBe('https://www.uscis.gov/o-1');
  });
  it('immigration with nothing found and Claude refused is "unverified", not an error', async () => {
    const { f } = net({ tavily: () => tav([]), anthropic: broke });
    vi.stubGlobal('fetch', f);
    const a = await immigrationAnswer({ TAVILY_API_KEY: 't', ANTHROPIC_API_KEY: 'k' }, 'h1b visa', null, immigrationDomains(null), [], f as never);
    expect(a.status).toBe('unverified');
  });
  it('general uses the search service summary', async () => {
    const { f } = net({ tavily: () => tav([{ url: 'https://admission.gatech.edu/apply', title: 'Apply', content: LONG, score: 0.9 }], 'Apply with the Common App.'), anthropic: broke });
    vi.stubGlobal('fetch', f);
    const g = await generalAnswer({ TAVILY_API_KEY: 't', ANTHROPIC_API_KEY: 'k' }, 'What do I need to apply to gatech', null, ['gatech.edu'], [], f as never);
    expect(g).toMatchObject({ status: 'answered', via: 'tavily-answer' });
  });
});

describe('school nicknames from web addresses', () => {
  it('finds gatech, umich and utexas, but not a state or a plain word', async () => {
    const { parse } = await import('../src/criteria'); const { eduDomain } = await import('../src/allowlist');
    const S = JSON.parse(readFileSync(join(__dirname, '../../web/out-search/_data/schools.json'), 'utf8')).s;
    const school = (q: string) => parse(q, { now: new Date(), tzOffset: -300, schools: S, cityKeys: [], eduDomain } as never).hard.school?.domain ?? null;
    expect(school('What do I need to apply to gatech')).toBe('gatech.edu');
    expect(school('umich housing')).toBe('umich.edu');
    expect(school('utexas deadlines')).toBe('utexas.edu');
    expect(school('free desk near campus')).toBeNull();
    expect(school('what is the f1 visa')).toBeNull();
  });
});

describe('search API', () => {
  const EV = JSON.parse(readFileSync(join(__dirname, '../../web/out-search/_data/events.json'), 'utf8'));
  const SCHOOLS = JSON.parse(readFileSync(join(__dirname, '../../web/out-search/_data/schools.json'), 'utf8'));
  const env = (over: Partial<Env>): Env => ({
    ASSETS: { fetch: async (r: Request | string) => { const p = new URL(typeof r === 'string' ? r : r.url).pathname; return p === '/_data/events.json' ? Response.json(EV) : p === '/_data/schools.json' ? Response.json(SCHOOLS) : p === '/_data/events-removed.json' ? Response.json([]) : new Response('x') } },
    SUPABASE_URL: 'https://sb.example', SUPABASE_ANON: 'anon', ...over,
  });
  const post = (q: string) => new Request('https://search.example/api/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q }) });
  it('the three sample prompts get answers, not "off", with only a retrieval key set', async () => {
    const { f } = net({ tavily: b => tav([{ url: /gatech/i.test(b.query) ? 'https://admission.gatech.edu/apply' : 'https://www.uscis.gov/h-1b', title: 'Official', content: LONG, score: 0.9 }], 'Summary.') });
    vi.stubGlobal('fetch', f);
    const out: string[] = [];
    for (const q of ['Find me information about h1b visa', 'What is the f1 visa', 'What do I need to apply to gatech']) {
      const res = await worker.fetch(post(q), env({ TAVILY_API_KEY: 't' }));
      expect(res.status).toBe(200);
      const r = await res.json() as Any;
      out.push(`${q} → ${r.categories.join('+')}: ${r.immigration?.status ?? ''}${r.general?.status ?? ''}`);
      expect(r.immigration?.status ?? r.general?.status).not.toBe('off');
    }
    expect(out.join('\n')).not.toMatch(/off/);
  });
  it('reports which retrieval tiers are configured', async () => {
    const r = await (await worker.fetch(new Request('https://search.example/api/health'), env({ EXA_API_KEY: 'e' }))).json() as Any;
    expect(r.retrieval).toEqual({ tavily: false, firecrawl: false, exa: true });
  });
});

describe('answer text', () => {
  it('keeps link words but drops raw URLs (sources are listed separately)', async () => {
    const { noLinks } = await import('../src/ai');
    expect(noLinks('See [the OPT page](https://www.uscis.gov/opt) for details.')).toBe('See the OPT page for details.');
    expect(noLinks('Apply at https://admission.gatech.edu/apply.')).toBe('Apply at.');
    expect(noLinks('Read more (https://studyinthestates.dhs.gov/students) today.')).toBe('Read more today.');
  });
});

describe('streamed answers (Dec 16, 2026)', () => {
  const EV = JSON.parse(readFileSync(join(__dirname, '../../web/out-search/_data/events.json'), 'utf8'));
  const SCHOOLS = JSON.parse(readFileSync(join(__dirname, '../../web/out-search/_data/schools.json'), 'utf8'));
  const env = (over: Partial<Env>): Env => ({
    ASSETS: { fetch: async (r: Request | string) => { const p = new URL(typeof r === 'string' ? r : r.url).pathname; return p === '/_data/events.json' ? Response.json(EV) : p === '/_data/schools.json' ? Response.json(SCHOOLS) : p === '/_data/events-removed.json' ? Response.json([]) : new Response('x') } },
    SUPABASE_URL: 'https://sb.example', SUPABASE_ANON: 'anon', ...over,
  });
  // A Claude streaming reply in server-sent events, split into small pieces.
  const sse = (pieces: string[]) => {
    const ev = (t: string, d: Any) => `event: ${t}\ndata: ${JSON.stringify(d)}\n\n`;
    const body = ev('message_start', { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 0 } } })
      + ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })
      + pieces.map(p => ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: p } })).join('')
      + ev('content_block_stop', { type: 'content_block_stop', index: 0 })
      + ev('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 9 } })
      + ev('message_stop', { type: 'message_stop' });
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
  };
  const read = async (res: Response) => {
    const txt = await res.text();
    return txt.split('\n\n').filter(Boolean).map(b => ({ event: /event: (\w+)/.exec(b)![1]!, data: JSON.parse(/data: (.*)/.exec(b)![1]!) }));
  };
  it('sends the answer as it is written, never the USED line, then the same result as /api/search', async () => {
    const words = ['Bring a ', 'jacket: ', 'Atlanta winters ', 'get **cold** ', 'at night.', '\nUSED: 1'];
    const { f } = net({
      tavily: () => tav([{ url: 'https://weather.gov/atlanta', title: 'Atlanta climate', content: LONG, score: 0.9 }]),
      anthropic: b => b.stream ? sse(words) : msg(words.join('')),
    });
    vi.stubGlobal('fetch', f);
    const res = await worker.fetch(new Request('https://search.example/api/search/stream', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q: 'what should I pack for winter in atlanta' }) }), env({ TAVILY_API_KEY: 't', ANTHROPIC_API_KEY: 'k' }));
    expect(res.headers.get('content-type')).toMatch(/text\/event-stream/);
    const evs = await read(res);
    const done = evs.find(e => e.event === 'done')!;
    expect(done.data.general.status).toBe('answered');
    expect(done.data.general.answer).toBe('- Bring a jacket: Atlanta winters get cold at night.');
    for (const e of evs.filter(e => e.event === 'text')) { expect(e.data.t).not.toMatch(/USED|\*\*/); expect(done.data.general.answer.startsWith(e.data.t.trim()) || e.data.t.length < 8).toBe(true); }
  });
  it('reports a bad request as an error event', async () => {
    const res = await worker.fetch(new Request('https://search.example/api/search/stream', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q: '  ' }) }), env({}));
    expect(await read(res)).toEqual([{ event: 'error', data: { error: 'empty', status: 400 } }]);
  });
});
