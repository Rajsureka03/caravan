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
/* jobs-sponsored.json records (scripts/jobs-pipeline): each job carries its evidence; fit is for the reference profile. */
const dolEv = (n: number, e: number, who: string) => ({ kind: 'dol-record', visas: ['H-1B'], snippet: `DOL record: ${n} certified H-1B filings, ${e} entry-level (FY2025–FY2026)`, matched: who });
const sj = (o: Record<string, unknown>) => ({ canonicalUrl: o.applyUrl, sources: ['career-ops'], salary: null, checkedAt: '2026-12-17T00:00:00Z', fit: null, dol: null, ...o });
const FIT = (score: number) => ({ score, by: 'career-ops', profile: 'New-grad and intern international students in STEM', highlights: ['Role matches “Software Engineer”'] });
const JOBS = { updated: '2026-11-29T10:00:00Z', rule: 'Sponsored only', fitProfile: 'New-grad and intern international students in STEM', jobs: [
  sj({ id: 'a1', applyUrl: 'https://a.example/1', company: 'Datadog', title: 'Software Engineer Intern', category: 'Software engineering', type: 'Internship', location: 'Boston, MA', workMode: 'hybrid', ats: 'greenhouse', postedAt: '2026-11-20',
    evidence: [dolEv(214, 67, 'Datadog, Inc.')], visas: ['H-1B'], dol: { employer: 'Datadog, Inc.', filings: 214, entryLevel: 67, medianWage: 165700 }, fit: FIT(4.2) }),
  sj({ id: 'a2', applyUrl: 'https://a.example/2', company: 'Makermaker.Ai', title: 'Research Intern', category: 'Research & science', type: 'Internship', location: 'San Francisco', workMode: 'onsite', ats: 'ashby', postedAt: '2026-11-19',
    evidence: [{ kind: 'jd-phrase', visas: ['OPT'], snippet: 'We sponsor visas. F-1 students on OPT are welcome.', matched: 'We sponsor' }], visas: ['OPT'], fit: FIT(1.9) }),
  sj({ id: 'a3', applyUrl: 'https://a.example/3', company: 'Georgia Institute of Technology', title: 'Research Engineer', category: 'Research & science', type: 'Full-time', location: 'Atlanta, GA', workMode: 'onsite', ats: 'workday', postedAt: '2026-11-10',
    evidence: [dolEv(900, 300, 'Georgia Tech Research Corporation')], visas: ['H-1B'], dol: { employer: 'Georgia Tech Research Corporation', filings: 900, entryLevel: 300, medianWage: 70000 } }),
  sj({ id: 'a4', applyUrl: 'https://a.example/4', company: 'Kiss Products', title: 'Product Associate', category: 'Product', type: 'Full-time', location: 'Port Washington, NY', workMode: 'remote', ats: 'workday', postedAt: '2026-11-24',
    evidence: [{ kind: 'jd-phrase', visas: ['H-1B', 'O-1', 'Green card'], snippet: 'Visa Sponsorships (100% paid by the company) i.e., New H-1B, H-1B Transfer, O-1, and Green Card', matched: 'H-1B Transfer' }], visas: ['H-1B', 'O-1', 'Green card'], fit: FIT(3.4) }),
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
  it('/next opens on Community: the hub photo, circles and ways to meet people (Dec 19, 2026)', async () => {
    pathName = '/';
    const { default: Home } = await import('../app/(social)/page');
    await mount(async () => <Home />);
    expect(screen.getByRole('heading', { level: 1, name: 'Your community' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Circles' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Find students/ }).getAttribute('href')).toBe('/people/');
    expect(screen.getByRole('link', { name: /Photo:/ }).getAttribute('href')).toMatch(/^https:\/\/commons\.wikimedia\.org\//); // credited
    expect(replaced).toEqual([]);
  });

  it('/askcaravan is the Ask Caravan conversation, centred welcome first', async () => {
    pathName = '/askcaravan/';
    const { default: Ask } = await import('../app/(social)/askcaravan/page');
    await mount(async () => <Ask />);
    expect(screen.getByRole('heading', { name: 'Ask Caravan' })).toBeTruthy();
    expect(screen.getByText('Welcome to Caravan — Ask Me Anything')).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Try asking' })).getAllByRole('button').map(b => b.textContent)).toEqual(['Things to do nearby', 'Housing & subleases', 'Events this weekend', 'Campus & visa questions']);
    expect(screen.getByRole('textbox', { name: 'Ask Caravan' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ask Caravan/ })).toBeNull(); // no floating Ask button on the page that is the chat
    expect(replaced).toEqual([]);
  });

  it('one bottom tab bar: Community, Feed, [Ask Caravan], Events, Messages; five equal labelled tabs (Dec 19, 2026)', async () => {
    pathName = '/';
    const { PrimaryNav } = await import('../components/nav/PrimaryNav');
    await mount(async () => <PrimaryNav />);
    const nav = screen.getByRole('navigation', { name: 'Caravan' });
    const links = within(nav).getAllByRole('link');
    expect(links.map(a => [a.getAttribute('aria-label') ?? a.textContent, a.getAttribute('href')])).toEqual([['Community', '/'], ['Feed', '/feed/'], ['Ask Caravan', '/askcaravan/'], ['Events', '/events/'], ['Messages', '/messages/']]);
    const on = within(nav).getByRole('link', { name: 'Community' });
    expect(on.getAttribute('aria-current')).toBe('page');
    // Equal full-width tabs (Dec 19, 2026): every tab shows its label; Ask Caravan shows "Ask" and keeps its full name.
    expect(links.map(a => a.textContent)).toEqual(['Community', 'Feed', 'Ask', 'Events', 'Messages']);
    expect(nav.querySelector('ul')!.className).toMatch(/\bgrid-cols-5\b/);
    expect(nav.className).toMatch(/\bw-full\b/);
    expect(within(nav).queryByRole('link', { name: 'Account' })).toBeNull(); // Account and About live in the header
  });

  it('Discover = Events | Jobs | People | Q&A; there is no Chat sub-tab anywhere', async () => {
    const m = await import('../components/nav/navModel');
    expect(m.DISCOVER_TABS.map(t => [t.label, t.href])).toEqual([['Events', '/events/'], ['Jobs', '/jobs/'], ['People', '/people/'], ['Q&A', '/ask/']]);
    expect(m.primaryTabOf('/')).toBe('community');
    expect(m.primaryTabOf('/chat/')).toBe('ai');
    expect(m.primaryTabOf('/askcaravan/')).toBe('ai');
    expect(m.primaryTabOf('/about/')).toBe('about');
    expect(m.PRIMARY_TABS.map(t => t.id)).toEqual(['community', 'feed', 'ai', 'discover', 'messages']);
    expect(m.primaryTabOf('/events/')).toBe('discover');
    expect(m.primaryTabOf('/jobs/?visa=1')).toBe('discover');
    expect(m.primaryTabOf('/connect/')).toBe('discover');
    expect(m.primaryTabOf('/messages/')).toBe('messages');
    expect(m.primaryTabOf('/settings/')).toBe('account');
    expect(m.primaryTabOf('/feed/')).toBe('feed');
    expect(m.primaryTabOf('/eventsx/')).toBeNull();
    expect(m.discoverSubTabOf('/questions/')).toBe('questions');
    pathName = '/ask/';
    const { SocialFrame } = await import('../components/social/SocialFrame');
    await mount(async () => <SocialFrame><p>page</p></SocialFrame>);
    const sub = screen.getByRole('navigation', { name: 'Discover' });
    expect(within(sub).getAllByRole('link').map(a => a.textContent)).toEqual(['Events', 'Jobs', 'People', 'Q&A']);
    expect(within(sub).getByRole('link', { name: 'Q&A' }).getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('navigation', { name: 'Community' })).toBeNull();
  });

  it('white bars (Dec 19, 2026): header and dock are frosted white bars; Ask Caravan gets the lavender wash', async () => {
    pathName = '/feed/';
    const { SocialFrame } = await import('../components/social/SocialFrame');
    const { ToastProvider } = await import('../components/shell/Toast');
    const { ShellProvider } = await import('../components/shell/Shell');
    const ui = () => <ToastProvider><ShellProvider><SocialFrame><p>page</p></SocialFrame></ShellProvider></ToastProvider>;
    const r = render(ui()); await flush();
    expect(screen.getByRole('navigation', { name: 'Caravan' }).className).toMatch(/\bbar-light\b/);
    const header = document.querySelector('header')!;
    expect(header.className).toMatch(/\bbar-light\b/);
    expect(within(header).getByRole('link', { name: 'About Caravan' })).toBeTruthy();
    expect(within(header).getByRole('button', { name: 'Ask Caravan' })).toBeTruthy();
    expect(document.querySelector('.app-frame')!.className).not.toMatch(/ask-tint/);
    r.unmount();
    pathName = '/askcaravan/';
    render(ui()); await flush();
    expect(document.querySelector('.app-frame')!.className).toMatch(/\bask-tint\b/);
  });

  it('Messages tab: one persistent Messages | Marketplace pill in the frame; it survives the page switch and moves at once', async () => {
    const m = await import('../components/nav/navModel');
    expect(m.MESSAGES_TABS.map(t => [t.label, t.href])).toEqual([['Messages', '/messages/'], ['Marketplace', '/market/']]);
    expect(m.primaryTabOf('/market/')).toBe('messages');
    expect(m.primaryTabOf('/market/?q=desk')).toBe('messages');
    expect(m.pageTitleOf('/market/')).toBe('Marketplace');
    expect(m.primaryTabOf('/marketx/')).toBeNull();

    const pill = () => screen.getByRole('navigation', { name: 'Messages and Marketplace' });
    const link = (n: string) => within(pill()).getByRole('link', { name: n });
    pathName = '/messages/'; window.history.replaceState(null, '', '/messages/');
    const { SocialFrame } = await import('../components/social/SocialFrame');
    const { ToastProvider } = await import('../components/shell/Toast');
    const { ShellProvider } = await import('../components/shell/Shell');
    const ui = (page: string) => <ToastProvider><ShellProvider><SocialFrame><p>{page}</p></SocialFrame></ShellProvider></ToastProvider>;
    const r = render(ui('messages page')); await flush();
    expect(screen.getAllByRole('navigation', { name: 'Messages and Marketplace' })).toHaveLength(1);
    expect(within(pill()).getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([['Messages', '/messages/'], ['Marketplace', '/market/']]);
    expect(link('Messages').getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Messages');
    const before = pill();

    // Optimistic: the selection moves on the press, before the next page arrives.
    fireEvent.pointerDown(link('Marketplace'), { button: 0 });
    expect(link('Marketplace').getAttribute('aria-current')).toBe('page');
    expect(link('Messages').getAttribute('aria-current')).toBeNull();

    // The page arrives: same pill element (never re-mounted), new title.
    pathName = '/market/'; window.history.replaceState(null, '', '/market/');
    r.rerender(ui('market page')); await flush();
    expect(pill()).toBe(before);
    expect(link('Marketplace').getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Marketplace');

    // Keyboard: arrows move focus between the two; Space opens like Enter.
    link('Marketplace').focus();
    fireEvent.keyDown(link('Marketplace'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(link('Messages'));
    fireEvent.keyDown(link('Messages'), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(link('Marketplace'));
    const clicked = vi.fn(); link('Messages').addEventListener('click', e => { e.preventDefault(); clicked(); });
    fireEvent.keyDown(link('Messages'), { key: ' ' });
    expect(clicked).toHaveBeenCalledTimes(1);

    // Other tabs have no pill.
    pathName = '/events/'; window.history.replaceState(null, '', '/events/');
    r.rerender(ui('events page')); await flush();
    expect(screen.queryByRole('navigation', { name: 'Messages and Marketplace' })).toBeNull();
  });

  it('Marketplace page: description, then Sell something on its own row; no title or pill of its own', async () => {
    pathName = '/market/'; window.history.replaceState(null, '', '/market/');
    const { MarketPage } = await import('../components/features/MarketPage');
    await mount(async () => <MarketPage />);
    expect(screen.queryByRole('navigation', { name: 'Messages and Marketplace' })).toBeNull();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    const desc = screen.getByText(/Furniture, kitchen basics/);
    const sell = screen.getAllByRole('button', { name: /Sell something/ })[0]!;
    expect(desc.compareDocumentPosition(sell) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('old addresses: bare /discover opens Events; /options opens Community; plain /chat opens Ask Caravan; /chat?q= asks there', async () => {
    const { default: D } = await import('../app/(social)/discover/page');
    render(<D />); await flush();
    const { default: O } = await import('../app/(social)/options/page');
    render(<O />); await flush();
    const { ChatHome } = await import('../components/community/ChatHome');
    window.history.replaceState(null, '', '/chat/');
    render(<ChatHome />); await flush();
    window.history.replaceState(null, '', '/chat/?q=opt%20rules');
    render(<ChatHome />); await flush();
    expect(replaced).toEqual(['/events/', '/', '/askcaravan/', '/askcaravan/?q=opt%20rules']);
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
    expect(existsSync(path.join(app, '(social)/page.tsx'))).toBe(true);
    expect(existsSync(path.join(app, 'page.tsx'))).toBe(false);
    for (const r of ['feed', 'events', 'jobs', 'people', 'ask', 'questions', 'chat', 'messages', 'profile', 'settings', 'discover', 'options']) {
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

  it('shows only your own plans, never example activity; no filter row (Ask Caravan filters)', async () => {
    route = url => url.includes('/api/events') ? { exact: [], total: 0, checkedAt: '2026-12-15', filters: [] } : [];
    const { EventsHub } = await import('../components/social/events/EventsHub');
    await mount(async () => <EventsHub />);
    const plans = screen.getByRole('complementary', { name: 'Your plans' });
    expect(within(plans).getByText(/I’m going/)).toBeTruthy();
    expect(screen.queryByText('Sample')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Kind of event' })).toBeNull();
  });
});

describe('Jobs', () => {
  it('loads the real job file and filters by visa facts', async () => {
    pathName = '/jobs/'; window.history.replaceState(null, '', '/jobs/');
    route = url => url.includes('jobs-sponsored.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    expect(calls.some(c => c.url.endsWith('/data/jobs-sponsored.json'))).toBe(true);
    expect(screen.getByText((_, el) => el?.tagName === 'P' && /^4 of 4 jobs/.test(el.textContent ?? ''))).toBeTruthy();
    expect(screen.getAllByText('214 H-1B filings · 67 entry-level').length).toBeGreaterThan(0);
    expect(screen.getByText('Fit 4.2/5 ·')).toBeTruthy();
    expect(screen.queryByText(/approval/i)).toBeNull();
    // Dec 16, 2026: no pill rows; Ask Caravan sets the same filters, which the board applies from the address.
    expect(screen.queryByRole('group', { name: 'Visa and work authorization' })).toBeNull();
    const { parseAsk, applyParams } = await import('../lib/askFilter');
    const it1 = parseAsk('jobs', 'remote roles that sponsor h-1b');
    expect(it1.kind).toBe('filter');
    expect(applyParams('jobs', '', (it1 as { params: Record<string, string> }).params)).toContain('visa=');
  });

  it('reads filters from the address: universities only', async () => {
    window.history.replaceState(null, '', '/jobs/?visa=university');
    route = url => url.includes('jobs-sponsored.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    const list = screen.getByRole('list', { name: 'Jobs' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByText('Research Engineer')).toBeTruthy();
  });

  it('opens a job on phones and saves it on this device', async () => {
    route = url => url.includes('jobs-sponsored.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    fireEvent.click(screen.getByText('Research Intern').closest('button')!);
    await flush();
    const sheet = screen.getByRole('dialog', { name: 'Research Intern' });
    expect(within(sheet).getByText(/We sponsor visas/)).toBeTruthy();
    expect(within(sheet).getByRole('link', { name: /^Apply/ }).getAttribute('href')).toBe('https://a.example/2');
    fireEvent.click(within(sheet).getByRole('button', { name: /Save role/ }));
    fireEvent.click(within(sheet).getByRole('button', { name: /Request peer intro/ }));
    await flush();
    const st = JSON.parse(window.localStorage.getItem('caravan_v3_state')!);
    expect(st.savedJobs).toEqual(['https://a.example/2']);
    expect(st.peerIntros['https://a.example/2']).toMatch(/^\d{4}-/);
    expect(within(sheet).getByRole('button', { name: /Intro requested/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('On an H-1B: full-time employers that file or sponsor, transfers first', async () => {
    window.history.replaceState(null, '', '/jobs/?for=h1b');
    route = url => url.includes('jobs-sponsored.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    const rows = within(screen.getByRole('list', { name: 'Jobs' })).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain('Product Associate');
    expect(rows[1]!.textContent).toContain('Research Engineer');
    expect(within(rows[0]!).getByText('H-1B transfer')).toBeTruthy();
    expect(screen.getByText((_, el) => el?.tagName === 'P' && /jobs for On an H-1B/.test(el.textContent ?? ''))).toBeTruthy();
    expect(screen.getByText(/files a new petition/)).toBeTruthy();
  });

  it('O-1: only postings that name O-1, with the posting’s own words', async () => {
    pathName = '/jobs/'; window.history.replaceState(null, '', '/jobs/?for=o1');
    route = url => url.includes('jobs-sponsored.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    const list = screen.getByRole('list', { name: 'Jobs' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByText('Posting offers O-1')).toBeTruthy();
  });

  it('tracks where you are with a job in the store, ready for D1', async () => {
    route = url => url.includes('jobs-sponsored.json') ? JOBS : [];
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
  it('signed out: no sample profiles, a sign-in card instead', async () => {
    const { PeopleHub } = await import('../components/social/people/PeopleHub');
    await mount(async () => <PeopleHub />);
    expect(screen.getByText(/Sign in to see Caravan members/)).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Caravan members' })).toBeNull();
    expect(screen.queryByText('Sample')).toBeNull();
    expect(calls.some(c => c.url.includes('/rpc/'))).toBe(false);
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
    const M = (id: string, first: string, o: Record<string, unknown>) => ({ id, first_name: first, last_name: 'K.', country: null, home_city: null, current_city: null, school: null, school_unitid: null,
      degree: null, grad_year: null, major: null, avatar_url: null, bio: null, ask_me_about: null, open_to: null, interests: null, languages: null, contact_handle: null,
      verified: false, state: 'none', request_id: null, request_note: null, hidden: false, ...o });
    route = url => url.includes('/rpc/student_directory') ? [
      M('a', 'Priya', { country: 'India', home_city: 'Pune', current_city: 'New York', school: 'NYU', degree: 'MS', grad_year: '2027' }),
      M('b', 'Ana', { country: 'Brazil', current_city: 'Boston', school: 'MIT', grad_year: '2020' }),
    ] : [];
    const { PeopleHub } = await import('../components/social/people/PeopleHub');
    await mount(async () => <PeopleHub />);
    expect(calls.some(c => c.url.includes('/rpc/student_directory'))).toBe(true);
    const list = () => within(screen.getByRole('list', { name: 'Caravan members' })).getAllByRole('article');
    expect(list()).toHaveLength(2);
    expect(within(list()[0]!).getByText(/Pune, India/).textContent).toMatch(/New York/);
    expect(within(list()[0]!).getByText('MS · Class of 2027')).toBeTruthy();
    // Dec 16, 2026: no dropdowns or chips; Ask Caravan's filters arrive as an event.
    expect(screen.queryByLabelText('Home country')).toBeNull();
    const { broadcastFilter } = await import('../lib/askFilter');
    act(() => broadcastFilter({ section: 'people', params: { country: 'brazil' } }));
    expect(list().map(a => a.getAttribute('aria-label'))).toEqual(['Ana K.']);
    act(() => broadcastFilter({ section: 'people', params: {} }));
    expect(list()).toHaveLength(2);
    act(() => broadcastFilter({ section: 'people', params: { cohort: 'alumni' } }));
    expect(list().map(a => a.getAttribute('aria-label'))).toEqual(['Ana K.']);
    expect(screen.queryByText('Sample')).toBeNull();
  });
});

describe('Questions', () => {
  const ANSWER = { query: 'q', criteria: {}, followUp: false, filters: [], categories: ['general'],
    general: { status: 'answered', answer: 'Apply up to 90 days before your STEM OPT ends.', sources: [], checkedAt: '2026-12-15' } };

  it('posting keeps the question with its stage tags, puts it on the board and gets Caravan’s real answer', async () => {
    route = url => url.includes('/api/search') ? ANSWER : [];
    const { QuestionsHub } = await import('../components/social/questions/QuestionsHub');
    await mount(async () => <QuestionsHub />);
    expect(screen.getByText(/No questions yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'When can I apply for the STEM OPT extension?' }));
    expect((screen.getByLabelText('Your question') as HTMLTextAreaElement).value).toBe('When can I apply for the STEM OPT extension?');
    fireEvent.click(within(screen.getByRole('group', { name: 'Visa stage' })).getByRole('button', { name: 'OPT' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Degree stage' })).getByRole('button', { name: "Master's" }));
    fireEvent.click(screen.getByRole('button', { name: 'Post as @rohan_m' }));
    await flush(); await flush();
    const saved = JSON.parse(window.localStorage.getItem('caravan_v3_state')!);
    expect(saved.questions[0]).toMatchObject({ topic: 'opt', question: 'When can I apply for the STEM OPT extension?', visa: 'OPT', degree: "Master's" });
    expect(calls.find(c => c.url.includes('/api/search'))!.body!.q).toBe("When can I apply for the STEM OPT extension? (OPT, Master's)");
    const sheet = screen.getByRole('dialog', { name: 'When can I apply for the STEM OPT extension?' });
    expect(within(sheet).getByText(/Apply up to 90 days/)).toBeTruthy();
    const first = within(screen.getByRole('list', { name: 'Questions' })).getAllByRole('article')[0]!;
    expect(first.getAttribute('aria-label')).toBe('When can I apply for the STEM OPT extension?');
    expect(within(first).getByText('@rohan_m')).toBeTruthy();
    expect(within(first).getByText('OPT')).toBeTruthy();
  });

  it('no example threads or avatars; the four topics filter your questions', async () => {
    const { caravanStore } = await import('../lib/caravanStore');
    await caravanStore.submitAskQuestion({ topic: 'o1', context: '', question: 'What counts as evidence for an O-1A?' });
    await caravanStore.submitAskQuestion({ topic: 'f1', context: '', question: 'Can I travel during winter break on F-1?' });
    const { QuestionsHub } = await import('../components/social/questions/QuestionsHub');
    await mount(async () => <QuestionsHub />);
    const board = () => within(screen.getByRole('list', { name: 'Questions' })).getAllByRole('article');
    expect(board()).toHaveLength(2);
    expect(screen.queryByText('Sample')).toBeNull();
    expect(document.querySelector('.rounded-full.h-9.w-9')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Filter by topic' })).toBeNull();
    const { broadcastFilter } = await import('../lib/askFilter');
    act(() => broadcastFilter({ section: 'questions', params: { topic: 'h1b' } }));
    expect(board().map(a => a.getAttribute('aria-label'))).toEqual(['What counts as evidence for an O-1A?']);
    expect(calls.filter(c => c.url.includes('/api/search'))).toHaveLength(0);
  });

  it('replies and upvotes stay on this device', async () => {
    const { caravanStore } = await import('../lib/caravanStore');
    const p = await caravanStore.submitAskQuestion({ topic: 'h1b', context: '', question: 'If I change jobs on an H-1B, do I go through the lottery again?' });
    const { QuestionsHub } = await import('../components/social/questions/QuestionsHub');
    await mount(async () => <QuestionsHub />);
    const card = within(screen.getByRole('list', { name: 'Questions' })).getAllByRole('article')[0]!;
    fireEvent.click(within(card).getByRole('button', { name: /0 replies/ }));
    await flush();
    const sheet = screen.getByRole('dialog', { name: /change jobs on an H-1B/ });
    expect(within(sheet).getByText(/No replies yet/)).toBeTruthy();
    fireEvent.click(within(sheet).getByLabelText('Reply without my name'));
    fireEvent.change(within(sheet).getByLabelText('Your reply'), { target: { value: 'Usually not, if you were counted before.' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Reply as Anonymous' }));
    await flush();
    expect(caravanStore.get().threadReplies[p.id]![0]).toMatchObject({ text: 'Usually not, if you were counted before.', anon: true });
    await caravanStore.upvoteAnswer(p.id);
    expect(caravanStore.get().upvotes).toContain(p.id);
    expect(calls.filter(c => c.url.includes('/rpc/') || c.url.includes('/api/search'))).toHaveLength(0);
  });

  it('you can delete your own question', async () => {
    const { caravanStore } = await import('../lib/caravanStore');
    const p = await caravanStore.submitAskQuestion({ topic: 'h1b', context: '', question: 'Can I start a side project on H-1B?' });
    await caravanStore.replyToThread(p.id, 'note to self');
    const { QuestionsHub } = await import('../components/social/questions/QuestionsHub');
    await mount(async () => <QuestionsHub />);
    expect(within(screen.getByRole('list', { name: 'Questions' })).getAllByRole('article')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete your question' }));
    await flush();
    expect(caravanStore.get().questions).toEqual([]);
    expect(caravanStore.get().threadReplies[p.id]).toBeUndefined();
  });

  it('/questions forwards to /ask', async () => {
    const { default: Q } = await import('../app/(social)/questions/page');
    render(<Q />); await flush();
    expect(replaced).toEqual(['/ask/']);
  });
});

describe('Jobs: sponsored-only filters and evidence (Dec 17, 2026)', () => {
  it('filter pills: visa type, work mode and minimum fit, kept in the address', async () => {
    pathName = '/jobs/'; window.history.replaceState(null, '', '/jobs/');
    route = url => url.includes('jobs-sponsored.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    const group = screen.getByRole('group', { name: 'Filter jobs' });
    for (const n of ['All Sponsored', 'H-1B', 'OPT / STEM OPT', 'O-1 / TN', 'Remote', 'Hybrid', 'On-site', 'Any fit', 'Fit 3+', 'Fit 4+'])
      expect(within(group).getByRole('button', { name: new RegExp(`^(✓)?${n.replace(/[+/]/g, m => `\\${m}`)}$`) })).toBeTruthy();
    fireEvent.click(within(group).getByRole('button', { name: /^OPT \/ STEM OPT$/ }));
    await flush();
    expect(replaced.at(-1)).toContain('vt=opt');
  });

  it('applies pills from the address: O-1 / TN + Remote + Fit 3+', async () => {
    window.history.replaceState(null, '', '/jobs/?vt=o1tn&wm=remote&fit=3');
    route = url => url.includes('jobs-sponsored.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    const rows = within(screen.getByRole('list', { name: 'Jobs' })).getAllByRole('listitem');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.textContent).toContain('Product Associate');
  });

  it('Fit 4+ keeps only scored jobs at 4 or more; unscored jobs never pass a fit filter', async () => {
    window.history.replaceState(null, '', '/jobs/?fit=4');
    route = url => url.includes('jobs-sponsored.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    const rows = within(screen.getByRole('list', { name: 'Jobs' })).getAllByRole('listitem');
    expect(rows.map(r => r.textContent)).toEqual([expect.stringContaining('Software Engineer Intern')]);
  });

  it('the detail shows the matched phrase with its visa type and the fit breakdown', async () => {
    window.history.replaceState(null, '', '/jobs/');
    route = url => url.includes('jobs-sponsored.json') ? JOBS : [];
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    fireEvent.click(screen.getByText('Research Intern').closest('button')!);
    await flush();
    const sheet = screen.getByRole('dialog', { name: 'Research Intern' });
    expect(within(sheet).getByText(/Visa type: OPT · matched phrase in the posting/)).toBeTruthy();
    const fit = within(sheet).getByRole('region', { name: 'Fit' });
    expect(fit.textContent).toContain('1.9 / 5');
    expect(fit.textContent).toContain('not your own resume');
    expect(within(sheet).getByRole('link', { name: /^Apply/ }).getAttribute('target')).toBe('_blank');
  });

  it('no fallback to unchecked jobs: a missing file shows the error, not a list', async () => {
    window.history.replaceState(null, '', '/jobs/');
    route = () => new Response('nope', { status: 404 });
    const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
    await mount(async () => <JobsBoard />);
    expect(screen.queryByRole('list', { name: 'Jobs' })).toBeNull();
    expect(calls.some(c => c.url.includes('jobs-f1.json'))).toBe(false);
  });
});
