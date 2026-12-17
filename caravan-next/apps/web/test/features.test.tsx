// @vitest-environment jsdom
// The typing bar is the computer layout (1024px and up); phones get the swipe handle (test/ask-swipe.test.tsx).
import { act, cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let path = '/events/';
// These tests exercise the pill filters, so they switch the pill rows back on.
vi.mock('@/lib/uiFlags', () => ({ SHOW_FILTER_PILLS: true }));
vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace: (u: string) => void replaced.push(u), push: (u: string) => void pushed.push(u) }), usePathname: () => path }));
const pushed: string[] = [], replaced: string[] = [];

type Any = Record<string, any>;
const calls: { url: string; method: string; body: Any | null; auth: string | null }[] = [];
let route: (url: string, body: Any | null) => unknown = () => [];

const SESSION = { access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'me-1', email: 'x@example.edu' },
  profile: { first_name: 'Ana', school: 'Georgia Institute of Technology', school_unitid: 139755, show_in_community: true, country: 'India', languages: [], major: 'Computer Science', current_city: 'Atlanta' } };

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON', 'anon');
  calls.length = 0; route = () => [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : null;
    const h = new Headers(init?.headers);
    calls.push({ url: String(url), method: init?.method ?? 'GET', body, auth: h.get('authorization') });
    const r = route(String(url), body);
    return r instanceof Response ? r : Response.json(r);
  }));
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce') || q.includes('1024px'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const signIn = () => window.localStorage.setItem('caravan-next.session', JSON.stringify(SESSION));
const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
async function mount(ui: () => Promise<React.ReactElement>) {
  const { ToastProvider } = await import('../components/shell/Toast');
  const { ShellProvider } = await import('../components/shell/Shell');
  const el = await ui();
  render(<ToastProvider><ShellProvider>{el}</ShellProvider></ToastProvider>);
  await flush();
}

describe('event registration keys', () => {
  it('match the main app and the event-sync function', async () => {
    const { erKeys } = await import('../components/features/EventsPage');
    expect(erKeys('https://www.eventbrite.com/e/diwali-night-tickets-123456789012', 'Diwali Night', '2026-12-19T23:00:00Z')[0]).toBe('eb:123456789012');
    expect(erKeys('https://www.meetup.com/atl-lang/events/301234567/', 'Lang', '2026-12-19T23:00:00Z')[0]).toBe('mu:301234567');
    expect(erKeys('https://gatech.campusgroups.com/rsvp?id=88123', 'X', '2026-12-19T23:00:00Z')[0]).toBe('cg:gatech.campusgroups.com:88123');
    expect(erKeys('https://Calendar.Example.edu/Event/Fall-Fair/', 'Fall Fair', '2026-12-19T23:00:00Z')).toEqual(['u:calendar.example.edu/event/fall-fair', 't:fall fair|2026-12-19']);
  });
});

describe('navigation', () => {
  it('the persistent Ask bar opens the conversation in a bottom drawer (Escape closes it), and is not shown on Chat itself', async () => {
    path = '/events/';
    await mount(async () => <div />);
    expect(screen.getByRole('search', { name: 'Ask Caravan' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Ask Caravan' }));
    await flush();
    const panel = screen.getByRole('dialog', { name: 'Ask Caravan' });
    expect(within(panel).getByLabelText('Ask Caravan')).toBeTruthy();
    expect(within(panel).getByText('Filtering Events')).toBeTruthy();
    // Dec 16, 2026: a bottom-third drawer over the page, not a page change: no backdrop, no modal, no full-page link.
    expect(panel.getAttribute('aria-modal')).toBeNull();
    expect(panel.style.height).toBe('34vh');
    expect(within(panel).queryByRole('link', { name: 'Open Ask Caravan in Chat' })).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ask Caravan' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Open Ask Caravan' })).toBeTruthy();
    cleanup(); path = '/chat/';
    await mount(async () => <div />);
    expect(screen.queryByRole('search', { name: 'Ask Caravan' })).toBeNull();
  });
});

describe('Marketplace', () => {
  const LIVE = [{ id: 'l1', seller_id: 's1', seller_first: 'Raj', kind: 'item', school: 'Georgia Tech', title: 'Bowl', description: 'Ceramic bowl, barely used.', price_cents: 1000,
    details: { cat: 'kitchen', cond: 'Good', area: 'Midtown' }, media: [{ id: 's1/a.jpg', type: 'image', url: 'https://db.example/a.jpg' }], status: 'live', created_at: new Date().toISOString() }];
  it('shows live listings to everyone and asks a signed-out visitor to sign in before messaging', async () => {
    route = url => url.includes('market_listings') ? LIVE : [];
    path = '/market/';
    await mount(async () => { const { MarketPage } = await import('../components/features/MarketPage'); return <MarketPage />; });
    expect(calls[0]!.url).toContain('market_listings?status=eq.live');
    expect(calls[0]!.auth).toBeNull();   // anyone may read live listings
    fireEvent.click(screen.getByRole('button', { name: /Bowl/ }));
    await flush();
    expect(screen.getByText('Midtown')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Message Raj' }));
    await flush();
    expect(pushed.at(-1)).toBe('/signin/');   // to the Sign in page; afterwards Welcome Back
  });
  it('messages the seller as the member, through send_message', async () => {
    signIn();
    route = url => url.includes('rpc/send_message') ? 'msg-id' : url.includes('status=eq.live') ? LIVE : [];
    await mount(async () => { const { MarketPage } = await import('../components/features/MarketPage'); return <MarketPage />; });
    fireEvent.click(screen.getByRole('button', { name: /Bowl/ })); await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Message Raj' })); await flush();
    expect((screen.getByLabelText('Message') as HTMLTextAreaElement).value).toContain('Bowl');
    fireEvent.click(screen.getByRole('button', { name: 'Send' })); await flush();
    const sent = calls.find(c => c.url.endsWith('rpc/send_message'))!;
    expect(sent.body).toMatchObject({ p_to: 's1' });
    expect(sent.auth).toBe('Bearer tok');
  });
  it('won’t submit a listing without a photo, a price and a description', async () => {
    signIn();
    await mount(async () => { const { MarketPage } = await import('../components/features/MarketPage'); return <MarketPage />; });
    fireEvent.click(screen.getAllByRole('button', { name: 'Sell something' })[0]!); await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' })); await flush();
    expect(screen.getByRole('alert').textContent).toBe('Add at least one photo.');
    expect(calls.some(c => c.url.includes('submit_listing'))).toBe(false);
  });
});

describe('People', () => {
  const ROWS = [
    { id: 'p1', first_name: 'Sam', last_name: 'K', country: 'India', school: 'Georgia Institute of Technology', school_unitid: 139755, major: 'Computer Science', grad_year: '2027', verified: true,
      state: 'incoming', request_id: 'r1', request_note: 'Hi from CS!', hidden: false, open_to: ['coffee'], languages: [], ask_me_about: [], interests: [] },
    { id: 'p2', first_name: 'Lee', last_name: 'W', country: 'Korea', school: 'Emory University', school_unitid: 1, major: 'Biology', verified: false, state: 'none', hidden: false, open_to: [], languages: [], ask_me_about: [], interests: [] },
    { id: 'p3', first_name: 'Hidden', last_name: 'X', state: 'none', hidden: true, open_to: [], languages: [], ask_me_about: [], interests: [] },
  ];
  it('asks a signed-out visitor to sign in and never loads the directory', async () => {
    await mount(async () => { const { PeoplePage } = await import('../components/features/PeoplePage'); return <PeoplePage />; });
    expect(screen.getByText('Sign in to see Caravan members and connect with them.')).toBeTruthy();
    expect(calls.length).toBe(0);
  });
  it('shows members who chose to be shown, answers requests and sends new ones with a note', async () => {
    signIn();
    route = url => url.endsWith('rpc/student_directory') ? ROWS : url.endsWith('rpc/send_connection_request') ? 'pending' : null;
    await mount(async () => { const { PeoplePage } = await import('../components/features/PeoplePage'); return <PeoplePage />; });
    expect(screen.queryByText(/Hidden/)).toBeNull();
    expect(screen.getByRole('heading', { name: /Requests for you/ })).toBeTruthy();
    expect(screen.getAllByText('“Hi from CS!”').length).toBeGreaterThan(0);
    expect(screen.getAllByText('From India (on their profile)').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'My school' })); await flush();
    expect(screen.queryByText('Lee W')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'My school' })); await flush();
    fireEvent.click(screen.getAllByRole('button', { name: 'Accept' })[0]!); await flush();
    expect(calls.find(c => c.url.endsWith('rpc/respond_connection_request'))!.body).toEqual({ p_id: 'r1', p_accept: true });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' })); await flush();
    fireEvent.change(screen.getByLabelText(/Add a note/), { target: { value: 'Hi Lee!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send request' })); await flush();
    expect(calls.find(c => c.url.endsWith('rpc/send_connection_request'))!.body).toEqual({ p_to: 'p2', p_note: 'Hi Lee!' });
    expect(screen.getAllByText('Request sent').length).toBeGreaterThan(0);
  });
});

describe('Feed', () => {
  it('shows members’ posts, likes them and refuses links in a new post', async () => {
    signIn();
    const POST = { id: 'f1', user_id: 'u2', author: 'Mia R.', avatar_url: null, kind: 'tip', body: 'MARTA day passes are cheaper at the station.', media: [], created_at: new Date().toISOString(),
      likes: 2, liked: false, comments: 1, mine: false, place_name: null, neighborhood: null, city: 'Atlanta', school: 'Georgia Institute of Technology', tags: [], event_title: null, activity: null };
    route = url => url.endsWith('rpc/feed_checkins') ? [POST] : url.endsWith('rpc/toggle_feed_like') ? 3 : [];
    await mount(async () => { const { FeedPage } = await import('../components/features/FeedPage'); return <FeedPage />; });
    expect(screen.getByText('MARTA day passes are cheaper at the station.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Like/ })); await flush();
    expect(calls.find(c => c.url.endsWith('rpc/toggle_feed_like'))!.body).toEqual({ p_id: 'f1' });
    expect(screen.getByRole('button', { name: /Liked/ }).textContent).toContain('3');
    fireEvent.click(screen.getByRole('button', { name: 'New post' })); await flush();
    fireEvent.change(screen.getByLabelText('What’s happening'), { target: { value: 'see www.example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post' })); await flush();
    expect(screen.getByRole('alert').textContent).toBe('Links can’t be posted here.');
    expect(calls.some(c => c.url.includes('feed_checkin_create'))).toBe(false);
  });
});

describe('Ask Caravan answers (intents)', () => {
  const L = (o: Any) => ({ id: 'l1', seller_id: 's1', seller_first: 'Raj', kind: 'item', school: null, title: 'IKEA desk', description: 'White desk, sturdy', price_cents: 4000,
    details: { cat: 'furniture', cond: 'Good', area: 'Midtown' }, media: [], status: 'live', created_at: '2026-12-10T00:00:00Z', ...o });
  it('buying: asks budget, condition and handoff, then shows what fits and messages the seller', async () => {
    signIn();
    route = url => url.includes('market_listings') ? [L({}), L({ id: 'l2', title: 'Standing desk', price_cents: 15000, details: { cat: 'furniture', cond: 'Like new' } }), L({ id: 'l3', title: 'Bike', description: 'Road bike, new tires', details: { cat: 'bikes' } })] : [];
    const { BuyFlow } = await import('../components/chat/IntentFlows');
    await mount(async () => <BuyFlow item="desk" />);
    expect(screen.getByText('Budget')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Under \$50/ }));
    fireEvent.click(screen.getByRole('button', { name: /Any condition/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Ask for delivery' }));
    await flush();
    const list = screen.getByRole('list', { name: 'Listings' });
    expect(list.textContent).toContain('IKEA desk');
    expect(list.textContent).not.toMatch(/Standing desk|Bike/);
    fireEvent.click(within(list).getByRole('button', { name: /Message Raj/ })); await flush();
    expect((screen.getByLabelText('Message') as HTMLTextAreaElement).value).toContain('Could you deliver it?');
  });
  it('buying something nobody lists says so in one line', async () => {
    route = url => url.includes('market_listings') ? [L({})] : [];
    const { BuyFlow } = await import('../components/chat/IntentFlows');
    await mount(async () => <BuyFlow item="piano" />);
    expect(document.body.textContent).toContain('No listings for “piano” right now.');
  });
  it('selling: one question at a time, then review', async () => {
    signIn();
    const { SellFlow } = await import('../components/chat/IntentFlows');
    await mount(async () => <SellFlow item="desk" />);
    expect(screen.getByText('Category')).toBeTruthy();   // the item came from the question
    expect(screen.getByRole('button', { name: 'Furniture' }).getAttribute('aria-pressed')).toBe('true');   // guessed
    fireEvent.click(screen.getByRole('button', { name: 'Furniture' }));
    fireEvent.click(screen.getByRole('button', { name: 'Good' }));
    fireEvent.click(screen.getByRole('button', { name: 'It’s free' }));
    expect(screen.getByText('Pickup')).toBeTruthy();
  });
  it('people: members with what you share, and Connect sends a request', async () => {
    signIn();
    route = url => url.includes('student_directory') ? [
      { id: 'a', first_name: 'Asha', last_name: 'K', country: 'India', school: 'Georgia Institute of Technology', school_unitid: 139755, major: 'Computer Science', languages: ['Hindi'], interests: ['Hiking'], hobbies: [], state: 'none', hidden: false, verified: true },
      { id: 'b', first_name: 'Ben', last_name: 'L', country: 'Brazil', school: 'Emory', school_unitid: 1, major: 'Math', languages: [], interests: [], hobbies: [], state: 'none', hidden: false, verified: false },
    ] : url.includes('profiles?id=eq.me-1') ? [{ country: 'India', school_unitid: 139755, school: 'Georgia Institute of Technology', major: 'Computer Science', languages: ['Hindi'], interests: ['hiking'], hobbies: [] }]
      : url.includes('send_connection_request') ? 'sent' : [];
    const { PeopleMatches } = await import('../components/chat/IntentFlows');
    await mount(async () => <PeopleMatches want={{ sameCountry: true }} />);
    const list = screen.getByRole('list', { name: 'Members' });
    expect(list.textContent).toContain('Asha');
    expect(list.textContent).not.toContain('Ben');
    expect(within(list).getByRole('list', { name: 'In common' }).textContent).toMatch(/From India.*Georgia Institute of Technology.*Computer Science.*Speaks Hindi.*Hiking/);
    fireEvent.click(within(list).getByRole('button', { name: 'Connect' })); await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Send request' })); await flush();
    expect(calls.some(c => c.url.includes('send_connection_request') && c.body?.p_to === 'a')).toBe(true);
    expect(list.textContent).toContain('Request sent');
  });
});
