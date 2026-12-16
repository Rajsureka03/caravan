// @vitest-environment jsdom
// Caravan v3 social tabs (Dec 16, 2026): redirect, section rail, store, Events, Jobs, People, Questions.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

let pathName = '/events/';
const replaced: string[] = [];
// These tests exercise the pill filters, so they switch the pill rows back on (the filter logic is the same either way).
vi.mock('@/lib/uiFlags', () => ({ SHOW_FILTER_PILLS: true }));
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
  { company: 'Kiss Products', title: 'Product Associate', cat: 'Product', type: 'Full-time', loc: 'Port Washington, NY', workplace: 'On-site', filings: 12, ef: 4, wage: 90000, apply_url: 'https://a.example/4', states: ['NY'], ev: 'says', quote: 'Visa Sponsorships (100% paid by the company) i.e., New H-1B, H-1B Transfer, O-1, and Green Card', f1: false, source: 'Workday', posted: '2026-11-24', live: 'open',
    o1: 'Visa Sponsorships (100% paid by the company) i.e., New H-1B, H-1B Transfer, O-1, and Green Card', transfer: 'Visa Sponsorships (100% paid by the company) i.e., New H-1B, H-1B Transfer, O-1, and Green Card', gc: 'Visa Sponsorships (100% paid by the company) i.e., New H-1B, H-1B Transfer, O-1, and Green Card' },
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
  it('/next opens on Feed', async () => {
    const { default: Home } = await import('../app/page');
    render(<Home />); await flush();
    expect(replaced).toEqual(['/feed/']);
  });

  it('one primary navigation: Feed, Discover, Options, Account; Discover is current on Jobs', async () => {
    pathName = '/jobs/';
    const { PrimaryNav } = await import('../components/nav/PrimaryNav');
    await mount(async () => <PrimaryNav />);
    for (const nav of screen.getAllByRole('navigation', { name: 'Caravan' })) {
      const links = within(nav).getAllByRole('link').filter(a => a.textContent !== 'Caravan' && a.textContent !== 'C').map(a => [a.textContent, a.getAttribute('href')]);
      expect(links.slice(0, 4)).toEqual([['Feed', '/feed/'], ['Discover', '/events/'], ['Community', '/people/'], ['Account', '/profile/']]);
      expect(within(nav).getByRole('link', { name: 'Discover' }).getAttribute('aria-current')).toBe('page');
    }
  });

  it('sub-tabs: Discover = Events | Jobs, Options = People | Questions | Chat, each its own route', async () => {
    const m = await import('../components/nav/navModel');
    expect(m.DISCOVER_TABS.map(t => [t.label, t.href])).toEqual([['Events', '/events/'], ['Jobs', '/jobs/']]);
    expect(m.OPTIONS_TABS.map(t => [t.label, t.href])).toEqual([['People', '/people/'], ['Questions', '/questions/'], ['Chat', '/chat/']]);
    expect(m.primaryTabOf('/events/')).toBe('discover');
    expect(m.primaryTabOf('/jobs/?visa=1')).toBe('discover');
    expect(m.primaryTabOf('/connect/')).toBe('options');
    expect(m.primaryTabOf('/chat/')).toBe('options');
    expect(m.primaryTabOf('/settings/')).toBe('account');
    expect(m.primaryTabOf('/feed/')).toBe('feed');
    expect(m.primaryTabOf('/eventsx/')).toBeNull();
    expect(m.optionsSubTabOf('/questions/')).toBe('questions');
    pathName = '/questions/';
    const { SocialFrame } = await import('../components/social/SocialFrame');
    await mount(async () => <SocialFrame><p>page</p></SocialFrame>);
    const sub = screen.getByRole('navigation', { name: 'Community' });
    expect(within(sub).getAllByRole('link').map(a => a.textContent)).toEqual(['People', 'Questions', 'Chat']);
    expect(within(sub).getByRole('link', { name: 'Questions' }).getAttribute('aria-current')).toBe('page');
  });

  it('bare /discover opens Events and bare /options opens People', async () => {
    const { default: D } = await import('../app/(social)/discover/page');
    render(<D />); await flush();
    const { default: O } = await import('../app/(social)/options/page');
    render(<O />); await flush();
    expect(replaced).toEqual(['/events/', '/people/']);
  });

  it('signed out, the persona is the labelled preview profile', async () => {
    const { PersonaPill } = await import('../components/social/PersonaPill');
    await mount(async () => <PersonaPill />);
    expect(screen.getByText('Rohan Mehta')).toBeTruthy();
    expect(screen.getByText('Preview profile')).toBeTruthy();
    expect(screen.getByText('Sample')).toBeTruthy();
  });

  it('every primary page shares the one layout; the old navigations are gone', () => {
    const app = path.resolve(__dirname, '../app');
    for (const r of ['feed', 'events', 'jobs', 'people', 'questions', 'chat', 'profile', 'settings', 'discover', 'options']) {
      expect(existsSync(path.join(app, `(social)/${r}/page.tsx`))).toBe(true);
    }
    expect(readFileSync(path.join(app, '(social)/layout.tsx'), 'utf8')).toMatch(/SocialFrame/);
    expect(readFileSync(path.resolve(__dirname, '../components/community/ChatHome.tsx'), 'utf8')).toMatch(/<Workspace \/>/);
    for (const gone of ['components/social/SocialNav.tsx', 'components/shell/AppNav.tsx', 'components/glass/GlassFloatingDock.tsx']) {
      expect(existsSync(path.resolve(__dirname, '..', gone))).toBe(false);
    }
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
    expect(screen.getByText((_, el) => el?.tagName === 'P' && /^4 of 4 jobs/.test(el.textContent ?? ''))).toBeTruthy();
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

  it('On an H-1B: full-time employers that file or sponsor, transfers first', async () => {
    window.history.replaceState(null, '', '/jobs/?for=h1b');
    route = url => url.includes('jobs-f1.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    const rows = within(screen.getByRole('list', { name: 'Jobs' })).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain('Product Associate');
    expect(rows[1]!.textContent).toContain('Research Engineer');
    expect(within(rows[0]!).getByText('H-1B transfer')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /On an H-1B/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/files a new petition/)).toBeTruthy();
  });

  it('O-1: only postings that name O-1, with the posting’s own words', async () => {
    pathName = '/jobs/'; window.history.replaceState(null, '', '/jobs/?for=o1');
    route = url => url.includes('jobs-f1.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    const list = screen.getByRole('list', { name: 'Jobs' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByText('Posting offers O-1')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /F-1 students/ }));
    expect(replaced.at(-1)).toBe('/jobs/');
  });

  it('tracks where you are with a job in the store, ready for D1', async () => {
    route = url => url.includes('jobs-f1.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    fireEvent.click(screen.getByText('Product Associate').closest('button')!);
    await flush();
    const sheet = screen.getByRole('dialog', { name: 'Product Associate' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Interviewing' }));
    await flush();
    const st = JSON.parse(window.localStorage.getItem('caravan_v3_state')!);
    expect(st.jobTrack['https://a.example/4'].stage).toBe('interviewing');
    expect(st.appliedJobs).toEqual(['https://a.example/4']);
    expect(within(sheet).getByRole('button', { name: 'Interviewing' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Interviewing' }));
    await flush();
    expect(JSON.parse(window.localStorage.getItem('caravan_v3_state')!).jobTrack).toEqual({});
  });

  it('jobs marked applied before stages existed still show as applied', async () => {
    window.localStorage.setItem('caravan_v3_state', JSON.stringify({ appliedJobs: ['https://a.example/1'] }));
    const { caravanStore } = await import('../lib/caravanStore');
    expect(caravanStore.get().jobTrack['https://a.example/1']!.stage).toBe('applied');
    expect(await caravanStore.setJobStage('https://a.example/1', 'offer')).toBe('offer');
    expect(caravanStore.get().jobTrack['https://a.example/1']!.stage).toBe('offer');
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

  it('recommends students by what they share with the preview profile, with the reason', async () => {
    const { PeopleHub } = await import('../components/social/people/PeopleHub');
    await mount(async () => <PeopleHub />);
    const recs = within(screen.getByRole('list', { name: 'Recommended students' })).getAllByRole('article');
    expect(recs.map(r => r.getAttribute('aria-label'))).toEqual(['Priya Shah, sample profile', 'Arjun Nair, sample profile', 'Omar Haddad, sample profile']);
    expect(within(recs[0]!).getByText(/Same home country · Also at NYU Tandon/)).toBeTruthy();
    recs.forEach(r => expect(within(r).getByText('Sample')).toBeTruthy());
  });

  it('filters by intake term and visa stage, and finds people by @handle', async () => {
    const { PeopleHub } = await import('../components/social/people/PeopleHub');
    await mount(async () => <PeopleHub />);
    fireEvent.change(screen.getByLabelText('Intake term'), { target: { value: 'Fall ’26' } });
    fireEvent.change(screen.getByLabelText('Visa stage'), { target: { value: 'Admitted' } });
    const names = within(screen.getByRole('list', { name: 'Sample students' })).getAllByRole('article').map(a => a.getAttribute('aria-label'));
    expect(names).toEqual(['Priya Shah, sample profile', 'Ana Souza, sample profile', 'Omar Haddad, sample profile']);
    fireEvent.click(screen.getAllByRole('button', { name: 'Reset filters' })[0]!);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search students' }), { target: { value: '@kenji' } });
    await flush();
    expect(within(screen.getByRole('list', { name: 'Sample students' })).getAllByRole('article')).toHaveLength(1);
  });

  it('Say hi saves an editable opener on this device; Your requests lists them', async () => {
    const { PeopleHub } = await import('../components/social/people/PeopleHub');
    await mount(async () => <PeopleHub />);
    const card = within(screen.getByRole('list', { name: 'Sample students' })).getAllByRole('article')[1]!; // Kenji
    fireEvent.click(within(card).getByRole('button', { name: /Say hi/ }));
    await flush();
    const sheet = screen.getByRole('dialog', { name: 'Say hi to Kenji' });
    const box = within(sheet).getByLabelText('Your message') as HTMLTextAreaElement;
    expect(box.value).toMatch(/^Hi Kenji!/);
    fireEvent.change(box, { target: { value: 'Hi Kenji, robotics club?' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save hello' }));
    await flush();
    const st = JSON.parse(window.localStorage.getItem('caravan_v3_state')!);
    expect(st.hellos.s2.text).toBe('Hi Kenji, robotics club?');
    expect(calls.filter(c => c.url.includes('/rpc/'))).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Your requests (1)' }));
    expect(within(screen.getByRole('list', { name: 'Sample students' })).getAllByRole('article').map(a => a.getAttribute('aria-label'))).toEqual(['Kenji Tanaka, sample profile']);
  });

  it('connection requests keep their time; invites are counted on this device', async () => {
    const { caravanStore } = await import('../lib/caravanStore');
    await caravanStore.togglePeerConnect('s3');
    expect(caravanStore.get().connectedAt.s3).toMatch(/^\d{4}-/);
    await caravanStore.togglePeerConnect('s3');
    expect(caravanStore.get().connectedAt.s3).toBeUndefined();
    const { PeopleHub } = await import('../components/social/people/PeopleHub');
    await mount(async () => <PeopleHub />);
    expect(screen.getByText(/No invites shared yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: /WhatsApp/ }));
    await flush();
    expect(screen.getByText(/1 invite shared from this device/)).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem('caravan_v3_state')!).invites[0].via).toBe('whatsapp');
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
  const ANSWER = { query: 'q', criteria: {}, followUp: false, filters: [], categories: ['general'],
    general: { status: 'answered', answer: 'Apply up to 90 days before your STEM OPT ends.', sources: [], checkedAt: '2026-12-15' } };

  it('posting keeps the question in the store, puts it on the board and gets Caravan’s real answer', async () => {
    route = url => url.includes('/api/search') ? ANSWER : [];
    const { QuestionsHub } = await import('../components/social/questions/QuestionsHub');
    await mount(async () => <QuestionsHub />);
    fireEvent.click(screen.getByRole('button', { name: 'When can I apply for the STEM OPT extension?' }));
    expect((screen.getByLabelText('Question') as HTMLTextAreaElement).value).toBe('When can I apply for the STEM OPT extension?');
    fireEvent.click(screen.getByRole('button', { name: 'Post question' }));
    await flush(); await flush();
    const saved = JSON.parse(window.localStorage.getItem('caravan_v3_state')!);
    expect(saved.questions[0]).toMatchObject({ topic: 'opt', question: 'When can I apply for the STEM OPT extension?' });
    expect(calls.find(c => c.url.includes('/api/search'))!.body!.q).toBe('When can I apply for the STEM OPT extension?');
    const sheet = screen.getByRole('dialog', { name: 'When can I apply for the STEM OPT extension?' });
    expect(within(sheet).getByText(/Apply up to 90 days/)).toBeTruthy();
    const board = screen.getByRole('list', { name: 'Questions' });
    const first = within(board).getAllByRole('article')[0]!;
    expect(first.getAttribute('aria-label')).toBe('When can I apply for the STEM OPT extension?');
    expect(within(first).getByText('@rohan_m')).toBeTruthy();
  });

  it('sample threads are labelled Sample; topic tags filter and Top sorts by votes', async () => {
    const { QuestionsHub } = await import('../components/social/questions/QuestionsHub');
    await mount(async () => <QuestionsHub />);
    const board = () => within(screen.getByRole('list', { name: 'Questions' })).getAllByRole('article');
    expect(board()).toHaveLength(8);
    board().forEach(a => expect(within(a).getByText('Sample')).toBeTruthy());
    expect(board()[0]!.getAttribute('aria-label')).toMatch(/work on campus/);
    fireEvent.click(screen.getByRole('radio', { name: 'Top' }));
    expect(board()[0]!.getAttribute('aria-label')).toMatch(/file for OPT/);
    fireEvent.click(screen.getByRole('button', { name: /#H1B/ }));
    expect(board().map(a => a.getAttribute('aria-label'))).toEqual([
      'Didn’t get picked in the H-1B lottery twice. Are cap-exempt jobs worth looking at?', 'If I change jobs on an H-1B, do I go through the lottery again?']);
    expect(calls.filter(c => c.url.includes('/api/search'))).toHaveLength(0);
  });

  it('replies and upvotes on a sample thread stay on this device', async () => {
    const { QuestionsHub } = await import('../components/social/questions/QuestionsHub');
    await mount(async () => <QuestionsHub />);
    const card = within(screen.getByRole('list', { name: 'Questions' })).getAllByRole('article').find(a => /change jobs on an H-1B/.test(a.getAttribute('aria-label')!))!;
    fireEvent.click(within(card).getByRole('button', { name: /Upvote this question/ }));
    await flush();
    expect(within(card).getByRole('button', { name: /Remove upvote/ }).textContent).toContain('10');
    fireEvent.click(within(card).getByRole('button', { name: /0 replies/ }));
    await flush();
    const sheet = screen.getByRole('dialog', { name: /change jobs on an H-1B/ });
    expect(within(sheet).getByText(/No replies yet/)).toBeTruthy();
    fireEvent.click(within(sheet).getByLabelText('Reply without my name'));
    fireEvent.change(within(sheet).getByLabelText('Your reply'), { target: { value: 'Usually not, if you were counted before.' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Reply as Anonymous' }));
    await flush();
    const st = JSON.parse(window.localStorage.getItem('caravan_v3_state')!);
    expect(st.threadReplies.t6[0]).toMatchObject({ text: 'Usually not, if you were counted before.', anon: true });
    expect(st.upvotes).toContain('t6');
    expect(within(sheet).getByText('Usually not, if you were counted before.')).toBeTruthy();
    expect(calls.filter(c => c.url.includes('/rpc/') || c.url.includes('/api/search'))).toHaveLength(0);
  });

  it('you can delete your own question', async () => {
    const { caravanStore } = await import('../lib/caravanStore');
    const p = await caravanStore.submitAskQuestion({ topic: 'h1b', context: '', question: 'Can I start a side project on H-1B?' });
    await caravanStore.replyToThread(p.id, 'note to self');
    const { QuestionsHub } = await import('../components/social/questions/QuestionsHub');
    await mount(async () => <QuestionsHub />);
    fireEvent.click(screen.getByRole('button', { name: 'Your questions (1)' }));
    expect(within(screen.getByRole('list', { name: 'Questions' })).getAllByRole('article')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete your question' }));
    await flush();
    expect(caravanStore.get().questions).toEqual([]);
    expect(caravanStore.get().threadReplies[p.id]).toBeUndefined();
  });
});
