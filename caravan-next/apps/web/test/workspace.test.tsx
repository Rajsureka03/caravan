// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace: () => {}, push: () => {} }), usePathname: () => '/chat/' }));

type Any = Record<string, any>;
const calls: { url: string; body: Any | null }[] = [];
let reply: (url: string, body: Any | null) => Any | Response = () => ({});
let mem: Map<string, string>;
const MAIN = 'sb-javznbuiujiywzavssiw-auth-token';
const searchRes = (q: string): Any => ({ query: q, criteria: { text: q, categories: ['general'], terms: [], hard: {} }, followUp: false, filters: [], categories: ['general'],
  general: { status: 'ok', answer: 'An answer.', sources: [], checkedAt: '2026-12-15T10:00:00Z' } });

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON', 'anon');
  vi.useFakeTimers();
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { observe() {} disconnect() {} };
  (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
  Element.prototype.scrollIntoView = vi.fn(); window.scrollTo = vi.fn() as never;
  calls.length = 0; reply = (url, b) => (url.endsWith('/api/search') ? searchRes(b?.q ?? 'q') : url.includes('/api/events') ? { exact: [], total: 0, checkedAt: '', filters: [] } : []);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null; calls.push({ url: String(url), body });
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
const tab = (name: string): HTMLButtonElement => [...screen.getByRole('navigation', { name: 'Workspace' }).querySelectorAll('button')].find(b => b.textContent === name)!;

describe('workspace', () => {
  it('opens on Ask with the welcome prompt and the search bar, map hidden', async () => {
    await load();
    expect(screen.getByRole('heading', { name: 'Welcome to Caravan' })).toBeTruthy();
    expect(screen.getByText('Your primary hub for international students.')).toBeTruthy();
    expect(screen.getByLabelText('Ask Caravan')).toBeTruthy();
    expect(screen.queryByLabelText('Map')).toBeNull();
    expect(tab('Ask').getAttribute('aria-current')).toBe('page');
  });

  it('switching tabs unmounts the previous section and hides and clears the map', async () => {
    const { mapStore } = await import('../lib/maps/store');
    const { handleNewPrompt } = await import('../lib/maps/drawer');
    await load();
    act(() => { handleNewPrompt('restaurants near me', {}); mapStore.setPins('food', [{ id: 'p', kind: 'place', label: 'X', lat: 33.7, lng: -84.4 }]); });
    expect(mapStore.get().drawer.open).toBe(true);
    fireEvent.click(tab('People')); await flush();
    expect(tab('People').getAttribute('aria-current')).toBe('page');
    expect(screen.queryByLabelText('Ask Caravan')).toBeNull();
    expect(mapStore.get().drawer.open).toBe(false);
    expect(Object.values(mapStore.get().pins).flat()).toHaveLength(0);
    fireEvent.click(tab('Events')); await flush();
    expect(screen.getByRole('heading', { name: 'Events' })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Members you have things in common/);
  });

  it('saves chats and searches to the Archive, which replaces the workspace and reopens them', async () => {
    await load();
    await send('Can I work off campus on F-1?');
    expect(screen.getByRole('region', { name: 'Conversation' }).textContent).toMatch(/Can I work off campus on F-1\?/);
    await flush();
    fireEvent.click(tab('Archive')); await flush();
    expect(screen.getByRole('heading', { name: 'Archive' })).toBeTruthy();
    expect(screen.queryByLabelText('Ask Caravan')).toBeNull();
    expect(screen.getByRole('region', { name: 'Previous chats' }).textContent).toMatch(/Can I work off campus on F-1\?/);
    expect(screen.getByRole('region', { name: 'Previous searches' }).textContent).toMatch(/Can I work off campus on F-1\?/);
    expect(screen.getByRole('region', { name: 'Chats with members' }).textContent).toMatch(/Sign in to see your chats/);
    // Filter + search
    fireEvent.change(screen.getByLabelText('Search the archive'), { target: { value: 'zzz' } });
    expect(screen.getByText(/Nothing in your archive matches/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search the archive'), { target: { value: 'off campus' } });
    fireEvent.click(screen.getByRole('button', { name: 'Searches' }));
    expect(screen.queryByRole('region', { name: 'Previous chats' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    // Reopen the chat: back in Ask with the old turns
    fireEvent.click(screen.getByRole('button', { name: 'Open' })); await flush();
    expect(tab('Ask').getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('region', { name: 'Conversation' }).textContent).toMatch(/Can I work off campus on F-1\?/);
  });

  it('leaving Ask starts a fresh chat; Search again re-asks from the Archive', async () => {
    await load();
    await send('computer science professors at Georgia Tech');
    fireEvent.click(tab('Feed')); await flush();
    fireEvent.click(tab('Ask')); await flush();
    expect(screen.queryByRole('region', { name: 'Conversation' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Welcome to Caravan' })).toBeTruthy();
    fireEvent.click(tab('Archive')); await flush();
    const before = calls.filter(c => c.url.endsWith('/api/search')).length;
    fireEvent.click(screen.getByRole('button', { name: /Search again/ })); await flush();
    expect(calls.filter(c => c.url.endsWith('/api/search')).length).toBe(before + 1);
    expect(screen.getByRole('region', { name: 'Conversation' }).textContent).toMatch(/computer science professors at Georgia Tech/);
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
