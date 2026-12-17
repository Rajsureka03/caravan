// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answer, route } from '../components/chat/agents';

vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace: () => {}, push: () => {} }), usePathname: () => '/chat/' }));

describe('chat agents', () => {
  it('routes visa words to the visa navigator, never "options" or "optical"', () => {
    expect(route('How does OPT work?')).toBe('visa');
    expect(route('what about my F-1 status')).toBe('visa');
    expect(route('housing options near campus')).toBe('housing');
    expect(route('optical engineering jobs')).not.toBe('visa');
  });
  it('routes housing, community and guide questions', () => {
    expect(route('Where should I live near campus?')).toBe('housing');
    expect(route('Find people from home near me')).toBe('community');
    expect(route('Any cultural meetups this month?')).toBe('community');
    expect(route('Bank account and credit basics')).toBe('guide');
    expect(route('zzz qqq')).toBe('none');
  });
  it('visa answers point to the DSO and never promise dates', () => {
    const a = answer('when can I apply for OPT');
    expect(a.intro).toMatch(/DSO/);
    expect(a.intro).not.toMatch(/\d+ days/);
  });
  it('housing answers name no invented roommates', () => {
    expect(answer('Where should I live near campus?').intro).toBe('Here are three areas students compare near Georgia Tech.');
  });
});


/* ---- /api/search fixtures: the shapes the search Worker returns ---- */
type Any = Record<string, any>;
const calls: { url: string; body: Any | null }[] = [];
let reply: (body: Any | null) => Any | Response = () => ({});
const base = (o: Any): Any => ({ query: 'q', criteria: { text: 'q', categories: ['general'], terms: [], hard: {} }, followUp: false, filters: [], categories: ['general'],
  general: { status: 'off', answer: '', sources: [], checkedAt: '2026-12-14T15:00:00Z' }, ...o });
const EVENT = (o: Any = {}): Any => ({ id: 'e1', title: 'Diwali Night', start: '2026-12-19T23:00:00Z', end: 'Not specified', venue: 'Not specified', cost: 'Free', online: 'In person',
  host: 'Indian Students Association', school: 'Georgia Institute of Technology', city: 'Atlanta, GA', url: 'https://gatech.campuslabs.com/engage/event/1', summary: null, tags: [],
  sources: [{ name: 'Campus Engage', url: 'https://gatech.campuslabs.com/engage/event/1' }], checkedAt: '2026-12-11T23:02:28Z', cancelled: false, ...o });
const IMM: Any = { status: 'answered', question: 'Can I work off campus on F-1?', shortAnswer: 'Only with authorization such as CPT or OPT.',
  eligibility: ['Maintain F-1 status'], considerations: [], university: ['Talk to OIE ISSS'],
  sources: [{ url: 'https://www.uscis.gov/opt', title: 'OPT for F-1 students', host: 'www.uscis.gov', official: true }], lastVerified: '2026-12-14T15:00:00Z', school: { name: 'Georgia Tech', domain: 'gatech.edu' } };

describe('chat page', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    Element.prototype.scrollIntoView = vi.fn();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
    calls.length = 0; reply = () => base({});
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : null; calls.push({ url: String(url), body });
      const r = reply(body); return r instanceof Response ? r : Response.json(r);
    }));
    const mem = new Map<string, string>();
    Object.defineProperty(window, 'localStorage', { configurable: true, value: {
      getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)),
      removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
  beforeEach(async () => { (await import('../components/sections/AskSection')).resetAsk(); });

  const load = async () => {
    const { AskSection: ChatPage } = await import('../components/sections/AskSection');
    const { ToastProvider } = await import('../components/shell/Toast');
    const { ShellProvider } = await import('../components/shell/Shell');
    render(<ToastProvider><ShellProvider><ChatPage /></ShellProvider></ToastProvider>);
  };
  const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { vi.advanceTimersByTime(1000); await Promise.resolve(); }); };
  const send = async (text: string) => {
    fireEvent.change(screen.getByLabelText('Ask Caravan'), { target: { value: text } });
    fireEvent.submit(screen.getByLabelText('Ask Caravan').closest('form')!);
    await flush();
  };
  const convo = () => screen.getByRole('region', { name: 'Conversation' });
  const searches = () => calls.filter(c => c.url.endsWith('/api/search'));

  it('opens on the search bar alone with the universal placeholder', async () => {
    await load();
    expect(screen.queryByRole('navigation', { name: 'Sections' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Quick replies' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Conversation' })).toBeNull();
    expect(screen.queryByText(/Sample data/)).toBeNull();
    expect(screen.getByLabelText('Ask Caravan').getAttribute('placeholder')).toBe('Find people, events, or answers...');   // short form on phones
  });

  it('blocks text that looks like a card number and never sends it', async () => {
    await load();
    await send('my card is 4111 1111 1111 1111');
    expect(screen.getByRole('alert').textContent).toMatch(/card or account number/);
    expect(screen.queryByRole('region', { name: 'Conversation' })).toBeNull();
    expect(searches().length).toBe(0);
  });

  it('shows an immigration answer in the fixed structure with official sources only', async () => {
    reply = () => base({ categories: ['immigration'], immigration: IMM, general: undefined });
    await load();
    await send('Can I work off campus on F-1?');
    const c = convo();
    // Short paragraphs, no bullet lists, no headings inside the answer.
    const card = within(c).getByRole('article', { name: 'Can I work off campus on F-1?' });
    expect([...card.querySelectorAll('ul, ol')].filter(l => !l.closest('details')).length).toBe(0);
    expect([...card.querySelectorAll(':scope > p')].map(p => p.textContent)).toEqual(['Only with authorization such as CPT or OPT.', 'Maintain F-1 status', 'Talk to OIE ISSS', expect.any(String)]);
    // Sources sit in a menu that starts collapsed; it opens into the links.
    const menu = card.querySelector('details')!;
    expect(menu.open).toBe(false);
    expect(menu.querySelector('summary')!.textContent).toBe('Sources & links (1)');
    expect(within(c).getByRole('link', { name: /OPT for F-1 students/ }).getAttribute('href')).toBe('https://www.uscis.gov/opt');
    expect(card.querySelector('[role=note]')!.textContent).toBe("(informational only, not legal or official advice). For your specific situation, talk to your school's international student office (your dso) or an immigration attorney.");
  });

  it('filters a long source list by title or site, and by official or other', async () => {
    const src = (t: string, host: string, official: boolean) => ({ url: `https://${host}/${t.replace(/\W+/g, '-')}`, title: t, host, official });
    reply = () => base({ categories: ['general'], general: { status: 'answered', answer: 'Apply online with transcripts and test scores.\n\nInternational applicants also send proof of funds.', checkedAt: '2026-12-15T10:00:00Z',
      sources: [src('First-year application', 'admission.gatech.edu', true), src('International applicants', 'admission.gatech.edu', true), src('Visa basics', 'www.uscis.gov', true), src('Student forum thread', 'reddit.com', false)] } });
    await load();
    await send('What do I need to apply to gatech');
    const c = convo();
    expect([...c.querySelectorAll('article > p')].slice(0, 2).map(p => p.textContent)).toEqual(['Apply online with transcripts and test scores.', 'International applicants also send proof of funds.']);
    const menu = c.querySelector('details')!;
    expect(menu.open).toBe(false);
    fireEvent.click(menu.querySelector('summary')!);
    fireEvent.change(within(menu).getByLabelText('Filter sources'), { target: { value: 'international' } });
    expect(within(menu).getAllByRole('link').map(a => a.textContent)).toEqual(['International applicants']);
    fireEvent.change(within(menu).getByLabelText('Filter sources'), { target: { value: '' } });
    fireEvent.click(within(menu).getByRole('button', { name: 'Other' }));
    expect(within(menu).getAllByRole('link').map(a => a.textContent)).toEqual(['Student forum thread']);
  });

  it('never shows an immigration answer it could not verify', async () => {
    reply = () => base({ categories: ['immigration'], immigration: { ...IMM, status: 'unverified', shortAnswer: '', sources: [] }, general: undefined });
    await load();
    await send('Can I work off campus on F-1?');
    expect(convo().textContent).toMatch(/couldn’t confirm this from official/);
    expect(screen.queryByRole('article', { name: 'Can I work off campus on F-1?' })).toBeNull();
  });

  it('answers people and events together, keeps exact and related apart, and says Not specified', async () => {
    reply = () => base({ categories: ['people', 'events'], general: undefined,
      people: { signedIn: false, exact: [], related: [], publicProfiles: [] },
      events: { exact: [EVENT()], related: [EVENT({ id: 'e2', title: 'Diwali Gala', why: 'In Atlanta, not listed by Georgia Tech' })], web: [], total: 1, checkedAt: '2026-12-11T23:02:28Z', place: 'Georgia Tech' } });
    await load();
    await send('Indian students at Georgia Tech and Diwali events');
    const c = convo();
    expect(within(c).getByRole('heading', { name: 'People' })).toBeTruthy();
    expect(c.textContent).toContain('Sign in to search Caravan members.');
    expect(within(c).getByRole('list', { name: 'Events' }).textContent).toContain('Diwali Night');
    expect(within(c).getByRole('list', { name: 'Related events' }).textContent).toContain('In Atlanta, not listed by Georgia Tech');
    expect(within(c).getAllByText('Not specified').length).toBeGreaterThan(0);
    expect(c.textContent).toContain('end time not specified');
  });

  it('labels Caravan members and public profiles differently', async () => {
    reply = () => base({ categories: ['people'], general: undefined, people: { signedIn: true, related: [],
      exact: [{ kind: 'member', id: 'm1', name: 'Sam K', school: 'Georgia Institute of Technology', major: 'Computer Science', gradYear: '2027', country: 'India', city: 'Atlanta',
        languages: [], askMeAbout: [], openTo: [], verified: true, avatarUrl: null, connection: 'none', matched: ['From India (on their profile)'] }],
      publicProfiles: [{ kind: 'public', name: 'Dr. Lee', title: 'Professor', department: 'School of Computer Science', organization: 'Georgia Tech', url: 'https://www.cc.gatech.edu/people/lee', sourceHost: 'www.cc.gatech.edu' }] } });
    await load();
    await send('computer science professors at Georgia Tech');
    const c = convo();
    expect(c.textContent).toContain('Caravan member');
    expect(c.textContent).toContain('Public profile · not a Caravan member');
    expect(c.textContent).toContain('From India (on their profile)');
    const connect = within(c).getAllByRole('button', { name: /^Connect$/ });
    expect(connect.length).toBe(1);   // only the member can be connected with
    fireEvent.click(connect[0]!); await flush();
    expect(screen.getByRole('dialog', { name: 'Connect with Sam' })).toBeTruthy();   // connects right here, no page change
  });

  it('sends the last criteria with a follow-up and shows the kept filters; Clear filters starts fresh', async () => {
    const crit = { text: 'Diwali events at Georgia Tech', categories: ['events'], terms: ['diwali'], hard: { school: { unitid: 139755 } } };
    reply = b => base({ categories: ['events'], general: undefined, criteria: crit, followUp: !!b?.context, filters: b?.context ? ['Free', 'Georgia Tech'] : ['Georgia Tech'],
      events: { exact: [EVENT()], related: [], web: [], total: 1, checkedAt: '2026-12-11T23:02:28Z', place: 'Georgia Tech' } });
    await load();
    await send('Diwali events at Georgia Tech');
    expect(searches()[0]!.body!.context).toBeNull();
    await send('only free ones');
    expect(searches()[1]!.body!.context).toEqual(crit);
    expect(searches()[1]!.body!.history).toEqual(['Diwali events at Georgia Tech']);
    expect(convo().textContent).toContain('Filters: Free · Georgia Tech (kept from your last search)');
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' }).at(-1)!);
    await send('career fair');
    expect(searches()[2]!.body!.context).toBeNull();
  });

  it('says so plainly when search is unreachable', async () => {
    reply = () => new Response('{}', { status: 500 });
    await load();
    await send('best way to send money home');
    expect(convo().textContent).toContain('Search isn’t reachable right now');
  });

  it('answers Marketplace only as buying or selling, with no helper copy', async () => {
    await load();
    await send('Marketplace');
    expect(convo().textContent).toContain('Buying or selling?');
    expect(within(convo()).getByRole('button', { name: 'Buy something' })).toBeTruthy();
    expect(convo().textContent).not.toMatch(/Furniture, kitchen basics|Open the Marketplace/);
    await send('cheap desk under $50');
    expect(searches().length).toBe(0);
    expect(convo().textContent).toContain('Let’s find you a desk.');
  });

  it('routes screen questions to their answer', async () => {
    const { moduleFor } = await import('../components/chat/ChatModules');
    expect(moduleFor('Marketplace')).toBe('market');
    expect(moduleFor('any events this weekend?')).toBe('events');
    expect(moduleFor('Arrival checklist')).toBe('checklist');
    expect(moduleFor('my circles')).toBe('people');
    expect(moduleFor('How does OPT work?')).toBeNull();
  });

  it('opens old links as answers: #market as Marketplace, #circles as People & groups (real members only)', async () => {
    reply = () => base({ categories: ['people'], general: undefined, people: { signedIn: false, exact: [], related: [], publicProfiles: [] } });
    window.history.replaceState(null, '', '/chat/#market');
    await load(); await flush();
    expect(convo().textContent).toContain('Buying or selling?');
    cleanup();
    window.history.replaceState(null, '', '/chat/#circles');
    await load(); await flush();
    expect(convo().textContent).toContain('People & groups');
    expect(convo().textContent).toContain('Sign in to find people you have things in common with.');
    expect(convo().textContent).not.toMatch(/Priya|Ananya|Small groups/);
    window.history.replaceState(null, '', '/');
  });
});
