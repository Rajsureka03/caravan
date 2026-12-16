// @vitest-environment jsdom
// Caravan v3 social tabs (Dec 16, 2026): redirect, section rail, store, Events, Jobs, People, Questions.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

let pathName = '/events/';
const replaced: string[] = [];
vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace: (u: string) => void replaced.push(u), push: () => {} }), usePathname: () => pathName }));

type Any = Record<string, any>;
let route: (url: string, body: Any | null) => unknown = () => [];
const calls: { url: string; body: Any | null }[] = [];

const EV = (id: string, title: string, extra: Any = {}) => ({ id, title, start: '2026-12-20T23:00:00Z', end: '2026-12-21T01:00:00Z', venue: 'Student Center', cost: 'Free', online: 'In person',
  host: 'ISSS', url: `https://example.edu/e/${id}`, sources: [{ name: 'campus' }], summary: '', why: '', cancelled: false, checkedAt: '2026-12-15', ...extra });
const JOBS = { updated: '2026-11-29', rule: 'F-1/H-1B only', jobs: [
  { company: 'Datadog', title: 'Software Engineer Intern', cat: 'Software engineering', type: 'Internship', loc: 'Boston, MA', workplace: 'Hybrid', filings: 214, ef: 67, wage: 165700, apply_url: 'https://a.example/1', states: ['MA'], ev: 'record', quote: '', f1: false, source: 'Greenhouse', posted: '2026-11-20', live: 'open' },
  { company: 'Makermaker.Ai', title: 'Research Intern', cat: 'Research & science', type: 'Internship', loc: 'San Francisco', workplace: 'On-site', filings: 0, ef: 0, wage: null, apply_url: 'https://a.example/2', states: ['CA'], ev: 'says', quote: 'We sponsor visas.', f1: true, source: 'Ashby', posted: '2026-11-19', live: 'open' },
  { company: 'Georgia Institute of Technology', title: 'Research Engineer', cat: 'Research & science', type: 'Full-time', loc: 'Atlanta, GA', workplace: 'On-site', filings: 900, ef: 300, wage: 70000, apply_url: 'https://a.example/3', states: ['GA'], ev: 'record', quote: '', f1: false, source: 'Workday', posted: '2026-11-10', live: 'unverified' },
] };

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON', 'anon');
  calls.length = 0; replaced.length = 0; route = () => []; pathName = '/events/';
  window.history.replaceState(null, '', '/events/');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), body });
    const r = route(String(url), body);
    return r instanceof Response ? r : Response.json(r);
  }));
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
async function mount(ui: () => Promise<React.ReactElement>) {
  const { ToastProvider } = await import('../components/shell/Toast');
  const { ShellProvider } = await import('../components/shell/Shell');
  const el = await ui();
  render(<ToastProvider><ShellProvider>{el}</ShellProvider></ToastProvider>);
  await flush();
}

describe('routing and shell', () => {
  it('/next sends people to Events, not Chat', async () => {
    const { default: Home } = await import('../app/page');
    render(<Home />); await flush();
    expect(replaced).toEqual(['/events/']);
  });

  it('the rail lists Events, Jobs, People, Questions and a Chat link to the existing /chat page', async () => {
    pathName = '/jobs/';
    const { SocialNav } = await import('../components/social/SocialNav');
    await mount(async () => <SocialNav />);
    const rail = screen.getAllByRole('navigation', { name: 'Caravan sections' })[0]!;
    const links = within(rail).getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')]);
    expect(links).toEqual(expect.arrayContaining([['Events', '/events/'], ['Jobs', '/jobs/'], ['People', '/people/'], ['Questions', '/questions/'], ['Chat', '/chat/']]));
    expect(within(rail).getByRole('link', { name: 'Jobs' }).getAttribute('aria-current')).toBe('page');
  });

  it('signed out, the persona is the labelled preview profile', async () => {
    const { PersonaPill } = await import('../components/social/PersonaPill');
    await mount(async () => <PersonaPill />);
    expect(screen.getByText('Rohan Mehta')).toBeTruthy();
    expect(screen.getByText('Preview profile')).toBeTruthy();
    expect(screen.getByText('Sample')).toBeTruthy();
  });

  it('/chat stays in the untouched (main) layout; the social pages have their own', () => {
    const app = path.resolve(__dirname, '../app');
    const main = readFileSync(path.join(app, '(main)/layout.tsx'), 'utf8');
    expect(main).not.toMatch(/SocialNav|social/);
    expect(readFileSync(path.join(app, '(main)/chat/page.tsx'), 'utf8')).toMatch(/Workspace/);
    expect(readFileSync(path.join(app, '(social)/layout.tsx'), 'utf8')).toMatch(/SocialFrame/);
  });
});

describe('store', () => {
  it('keeps RSVPs, saved jobs, connections and questions in caravan_v3_state', async () => {
    const { caravanStore } = await import('../lib/caravanStore');
    expect(await caravanStore.toggleEventRsvp('e1')).toBe(true);
    expect(await caravanStore.toggleSaveJob('https://a.example/1')).toBe(true);
    expect(await caravanStore.togglePeerConnect('s1')).toBe(true);
    await caravanStore.submitAskQuestion({ topic: 'opt', context: '', question: 'When can I apply for OPT?' });
    const saved = JSON.parse(window.localStorage.getItem('caravan_v3_state')!);
    expect(saved.rsvps).toEqual(['e1']);
    expect(saved.savedJobs).toEqual(['https://a.example/1']);
    expect(saved.connections).toEqual({ s1: 'requested' });
    expect(saved.questions[0].question).toBe('When can I apply for OPT?');
    expect(await caravanStore.toggleEventRsvp('e1')).toBe(false);
  });

  it('writes a valid calendar file', async () => {
    const { eventIcs } = await import('../lib/ics');
    const ics = eventIcs({ id: 'x1', title: 'OPT, H-1B; info', start: '2026-12-20T23:00:00Z', end: 'Not specified', venue: 'Room 1', url: 'https://example.edu/e' });
    expect(ics).toMatch(/DTSTART:20261220T230000Z/);
    expect(ics).toMatch(/DTEND:20261221T000000Z/);
    expect(ics).toMatch(/SUMMARY:OPT\\, H-1B\\; info/);
  });
});

describe('Events', () => {
  it('shows real events, real counts, and marks going on this device for the preview profile', async () => {
    route = url => url.includes('/api/events') ? { exact: [EV('e1', 'Career Fair'), EV('e2', 'Diwali Night', { cost: '$10' })], total: 2, checkedAt: '2026-12-15', filters: [] } : [];
    const { EventsHub } = await import('../components/social/events/EventsHub');
    await mount(async () => <EventsHub />);
    expect(screen.getByText('Career Fair')).toBeTruthy();
    expect(screen.getByLabelText('This week').textContent).toMatch(/2events this week1free this week0you’re going to/);
    const card = screen.getByText('Career Fair').closest('article')!;
    fireEvent.click(within(card).getByRole('button', { name: 'I’m going' }));
    await flush();
    expect(within(card).getByRole('button', { name: /Going/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('dialog', { name: 'Your event pass' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Register with the host/ }).getAttribute('href')).toBe('https://example.edu/e/e1');
    expect(JSON.parse(window.localStorage.getItem('caravan_v3_state')!).rsvps).toEqual(['e1']);
  });

  it('filter chips ask the search Worker with the matching words', async () => {
    window.history.replaceState(null, '', '/events/?f=visa');
    route = url => url.includes('/api/events') ? { exact: [], total: 0, checkedAt: '2026-12-15', filters: [] } : [];
    const { EventsHub } = await import('../components/social/events/EventsHub');
    await mount(async () => <EventsHub />);
    expect(calls.some(c => c.url.includes('/api/events?q=visa+immigration'))).toBe(true);
    expect(screen.getByText('No upcoming events match these filters.')).toBeTruthy();
  });

  it('sample activity is labelled Sample', async () => {
    route = url => url.includes('/api/events') ? { exact: [], total: 0, checkedAt: '2026-12-15', filters: [] } : [];
    const { EventsHub } = await import('../components/social/events/EventsHub');
    await mount(async () => <EventsHub />);
    const feed = screen.getByRole('complementary', { name: 'Activity' });
    expect(within(feed).getByText('Sample')).toBeTruthy();
  });
});

describe('Jobs', () => {
  it('loads the real job file and filters by visa facts', async () => {
    pathName = '/jobs/'; window.history.replaceState(null, '', '/jobs/');
    route = url => url.includes('jobs-f1.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    expect(calls.some(c => c.url.endsWith('/data/jobs-f1.json'))).toBe(true);
    expect(screen.getByText((_, el) => el?.tagName === 'P' && /^3 of 3 jobs/.test(el.textContent ?? ''))).toBeTruthy();
    expect(screen.getAllByText('214 H-1B filings · 67 entry-level').length).toBeGreaterThan(0);
    expect(screen.queryByText(/approval/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Posting says it sponsors' }));
    expect(replaced.at(-1)).toBe('/jobs/?visa=says-sponsors');
  });

  it('reads filters from the address: universities only', async () => {
    window.history.replaceState(null, '', '/jobs/?visa=university');
    route = url => url.includes('jobs-f1.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    const list = screen.getByRole('list', { name: 'Jobs' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByText('Research Engineer')).toBeTruthy();
  });

  it('opens a job on phones and saves it on this device', async () => {
    route = url => url.includes('jobs-f1.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    fireEvent.click(screen.getByText('Research Intern').closest('button')!);
    await flush();
    const sheet = screen.getByRole('dialog', { name: 'Research Intern' });
    expect(within(sheet).getByText(/We sponsor visas/)).toBeTruthy();
    expect(within(sheet).getByRole('link', { name: /Apply on Ashby/ }).getAttribute('href')).toBe('https://a.example/2');
    fireEvent.click(within(sheet).getByRole('button', { name: /Save job/ }));
    await flush();
    expect(JSON.parse(window.localStorage.getItem('caravan_v3_state')!).savedJobs).toEqual(['https://a.example/2']);
  });
});

describe('People', () => {
  it('signed out: sample students, each labelled Sample; Connect stays on this device', async () => {
    const { PeopleHub } = await import('../components/social/people/PeopleHub');
    await mount(async () => <PeopleHub />);
    const list = screen.getByRole('list', { name: 'Sample students' });
    const cards = within(list).getAllByRole('article');
    expect(cards.length).toBe(12);
    cards.forEach(c => expect(within(c).getByText('Sample')).toBeTruthy());
    fireEvent.click(within(cards[0]!).getByRole('button', { name: /Connect/ }));
    await flush();
    expect(within(cards[0]!).getByRole('button', { name: /Requested/ })).toBeTruthy();
    expect(calls.filter(c => c.url.includes('/rpc/'))).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Alumni & mentors' }));
    expect(within(screen.getByRole('list', { name: 'Sample students' })).getAllByRole('article')).toHaveLength(2);
  });

  it('signed in: the real member directory (student_directory)', async () => {
    window.localStorage.setItem('caravan-next.session', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'me-1' }, profile: { first_name: 'Ana' } }));
    route = url => url.includes('/rpc/student_directory') ? [] : [];
    const { PeopleHub } = await import('../components/social/people/PeopleHub');
    await mount(async () => <PeopleHub />);
    expect(calls.some(c => c.url.includes('/rpc/student_directory'))).toBe(true);
    expect(screen.queryByRole('list', { name: 'Sample students' })).toBeNull();
  });
});

describe('Questions', () => {
  it('asks Caravan’s real answer search and keeps the question on this device', async () => {
    route = url => url.includes('/api/search') ? { query: 'q', criteria: {}, followUp: false, filters: [], categories: ['general'],
      general: { status: 'answered', answer: 'Apply up to 90 days before your STEM OPT ends.', sources: [], checkedAt: '2026-12-15' } } : [];
    const { QuestionsHub } = await import('../components/social/questions/QuestionsHub');
    await mount(async () => <QuestionsHub />);
    fireEvent.click(screen.getByRole('button', { name: 'When can I apply for the STEM OPT extension?' }));
    await flush();
    const ask = calls.find(c => c.url.includes('/api/search'))!;
    expect(ask.body!.q).toBe('When can I apply for the STEM OPT extension?');
    expect(screen.getByText(/Apply up to 90 days/)).toBeTruthy();
    const saved = JSON.parse(window.localStorage.getItem('caravan_v3_state')!);
    expect(saved.questions[0]).toMatchObject({ topic: 'opt', question: 'When can I apply for the STEM OPT extension?' });
    expect(within(screen.getByRole('region', { name: /From students/ })).getByText('Sample')).toBeTruthy();
  });
});
