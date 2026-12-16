import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { checkRedirects, eduDomain, GOV_DOMAINS, httpsHost, immigrationDomains, onDomains, validateSources } from '../src/allowlist';
import { classify, dateWindow, describe as describeHard, findSchool, mergeFollowUp, parse, type SchoolRow } from '../src/criteria';
import { flatten, NS, searchEvents, type EventsFile } from '../src/events';
import { searchPeople, type DirectoryRow } from '../src/people';
import { jsonFrom, parseSections } from '../src/ai';
import worker, { type Env } from '../src/index';

const ROOT = join(__dirname, '../../../../prototype-v2');
const SCHOOLS = (JSON.parse(readFileSync(join(ROOT, 'schools.json'), 'utf8')) as { s: SchoolRow[] }).s;
const CITIES = ['Atlanta, GA', 'Ithaca, NY', 'New York, NY', 'Ann Arbor, MI', 'Los Angeles, CA'];
// Monday Dec 14, 2026, 10:00 in New York (UTC-5).
const NOW = new Date('2026-12-14T15:00:00Z'), TZ = -300;
const env = { now: NOW, tzOffset: TZ, schools: SCHOOLS, cityKeys: CITIES, eduDomain };
const P = (q: string) => parse(q, env);

/* ------------------------------------------------------------------ classification */
describe('classify', () => {
  it('routes each category', () => {
    expect(classify('Can I work off campus on F-1?')).toEqual(['immigration']);
    expect(classify('Diwali events this weekend')).toEqual(['events']);
    expect(classify('computer science students at Georgia Tech')).toEqual(['people']);
    expect(classify('where can I buy a winter coat cheap')).toEqual(['general']);
  });
  it('handles several intents in one query', () => {
    expect(classify('Indian students at Georgia Tech and Diwali events this weekend').sort()).toEqual(['events', 'people']);
    expect(classify('How long is the OPT unemployment period and are there career fairs this week?').sort()).toEqual(['events', 'immigration']);
  });
  it('keeps a visa word inside an event search as an event search', () => {
    expect(classify('OPT workshop this week')).toEqual(['events']);
  });
});

/* ------------------------------------------------------------------ filters */
describe('parse', () => {
  it('finds schools by name, nickname and acronym, never a bare state', () => {
    expect(P('events at Georgia Tech').hard.school?.unitid).toBe(139755);
    expect(P('GT students').hard.school?.unitid).toBe(139755);
    expect(P('UCLA hackathon').hard.school?.unitid).toBe(110662);
    expect(P('Emory students').hard.school?.unitid).toBe(139658);
    expect(P('events in georgia').hard.school).toBeUndefined();
    expect(findSchool('free food in new york', SCHOOLS, ['New York'])).toBeNull();
  });
  it('common words like "for the" never make a school (Starr King School for the Ministry bug, Dec 16 2026)', () => {
    expect(findSchool('When can I apply for the STEM OPT extension?', SCHOOLS)).toBeNull();
    expect(findSchool('What financial documents do I need for an I-20?', SCHOOLS)).toBeNull();
    expect(findSchool('OPT questions for the University of Michigan', SCHOOLS)?.[1]).toBe('University of Michigan-Ann Arbor');
    expect(findSchool('School of the Art Institute of Chicago events', SCHOOLS)?.[1]).toBe('School of the Art Institute of Chicago');
  });
  it('takes the school domain from IPEDS, .edu only', () => {
    expect(P('Georgia Tech').hard.school?.domain).toBe('gatech.edu');
    expect(eduDomain('www.apus.edu')).toBe('apus.edu');
    expect(eduDomain('example.com')).toBeNull();
    expect(eduDomain('evil.edu.com')).toBeNull();
  });
  it('reads hard filters', () => {
    const c = P('free Diwali events at Georgia Tech this weekend online');
    expect(c.hard.free).toBe(true);
    expect(c.hard.online).toBe(true);
    expect(c.hard.when).toBe('This weekend');
    expect(c.terms).toEqual(['diwali']);
    expect(describeHard(c.hard)).toEqual(['This weekend', 'Free', 'Online', 'Georgia Tech']);
  });
  it('builds date windows in local time', () => {
    const w = dateWindow('this weekend', NOW, TZ)!;
    expect(w.from).toBe('2026-12-18T22:00:00.000Z');   // Friday 5 pm New York
    expect(w.to).toBe('2026-12-21T04:59:59.999Z');     // end of Sunday
    expect(dateWindow('tomorrow', NOW, TZ)!.from).toBe('2026-12-15T05:00:00.000Z');
    expect(dateWindow('next week', NOW, TZ)!.from).toBe('2026-12-21T05:00:00.000Z');
    expect(dateWindow('on friday', NOW, TZ)!.from).toBe('2026-12-18T05:00:00.000Z');
    expect(dateWindow('tonight', NOW, TZ)!.from).toBe(NOW.toISOString());
  });
  it('treats country and language words only as profile filters, and only from the words typed', () => {
    expect(P('Indian students at Georgia Tech').hard.country).toBe('India');
    const l = P('people who speak Spanish');
    expect(l.hard.language).toBe('Spanish');
    expect(l.hard.country).toBeUndefined();
    expect(P('CS majors at UCLA').hard.major).toBe('Computer Science');
  });
});

/* ------------------------------------------------------------------ follow-ups */
describe('mergeFollowUp', () => {
  const first = P('Diwali events at Georgia Tech');
  it('keeps filters and adds new ones', () => {
    const r = mergeFollowUp(first, P('only free ones'), 'only free ones');
    expect(r.followUp).toBe(true);
    expect(r.criteria.categories).toEqual(['events']);
    expect(r.criteria.terms).toEqual(['diwali']);
    expect(r.criteria.hard.school?.unitid).toBe(139755);
    expect(r.criteria.hard.free).toBe(true);
  });
  it('replaces the date window', () => {
    const r = mergeFollowUp({ ...first, hard: { ...first.hard, ...dateWindow('this weekend', NOW, TZ)! } }, P('what about next weekend?'), 'what about next weekend?');
    expect(r.criteria.hard.when).toBe('Next weekend');
    expect(r.criteria.terms).toEqual(['diwali']);
  });
  it('starts fresh for a new category', () => {
    const r = mergeFollowUp(first, P('Can I work on OPT before graduating?'), 'Can I work on OPT before graduating?');
    expect(r.followUp).toBe(false);
    expect(r.criteria.categories).toEqual(['immigration']);
  });
  it('keeps every category of a multi-intent search for a bare refinement', () => {
    const multi = P('Indian students at Georgia Tech and Diwali events');
    const r = mergeFollowUp(multi, P('only free ones'), 'only free ones');
    expect(r.criteria.categories.sort()).toEqual(['events', 'people']);
    expect(mergeFollowUp(multi, P('tonight'), 'tonight').criteria.categories.sort()).toEqual(['events', 'people']);
  });
  it('drops a filter when asked', () => {
    const r = mergeFollowUp({ ...first, hard: { ...first.hard, free: true } }, P('any price'), 'any price');
    expect(r.criteria.hard.free).toBeUndefined();
  });
});

/* ------------------------------------------------------------------ allowlist */
describe('allowlist', () => {
  const domains = immigrationDomains('gatech.edu');
  it('accepts government and the school, rejects look-alikes and http', () => {
    expect(onDomains('www.uscis.gov', domains)).toBe(true);
    expect(onDomains('studyinthestates.dhs.gov', domains)).toBe(true);
    expect(onDomains('isss.oie.gatech.edu', domains)).toBe(true);
    expect(onDomains('uscis.gov.example.com', domains)).toBe(false);
    expect(onDomains('mit.edu', domains)).toBe(false);
    expect(httpsHost('http://www.uscis.gov/')).toBeNull();
    expect(httpsHost('https://user:pw@uscis.gov/')).toBeNull();
    expect(GOV_DOMAINS).not.toContain('reddit.com');
  });
  const fake = (map: Record<string, [number, string?]>) => vi.fn(async (u: string) => {
    const [status, loc] = map[u] ?? [200];
    return new Response('', { status, headers: loc ? { location: loc } : {} });
  });
  it('drops a source that redirects off the list', async () => {
    const f = fake({ 'https://www.uscis.gov/a': [301, 'https://shady.example.com/x'] });
    expect(await checkRedirects('https://www.uscis.gov/a', domains, f as never)).toBe('offsite');
  });
  it('follows redirects that stay on the list', async () => {
    const f = fake({ 'https://uscis.gov/a': [301, 'https://www.uscis.gov/a'] });
    expect(await checkRedirects('https://uscis.gov/a', domains, f as never)).toBe('ok');
  });
  it('drops gone pages and off-list domains, keeps order', async () => {
    const f = fake({ 'https://www.ice.gov/gone': [404] });
    const out = await validateSources([
      { url: 'https://www.reddit.com/r/f1visa', title: 'Reddit' },
      { url: 'https://www.ice.gov/gone', title: 'Gone' },
      { url: 'https://www.uscis.gov/opt', title: 'OPT' },
      { url: 'https://isss.oie.gatech.edu/opt', title: 'GT OPT' },
      { url: 'https://www.uscis.gov/opt#x', title: 'dup' },
    ], domains, f as never);
    expect(out.map(s => s.url)).toEqual(['https://www.uscis.gov/opt', 'https://isss.oie.gatech.edu/opt']);
  });
});

/* ------------------------------------------------------------------ events */
const EV: EventsFile = {
  generated: '2026-12-11T18:02:28-05:00',
  cities: {
    'Atlanta, GA': { ll: [33.7, -84.3], ev: {
      all: [
        { id: 'd1', title: 'Diwali Night', start: '2026-12-19T18:00:00-05:00', venue: 'Student Center', school: 'Georgia Institute of Technology', url: 'https://gatech.campuslabs.com/engage/event/1', free: true, online: false, tags: ['cultural'], source: 'Campus Engage', desc: 'Festival of lights celebration' },
        { id: 'd1b', title: 'Diwali night', start: '2026-12-19T18:00:00-05:00', school: 'Georgia Institute of Technology', url: 'https://www.eventbrite.com/e/2', free: null, source: 'Eventbrite' },
        { id: 'd2', title: 'Diwali Gala', start: '2026-12-20T19:00:00-05:00', venue: '', school: '', url: 'https://luma.com/x', free: false, online: false, tags: [], source: 'Luma', desc: 'Tickets $25' },
        { id: 'd3', title: 'Diwali Party (CANCELLED)', start: '2026-12-19T20:00:00-05:00', school: 'Georgia Institute of Technology', url: 'https://x.edu/3', free: true, source: 'iCal' },
        { id: 'p1', title: 'Diwali last week', start: '2026-12-01T18:00:00-05:00', school: 'Georgia Institute of Technology', url: 'https://x.edu/4', free: true, source: 'iCal' },
        { id: 'c1', title: 'Career Fair', start: '2026-12-16T10:00:00-05:00', school: 'Georgia Institute of Technology', url: 'https://x.edu/5', free: true, source: 'Localist' },
      ],
      'south-asia': [{ id: 'd1', title: 'Diwali Night', start: '2026-12-19T18:00:00-05:00', school: 'Georgia Institute of Technology', source: 'Campus Engage' }],
    } },
  },
};
describe('events', () => {
  const all = flatten(EV, new Set(['c1']));
  it('dedupes across region buckets and drops removed ids', () => {
    expect(all.map(e => e.id).sort()).toEqual(['d1', 'd1b', 'd2', 'd3', 'p1']);
  });
  it('applies hard filters and splits exact from related', () => {
    const r = searchEvents(all, P('free Diwali events at Georgia Tech this weekend'), NOW, EV.generated);
    expect(r.exact.map(e => e.id)).toEqual(['d1']);
    expect(r.exact[0]!.sources.map(s => s.name)).toEqual(['Campus Engage']);   // d1b isn't free → not merged into a free search
    expect(r.related.map(e => [e.id, e.why])).toEqual([['d3', 'Cancelled by the host']]);
    expect(r.exact.concat(r.related).some(e => e.id === 'p1')).toBe(false);   // past
  });
  it('merges the same event from two sources', () => {
    const r = searchEvents(all, P('Diwali at Georgia Tech'), NOW, EV.generated);
    const d1 = r.exact.find(e => e.id === 'd1')!;
    expect(d1.sources.map(s => s.name)).toEqual(['Campus Engage', 'Eventbrite']);
    expect(r.exact.some(e => e.id === 'd1b')).toBe(false);
  });
  it('never invents details', () => {
    const r = searchEvents(all, P('Diwali in Atlanta'), NOW, EV.generated);
    const gala = r.exact.find(e => e.id === 'd2')!;
    expect(gala.venue).toBe(NS);
    expect(gala.end).toBe(NS);
    expect(gala.cost).toBe('$25');
    const b = searchEvents(all, P('Diwali at Georgia Tech'), NOW, EV.generated).exact.find(e => e.id === 'd1')!;
    expect(b.end).toBe(NS);
  });
  it('shows nearby events as related, labelled', () => {
    const r = searchEvents(all, P('Diwali at Georgia Tech'), NOW, EV.generated);
    expect(r.related.find(e => e.id === 'd2')?.why).toBe('In Atlanta, not listed by Georgia Tech');
  });
});

/* ------------------------------------------------------------------ people */
const row = (o: Partial<DirectoryRow>): DirectoryRow => ({
  id: 'x', first_name: 'A', last_name: 'B', segment: 'current', arrival_status: 'current', country: null, home_city: null, current_city: 'Atlanta',
  school: 'Georgia Institute of Technology', school_unitid: 139755, degree: 'MS', grad_year: '2027', major: 'Computer Science', field: null, avatar_url: null,
  bio: null, ask_me_about: [], open_to: [], interests: [], hobbies: [], orgs: [], languages: [], contact_handle: null, verified: false, state: 'none',
  request_id: null, request_note: null, hidden: false, ...o,
});
describe('people', () => {
  it('matches country only from the profile field, never the name', () => {
    const rows = [row({ id: '1', first_name: 'Priya', country: null }), row({ id: '2', first_name: 'Sam', country: 'India' })];
    const r = searchPeople(rows, P('Indian students at Georgia Tech'));
    expect(r.exact.map(p => p.id)).toEqual(['2']);
    expect(r.exact[0]!.matched).toContain('From India (on their profile)');
  });
  it('matches language only from listed languages', () => {
    const rows = [row({ id: '1', country: 'Mexico', languages: [] }), row({ id: '2', languages: ['Spanish', 'English'] })];
    expect(searchPeople(rows, P('students who speak Spanish')).exact.map(p => p.id)).toEqual(['2']);
  });
  it('skips hidden people and labels near misses', () => {
    const rows = [row({ id: '1', hidden: true }), row({ id: '2', school_unitid: 1, school: 'Emory University', interests: ['cricket'] }), row({ id: '3', interests: ['cricket'] })];
    const r = searchPeople(rows, P('cricket players at Georgia Tech'));
    expect(r.exact.map(p => p.id)).toEqual(['3']);
    expect(r.related.map(p => [p.id, p.why])).toEqual([['2', 'Not at Georgia Tech']]);
  });
});

/* ------------------------------------------------------------------ immigration format */
describe('immigration answer format', () => {
  it('parses the fixed sections', () => {
    const s = parseSections('QUESTION:\nCan I work?\nSHORT ANSWER:\nOn-campus only, up to 20 hours.\nELIGIBILITY AND REQUIREMENTS:\n- Valid F-1\nIMPORTANT CONSIDERATIONS:\n- Not legal advice\n**UNIVERSITY-SPECIFIC GUIDANCE:**\n- See ISSS');
    expect(s['SHORT ANSWER']).toBe('On-campus only, up to 20 hours.');
    expect(s['ELIGIBILITY AND REQUIREMENTS']).toBe('- Valid F-1');
    expect(s['UNIVERSITY-SPECIFIC GUIDANCE']).toBe('- See ISSS');
  });
  it('reads a json block', () => {
    expect(jsonFrom('here:\n```json\n[{"a":1}]\n```')).toEqual([{ a: 1 }]);
    expect(jsonFrom('nothing')).toBeNull();
  });
});

/* ------------------------------------------------------------------ the Worker */
function mkEnv(over: Partial<Env> = {}): Env {
  const files: Record<string, unknown> = { '/_data/events.json': EV, '/_data/schools.json': { s: SCHOOLS }, '/_data/events-removed.json': [] };
  return {
    ASSETS: { fetch: async (r: Request | string) => { const p = new URL(typeof r === 'string' ? r : r.url).pathname; return p in files ? Response.json(files[p]) : new Response('page', { status: 200 }); } },
    SUPABASE_URL: 'https://sb.example', SUPABASE_ANON: 'anon', ...over,
  };
}
const post = (body: unknown, h: Record<string, string> = {}) => new Request('https://search.example/api/search', { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(body) });

describe('worker', () => {
  it('serves the web app for non-API paths', async () => {
    const r = await worker.fetch(new Request('https://search.example/chat/'), mkEnv());
    expect(await r.text()).toBe('page');
  });
  it('refuses cross-site posts and empty queries', async () => {
    expect((await worker.fetch(post({ q: 'x' }, { origin: 'https://evil.example' }), mkEnv())).status).toBe(403);
    expect((await worker.fetch(post({ q: '  ' }), mkEnv())).status).toBe(400);
  });
  it('lets only the listed other site call it from a browser', async () => {
    const e = mkEnv({ ALLOWED_ORIGINS: 'https://caravan.rajsureka03.workers.dev' });
    const ok = await worker.fetch(post({ q: 'career fair' }, { origin: 'https://caravan.rajsureka03.workers.dev' }), e);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://caravan.rajsureka03.workers.dev');
    const pre = await worker.fetch(new Request('https://search.example/api/search', { method: 'OPTIONS', headers: { origin: 'https://caravan.rajsureka03.workers.dev' } }), e);
    expect(pre.status).toBe(204);
    expect((await worker.fetch(post({ q: 'x' }, { origin: 'https://evil.example' }), e)).status).toBe(403);
    expect((await worker.fetch(new Request('https://search.example/api/search', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }), e)).status).toBe(403);
  });
  it('answers people + events together; people need sign-in', async () => {
    const r = await (await worker.fetch(post({ q: 'Indian students at Georgia Tech and Diwali events', tzOffset: TZ }), mkEnv())).json() as any;
    expect(r.categories.sort()).toEqual(['events', 'people']);
    expect(r.people.signedIn).toBe(false);
    expect(r.people.exact).toEqual([]);
    expect(r.events.exact.length).toBeGreaterThan(0);
  });
  it('says immigration and general answers are off without a key, with no made-up text', async () => {
    const r = await (await worker.fetch(post({ q: 'Can I travel during OPT?' }), mkEnv())).json() as any;
    expect(r.immigration.status).toBe('off');
    expect(r.immigration.shortAnswer).toBe('');
    const g = await (await worker.fetch(post({ q: 'best way to send money home' }), mkEnv())).json() as any;
    expect(g.general.status).toBe('off');
  });
  it('carries filters into a follow-up through context', async () => {
    const first = await (await worker.fetch(post({ q: 'Diwali events at Georgia Tech' }), mkEnv())).json() as any;
    const next = await (await worker.fetch(post({ q: 'only free ones', context: first.criteria }), mkEnv())).json() as any;
    expect(next.followUp).toBe(true);
    expect(next.filters).toEqual(['Free', 'Georgia Tech']);
    expect(next.events.exact.every((e: any) => e.cost === 'Free')).toBe(true);
  });
  it('ignores a forged school domain in context', async () => {
    const forged = { text: 'x', categories: ['immigration'], terms: [], hard: { school: { unitid: 139755, domain: 'evil.com' } } };
    const r = await (await worker.fetch(post({ q: 'only that', context: forged }), mkEnv())).json() as any;
    expect(r.criteria.hard.school.domain).toBe('gatech.edu');
  });
  it('uses the member token for the directory', async () => {
    const f = vi.fn(async () => Response.json([row({ id: '9', country: 'India' })]));
    vi.stubGlobal('fetch', f);
    try {
      const r = await (await worker.fetch(post({ q: 'Indian students at Georgia Tech' }, { authorization: 'Bearer ' + 'a'.repeat(40) }), mkEnv())).json() as any;
      expect(r.people.signedIn).toBe(true);
      expect(r.people.exact.map((p: any) => p.id)).toEqual(['9']);
      expect((f.mock.calls[0] as unknown as [string, RequestInit])[1].headers).toMatchObject({ authorization: 'Bearer ' + 'a'.repeat(40) });
    } finally { vi.unstubAllGlobals(); }
  });
});
