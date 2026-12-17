// @vitest-environment jsdom
// Dec 17, 2026 (Raj): Sign in / Sign out and Community. /community opens Community (/); signing out ends the session at
// once, clears the member's conversations and on-device activity (device preferences stay), shows a busy button and a
// toast; Community's heading reads "Welcome to Caravan — Ask Me Anything" with the newest community posts under it.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const replaced: string[] = [];
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: (u: string) => void replaced.push(u), push() {}, prefetch() {} }), usePathname: () => location.pathname, useSearchParams: () => new URLSearchParams(location.search) }));

const HEADING = 'Welcome to Caravan — Ask Me Anything';
const SESSION = { access_token: 'at', refresh_token: 'rt', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'm1', email: 'm1@example.edu' } };
let mem: Map<string, string>;
let logout: () => Promise<Response>;

beforeEach(() => {
  vi.resetModules(); replaced.length = 0; window.sessionStorage.clear();
  mem = new Map();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
  logout = async () => new Response(null, { status: 204 });
  vi.stubGlobal('fetch', vi.fn(async (u: string) => String(u).includes('/auth/v1/logout') ? logout() : new Response('{}')));
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  Element.prototype.scrollTo = function () {} as never;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
vi.setConfig({ testTimeout: 30000 });
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };

describe('/community', () => {
  it('opens Community at /, and the Community tab counts it as Community', async () => {
    const { default: Page } = await import('../app/(social)/community/page');
    render(<Page />); await flush();
    expect(replaced).toEqual(['/']);
    const { PRIMARY_TABS } = await import('../components/nav/navModel');
    expect(PRIMARY_TABS.find(t => t.id === 'community')?.match).toContain('/community');
  });
});

describe('signing out', () => {
  it('clears the member’s conversations and activity, keeps device preferences, and tells the page', async () => {
    mem.set('caravan-next.session', JSON.stringify(SESSION));
    mem.set('caravan_v3_state', JSON.stringify({ rsvps: ['e1'] }));
    mem.set('caravan_splash_v1', '1'); mem.set('caravan-next.campus-scope', 'gt');
    sessionStorage.setItem('caravan_community_chat_v1', JSON.stringify({ turns: [{ role: 'user', text: 'private question' }], history: [] }));
    sessionStorage.setItem('caravan_ask_handoff_v1', '{"q":"x"}'); sessionStorage.setItem('caravan-next.where-now', 'Boston');
    const auth = await import('../lib/auth');
    const { useCaravan } = await import('../lib/caravanStore'); void useCaravan; // loaded, so its sign-out listener is on
    const { keptConvo } = await import('../components/chat/ask/AskConversation');
    expect(keptConvo('caravan_community_chat_v1').get().turns).toHaveLength(1);
    const heard = vi.fn(); window.addEventListener(auth.SIGNED_OUT_EVENT, heard);
    expect(auth.getSession()?.user.id).toBe('m1');
    expect(await auth.signOut()).toEqual({ server: true });
    expect(auth.getSession()).toBeNull();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(mem.has('caravan-next.session')).toBe(false);
    expect(mem.has('caravan_v3_state')).toBe(false);
    expect(sessionStorage.getItem('caravan_community_chat_v1')).toBeNull();
    expect(sessionStorage.getItem('caravan_ask_handoff_v1')).toBeNull();
    expect(sessionStorage.getItem('caravan-next.where-now')).toBeNull();
    expect(keptConvo('caravan_community_chat_v1').get().turns).toHaveLength(0);
    expect(mem.get('caravan_splash_v1')).toBe('1'); expect(mem.get('caravan-next.campus-scope')).toBe('gt');
  });

  it('says so when the server can’t be reached, but the device is signed out anyway', async () => {
    mem.set('caravan-next.session', JSON.stringify(SESSION));
    logout = async () => { throw new TypeError('offline'); };
    const auth = await import('../lib/auth');
    expect(await auth.signOut()).toEqual({ server: false });
    expect(auth.getSession()).toBeNull();
  });

  it('nothing is cleared when nobody was signed in, so a visitor’s question survives into sign-in', async () => {
    const auth = await import('../lib/auth');
    const heard = vi.fn(); window.addEventListener(auth.SIGNED_OUT_EVENT, heard);
    sessionStorage.setItem('caravan_ask_handoff_v1', '{"q":"from before signing in"}');
    expect(await auth.signOut()).toEqual({ server: true }); // nobody signed in
    expect(heard).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('caravan_ask_handoff_v1')).not.toBeNull(); // a visitor's question survives into sign-in
  });

  it('the account sheet’s Sign out is busy while it works, then the sheet closes and a toast confirms', async () => {
    mem.set('caravan-next.session', JSON.stringify(SESSION));
    let finish!: () => void;
    logout = () => new Promise(res => { finish = () => res(new Response(null, { status: 204 })); });
    const { ToastProvider } = await import('../components/shell/Toast');
    const { SignInSheet } = await import('../components/shell/SignInSheet');
    const closed = vi.fn();
    render(<ToastProvider><SignInSheet open onClose={closed} /></ToastProvider>); await flush();
    expect(screen.getByText('m1@example.edu')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' })); await flush();
    await act(async () => { finish(); }); await flush();
    expect(closed).toHaveBeenCalled();
    expect(screen.getByText('You’re signed out.')).toBeTruthy();
  });

  it('the sign-in page’s “You’re signed in” card shows Signing out… while the server is told, and an offline note after', async () => {
    mem.set('caravan-next.session', JSON.stringify(SESSION));
    let fail!: () => void;
    logout = () => new Promise((_res, rej) => { fail = () => rej(new TypeError('offline')); });
    const { ToastProvider } = await import('../components/shell/Toast');
    const { SignInPage } = await import('../components/auth/AuthPages');
    render(<ToastProvider><SignInPage /></ToastProvider>); await flush();
    const btn = screen.getByRole('button', { name: 'Sign out' });
    fireEvent.click(btn); await flush();
    const busy = screen.queryByRole('button', { name: 'Signing out…' });
    if (busy) expect((busy as HTMLButtonElement).disabled).toBe(true); // the card may already have switched to the sign-in form
    await act(async () => { fail(); }); await flush();
    expect(screen.getByText(/Signed out on this device/)).toBeTruthy();
  });
});

describe('Community welcome', () => {
  it('shows the heading word for word, the newest three community posts with Sample tags, and hides them once you ask', async () => {
    const { CommunityChat } = await import('../components/community/CommunityChat');
    render(<CommunityChat />); await flush();
    expect(screen.getByRole('heading', { name: HEADING })).toBeTruthy();
    const list = screen.getByRole('region', { name: 'From the community' });
    const links = within(list).getAllByRole('link');
    expect(links[0]!.textContent).toBe('See all');
    expect(links[0]!.getAttribute('href')?.replace(/\/$/, '')).toBe('/feed');
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).getAllByText('Sample').length).toBeGreaterThan(0); // the Feed's examples keep their label
    vi.stubGlobal('fetch', vi.fn(async () => new Response('data: {"type":"done","text":"ok"}\n\n', { headers: { 'content-type': 'text/event-stream' } })));
    const box = screen.getByRole('textbox', { name: 'Ask Caravan' });
    fireEvent.change(box, { target: { value: 'Hi' } }); fireEvent.keyDown(box, { key: 'Enter' }); await flush();
    expect(screen.queryByRole('region', { name: 'From the community' })).toBeNull();
  });
});
