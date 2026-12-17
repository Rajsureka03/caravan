// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace: () => {}, push: () => {} }), usePathname: () => '/chat/' }));

type Any = Record<string, any>;
const calls: { url: string; body: Any | null; method?: string }[] = [];
let reply: (url: string, body: Any | null) => Any | Response = () => ({});
let mem: Map<string, string>;
const MAIN = 'sb-javznbuiujiywzavssiw-auth-token';
const searchRes = (q: string): Any => ({ query: q, criteria: { text: q, categories: ['general'], terms: [], hard: {} }, followUp: false, filters: [], categories: ['general'],
  general: { status: 'answered', answer: 'An answer.', sources: [], checkedAt: '2026-12-15T10:00:00Z' } });

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON', 'anon');
  vi.useFakeTimers();
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
  Element.prototype.scrollIntoView = vi.fn(); window.scrollTo = vi.fn() as never;
  calls.length = 0; reply = (url, b) => (url.endsWith('/api/search') ? searchRes(b?.q ?? 'q') : url.includes('/api/events') ? { exact: [], total: 0, checkedAt: '', filters: [] } : []);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null; calls.push({ url: String(url), body, method: init?.method ?? 'GET' });
    const r = reply(String(url), body); return r instanceof Response ? r : Response.json(r);
  }));
  mem = new Map();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { vi.advanceTimersByTime(1000); await Promise.resolve(); }); };
async function load() {
  const { Workspace } = await import('../components/workspace/Workspace');
  const { ToastProvider } = await import('../components/shell/Toast');
  const { ShellProvider } = await import('../components/shell/Shell');
  render(<ToastProvider><ShellProvider><Workspace /></ShellProvider></ToastProvider>);
  await flush();
}
const send = async (text: string) => {
  fireEvent.change(screen.getByLabelText('Ask Caravan'), { target: { value: text } });
  fireEvent.submit(screen.getByLabelText('Ask Caravan').closest('form')!);
  await flush();
};
const L = (id: string, title: string, extra: Any = {}) => ({ id, seller_id: 's1', seller_first: 'Ana', kind: 'item', school: 'Georgia Institute of Technology', title,
  description: 'In good shape, pick up any evening.', price_cents: 2000, details: { cat: 'furniture', cond: 'Good', area: 'Midtown' }, media: [], status: 'live', created_at: '2026-12-10T10:00:00Z', ...extra });
const LISTINGS = [L('a', 'IKEA desk'), L('b', 'Winter jacket', { price_cents: 0, details: { cat: 'clothes', free: true, cond: 'Like new', area: 'Home Park' } }),
  L('c', 'Nike running shoes', { details: { cat: 'clothes', cond: 'Good' } }), L('d', 'Room in a 2BR', { kind: 'sublease', details: { cat: 'housing' } }),
  L('e', 'Netflix gift card', { details: { cat: 'other' } }), L('f', 'Homemade biryani', { details: { cat: 'food' } })];
const typed = (q: string) => (screen.getByLabelText('Ask Caravan') as HTMLInputElement).value === q;
const signIn = () => mem.set(MAIN, JSON.stringify({ access_token: 'at', refresh_token: 'rt', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'me' } }));

describe('workspace', () => {
  beforeEach(() => {
    const base = reply;
    reply = (url, b) => url.includes('market_listings?status=eq.live') ? LISTINGS : base(url, b);
  });

  it('home is the prompt bar alone: no items, no Archive, no Feed tab, no map', async () => {
    await load();
    expect(screen.getByRole('heading', { name: 'Welcome to Caravan' })).toBeTruthy();
    expect(screen.getByLabelText('Ask Caravan')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Primary Hub for International Students' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Items' })).toBeNull();
    expect(calls.some(c => c.url.includes('market_listings'))).toBe(false);
    expect(screen.queryByRole('button', { name: /Archive/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Feed' })).toBeNull();
    expect(screen.queryByLabelText('Map')).toBeNull();
  });

  it('searching for items opens the Primary Hub: physical items only, with price and category filters', async () => {
    await load();
    await send('all items');
    expect(screen.getByRole('heading', { name: 'Primary Hub for International Students' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Category' })).toBeNull();
    const items = screen.getByRole('list', { name: 'Items' }).textContent!;
    expect(items).toMatch(/IKEA desk/); expect(items).toMatch(/Winter jacket/); expect(items).toMatch(/Nike running shoes/);
    expect(items).not.toMatch(/Room in a 2BR|Netflix gift card|biryani/);
    expect(items).toMatch(/Free/); expect(items).toMatch(/Condition: Good/); expect(items).toMatch(/Pickup: Midtown/);
    // Free vs paid; a category is typed, not tapped
    fireEvent.click(screen.getByRole('button', { name: 'Free' }));
    expect(screen.getByRole('list', { name: 'Items' }).textContent).not.toMatch(/IKEA desk/);
    fireEvent.click(screen.getByRole('button', { name: 'Any price' }));
    await send('shoes');
    expect(screen.getByRole('list', { name: 'Items' }).textContent).toMatch(/^.*Nike running shoes.*$/);
    expect(screen.getByRole('list', { name: 'Items' }).textContent).not.toMatch(/Winter jacket/);
  });

  it('a prompt narrows the Hub, stays in the bar, and Home clears it', async () => {
    await load();
    await send('free winter jacket');
    expect(typed('free winter jacket')).toBe(true);
    expect(document.body.textContent).toMatch(/Items for “free winter jacket”/);
    const items = screen.getByRole('list', { name: 'Items' }).textContent!;
    expect(items).toMatch(/Winter jacket/); expect(items).not.toMatch(/IKEA desk/);
    fireEvent.click(screen.getByRole('button', { name: 'Home' })); await flush();
    expect(typed('')).toBe(true);
    expect(screen.queryByRole('list', { name: 'Items' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Welcome to Caravan' })).toBeTruthy();
  });

  it('no tabs: each prompt opens its own layout, and the box empties after anything but an item search', async () => {
    await load();
    expect(screen.queryByRole('navigation')).toBeNull();
    await send('Diwali events this weekend');
    expect(screen.getByRole('region', { name: 'Event results' })).toBeTruthy();
    expect(screen.queryByLabelText('Search events')).toBeNull();
    expect(calls.some(c => c.url.includes('/api/events') && /diwali/i.test(c.url))).toBe(true);
    expect(typed('')).toBe(true);
    expect(document.body.textContent).toMatch(/Events for “Diwali events this weekend”/);
    await send('free desk');
    expect(typed('free desk')).toBe(true);
    expect(screen.getByRole('heading', { name: 'Primary Hub for International Students' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Category' })).toBeNull();
    await send('I want to sell my desk');
    expect(typed('')).toBe(true);
    expect(document.body.textContent).toMatch(/Selling for “I want to sell my desk”/);
    await send('I offer tutoring in calculus');
    expect(document.body.textContent).toMatch(/Offering services and information isn’t open on Caravan yet/);
  });

  it('browsing shows a mix of posts, events and people, fresh on every browse', async () => {
    await load();
    await send('show me around');
    expect(screen.getByRole('heading', { name: 'Discover' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'From members' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Things to do' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'People to meet' })).toBeTruthy();
    const n = calls.filter(c => c.url.includes('/api/events')).length;
    await send('random stuff');
    expect(screen.getByRole('heading', { name: 'Discover' })).toBeTruthy();
    expect(calls.filter(c => c.url.includes('/api/events')).length).toBe(n + 1);
  });

  it('Ask answers with an informational-only note; leaving it hides and clears the map', async () => {
    const { mapStore } = await import('../lib/maps/store');
    const { handleNewPrompt } = await import('../lib/maps/drawer');
    await load();
    await send('Can I work off campus on F-1?');
    expect(calls.some(c => c.url.endsWith('/api/search') && c.body?.q === 'Can I work off campus on F-1?')).toBe(true);
    expect(screen.getByRole('region', { name: 'Conversation' }).textContent).toMatch(/Can I work off campus/);
    expect(screen.getByRole('note').textContent).toBe("(informational only, not legal or official advice). For your specific situation, talk to your school's international student office (your dso) or an immigration attorney.");
    expect(typed('')).toBe(true);
    expect(screen.getAllByLabelText('Ask Caravan')).toHaveLength(1);
    act(() => { handleNewPrompt('restaurants near me', {}); mapStore.setPins('food', [{ id: 'p', kind: 'place', label: 'X', lat: 33.7, lng: -84.4 }]); });
    await send('find people from India');
    expect(mapStore.get().drawer.open).toBe(false);
    expect(Object.values(mapStore.get().pins).flat()).toHaveLength(0);
    expect(screen.queryByRole('region', { name: 'Conversation' })).toBeNull();
  });

  it('People: near the member’s own city by default, a typed place overrides it, every card says why', async () => {
    signIn();
    const base = reply;
    reply = (url, b) => url.includes('/rpc/student_directory') ? [
      { id: 'p1', first_name: 'Priya', last_name: null, country: 'India', current_city: 'Atlanta', school: 'Emory University', school_unitid: 1, grad_year: '2027', major: 'Biology', avatar_url: null, interests: ['Hiking'], languages: [], verified: true, state: 'none', request_id: null, hidden: false },
      { id: 'p2', first_name: 'Tom', last_name: null, country: 'Kenya', current_city: 'Boston', school: null, school_unitid: null, grad_year: null, major: null, avatar_url: null, interests: [], languages: [], verified: false, state: 'connected', request_id: null, hidden: false, linkedin_url: 'https://www.linkedin.com/in/tom-k' },
    ] : url.includes('/profiles?id=eq.me') ? [{ country: 'India', school: 'Georgia Institute of Technology', school_unitid: 139755, major: 'Computer Science', field: null, grad_year: '2027', languages: [], interests: ['Hiking'], hobbies: [], current_city: 'Atlanta' }] : base(url, b);
    await load();
    await send('find people to meet');
    expect(document.body.textContent).toMatch(/Near you in Atlanta \(your profile city\)/);
    const first = screen.getByRole('list', { name: 'People' }).querySelector('li')!;
    expect(first.textContent).toMatch(/Priya/); expect(first.textContent).toMatch(/On Caravan/);
    expect(first.textContent).toMatch(/Near you in Atlanta/); expect(first.textContent).toMatch(/Also from India/); expect(first.textContent).toMatch(/Both into Hiking/);
    expect(typed('')).toBe(true);
    await send('people in Boston');
    expect(document.body.textContent).toMatch(/Near Boston, as you asked/);
    expect(screen.getByRole('list', { name: 'People' }).querySelector('li')!.textContent).toMatch(/Tom.*In Boston.*Message/);
    expect(screen.getByRole('link', { name: 'Tom on LinkedIn (opens LinkedIn)' }).getAttribute('href')).toBe('https://www.linkedin.com/in/tom-k');
  });

  it('People asks for a city first when the profile has none; saving it shows matches; "online" skips it', async () => {
    signIn();
    const base = reply; let city: string | null = null;
    reply = (url, b) => url.includes('/rpc/student_directory') ? [
      { id: 'p1', first_name: 'Priya', last_name: null, country: 'India', current_city: 'Atlanta', school: null, school_unitid: null, grad_year: null, major: null, avatar_url: null, interests: [], languages: [], verified: false, state: 'none', request_id: null, hidden: false },
    ] : url.includes('/profiles?id=eq.me') ? (b ? (city = b.current_city, []) : [{ country: 'India', school: null, school_unitid: null, major: null, field: null, grad_year: null, languages: [], interests: [], hobbies: [], current_city: city }]) : base(url, b);
    await load();
    await send('find people');
    expect(screen.getByRole('form', { name: 'Your city' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'People' })).toBeNull();
    fireEvent.change(screen.getAllByLabelText('Your city').find(e => e.tagName === 'INPUT')!, { target: { value: '  Atlanta ' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Your city' }));
    await flush();
    expect(calls.some(c => c.method === 'PATCH' && c.url.endsWith('/profiles?id=eq.me') && c.body?.current_city === 'Atlanta')).toBe(true);
    expect(document.body.textContent).toMatch(/Near you in Atlanta \(your profile city\)/);
    expect(screen.getByRole('list', { name: 'People' }).textContent).toMatch(/Priya/);
    city = null;
    await send('people to meet online');
    expect(screen.queryByRole('form', { name: 'Your city' })).toBeNull();
    expect(document.body.textContent).toMatch(/Anywhere, since you asked/);
  });

  it('My history needs sign-in', async () => {
    await load();
    await send('show my past searches');
    expect(screen.getByRole('heading', { name: 'My history' })).toBeTruthy();
    expect(document.body.textContent).toMatch(/Sign in to see your own history/);
  });

  it('My history shows only the member’s own activity', async () => {
    signIn();
    const base = reply;
    reply = (url, b) => url.includes('/rpc/feed_checkins') ? [
      { id: 'p1', author: 'Me', body: 'Found a great study spot', activity: null, place_name: null, created_at: '2026-12-14T10:00:00Z', mine: true },
      { id: 'p2', author: 'Friend', body: 'Friend went to a concert', activity: null, place_name: null, created_at: '2026-12-14T11:00:00Z', mine: false }]
      : url.includes('market_listings?seller_id=eq.me') ? [L('m1', 'My old lamp', { seller_id: 'me', status: 'pending' }), L('x', 'Someone else’s chair')]
      : url.includes('event_registrations?user_id=eq.me') ? [{ event_key: 'k', origin: 'manual', title: 'Career fair', starts_at: '2026-12-20T15:00:00Z', url: null }]
      : base(url, b);
    await load();
    await send('Diwali party');
    await send('my history');
    const txt = screen.getByRole('heading', { name: 'My history' }).closest('section')!.textContent!;
    expect(txt).toMatch(/Found a great study spot/); expect(txt).not.toMatch(/Friend went to a concert/);
    expect(txt).toMatch(/My old lamp/); expect(txt).not.toMatch(/Someone else’s chair/);
    expect(txt).toMatch(/Career fair/); expect(txt).toMatch(/Diwali party/);
    expect(calls.some(c => c.url.includes('market_listings?seller_id=eq.me'))).toBe(true);
    expect(calls.some(c => c.url.includes('event_registrations?user_id=eq.me'))).toBe(true);
    // Search again re-routes the old prompt
    fireEvent.click(screen.getAllByRole('button', { name: /Search again/ }).find(b => b.closest('li')!.textContent!.includes('Diwali party'))!); await flush();
    expect(screen.getByRole('region', { name: 'Event results' })).toBeTruthy();
  });

  it('keeps each account’s archive separate', async () => {
    const { archive } = await import('../lib/archive');
    archive.addSearch('guest search');
    mem.set(MAIN, JSON.stringify({ access_token: 'at', refresh_token: 'rt', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u9' } }));
    vi.resetModules();
    const a2 = (await import('../lib/archive')).archive;
    expect(a2.get().searches.map(s => s.q)).toEqual([]);
  });
});

describe('one sign-in for both apps', () => {
  const MAIN_S = (exp: number, rt = 'rt1') => JSON.stringify({ access_token: 'at1', refresh_token: rt, expires_at: exp, token_type: 'bearer', user: { id: 'u1', email: 'a@school.edu', role: 'authenticated' } });

  it('uses the main app’s session when /next has none, and refreshes it in place', async () => {
    mem.set(MAIN, MAIN_S(Math.floor(Date.now() / 1000) - 10));
    reply = url => (url.includes('grant_type=refresh_token') ? { access_token: 'at2', refresh_token: 'rt2', expires_in: 3600, user: { id: 'u1' } } : []);
    const auth = await import('../lib/auth');
    expect(auth.getSession()?.user.id).toBe('u1');
    expect(auth.getSession()?.shared).toBe(true);
    expect(await auth.accessToken()).toBe('at2');
    const main = JSON.parse(mem.get(MAIN)!);
    expect(main).toMatchObject({ access_token: 'at2', refresh_token: 'rt2', token_type: 'bearer' });
    expect(main.user.role).toBe('authenticated');      // the main app's own fields are kept
    expect(mem.has('caravan-next.session')).toBe(false); // no second copy of the tokens
  });

  it('takes the main app’s newer tokens instead of refreshing with an old one', async () => {
    mem.set(MAIN, MAIN_S(Math.floor(Date.now() / 1000) + 3600));
    const auth = await import('../lib/auth');
    expect(auth.getSession()?.refresh_token).toBe('rt1');
    mem.set(MAIN, JSON.stringify({ ...JSON.parse(MAIN_S(Math.floor(Date.now() / 1000) + 3600, 'rt9')), access_token: 'at9' }));
    expect(await auth.accessToken()).toBe('at9');
    expect(calls.some(c => c.url.includes('grant_type'))).toBe(false);
  });

  it('a /next sign-in wins over the main app’s, and signing out of a shared session signs out both', async () => {
    mem.set(MAIN, MAIN_S(Math.floor(Date.now() / 1000) + 3600));
    mem.set('caravan-next.session', JSON.stringify({ access_token: 'n', refresh_token: 'nr', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u2' } }));
    let auth = await import('../lib/auth');
    expect(auth.getSession()?.user.id).toBe('u2');
    mem.delete('caravan-next.session'); vi.resetModules();
    auth = await import('../lib/auth');
    await auth.signOut();
    expect(mem.has(MAIN)).toBe(false);
    expect(auth.getSession()).toBeNull();
  });
});
