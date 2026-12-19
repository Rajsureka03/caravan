// @vitest-environment jsdom
// Dec 16, 2026: Ask filter parser, distance anchor, Markdown renderer, Messages helpers and page, splash text.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let pathName = '/messages/';
const replaced: string[] = [];
vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace: (u: string) => { replaced.push(u); window.history.replaceState(null, '', u); }, push: () => {} }), usePathname: () => pathName }));

type Any = Record<string, any>;
let route: (url: string, body: Any | null) => unknown = () => [];
const calls: { url: string; body: Any | null }[] = [];
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON', 'anon');
  calls.length = 0; replaced.length = 0; pathName = '/messages/';
  window.history.replaceState(null, '', '/messages/');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), body });
    const r = route(String(url), body);
    return r instanceof Response ? r : Response.json(r);
  }));
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
  window.sessionStorage.setItem('caravan_splash_v1', '1');
  Element.prototype.scrollTo = function () {} as never;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };

describe('Ask filter parser', () => {
  it('filters the page from plain words, clarifies vague asks, shows closest with no constraints', async () => {
    const { parseAsk, sectionOf } = await import('../lib/askFilter');
    expect(sectionOf('/events/')).toBe('events');
    expect(sectionOf('/chat/')).toBe('other');
    expect(sectionOf('/askcaravan/')).toBe('other'); // the Ask Caravan page (Dec 19, 2026) asks anything, it doesn't filter Q&A
    expect(sectionOf('/ask/?q=opt')).toBe('questions');
    const f = parseAsk('events', 'free events this weekend near me');
    expect(f).toMatchObject({ kind: 'filter', params: { free: '1', f: 'weekend', near: '1' }, near: true });
    expect(parseAsk('events', 'something fun').kind).toBe('clarify');
    expect(parseAsk('events', 'show me events').kind).toBe('nearest');
    expect(parseAsk('jobs', 'how do I apply for OPT?').kind).toBe('ask');
    expect(parseAsk('jobs', 'can you show me OPT roles?').kind).toBe('filter');
    expect(parseAsk('market', 'clear filters')).toMatchObject({ kind: 'filter', params: {} });
    expect(parseAsk('market', 'cheap furniture')).toMatchObject({ kind: 'filter', params: { sort: 'low' } });
  });
});

describe('location anchor', () => {
  it('falls back to Georgia Tech when there is no location, and measures miles', async () => {
    const a = await import('../lib/anchor');
    expect(a.fallbackAnchor()).toMatchObject({ source: 'default', label: 'Georgia Tech · Midtown Atlanta' });
    expect(a.distanceOf(a.DEFAULT_ANCHOR, null)).toBeNull();
    const d = a.distanceOf(a.DEFAULT_ANCHOR, [33.749, -84.388])!;
    expect(d).toBeGreaterThan(1); expect(d).toBeLessThan(3);
    expect(a.fmtMiles(0.05)).toMatch(/mi/);
  });
});

describe('Markdown renderer', () => {
  it('renders lists, bold, code and links as elements, never raw HTML', async () => {
    const { Markdown } = await import('../components/chat/kit/Markdown');
    render(<Markdown text={'**Bold** and `code`\n- one\n- two\n[site](https://uscis.gov) <img src=x onerror=alert(1)>'} />);
    expect(screen.getByText('Bold').tagName).toBe('STRONG');
    expect(screen.getByText('code').tagName).toBe('CODE');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'site' }).getAttribute('href')).toBe('https://uscis.gov');
    expect(document.querySelector('img')).toBeNull();
  });
});

describe('splash', () => {
  it('greets by first name when signed in, else "Welcome back"; skips chat and sign-in', async () => {
    const s = await import('../components/shell/Splash');
    expect(s.splashText('Maya')).toBe('Welcome back, Maya');
    expect(s.splashText(null)).toBe('Welcome back');
    expect(s.splashSkips('/chat/')).toBe(true);
    expect(s.splashSkips('/signin/')).toBe(true);
    expect(s.splashSkips('/events/')).toBe(false);
    expect(s.splashSkips('/')).toBe(false); // Community, where a fresh session lands
    expect(s.SPLASH_MS).toBe(2000);
  });
});

describe('Messages', () => {
  it('groups messages by sender and day; relative times', async () => {
    const { groupMessages, relTime } = await import('../components/social/messages/MessagesHub');
    const t = '2026-12-16T10:00:00Z', m = (id: string, mine: boolean, at = t) => ({ id, from_me: mine, body: id, created_at: at, read_at: null });
    const g = groupMessages([m('a', false), m('b', false, '2026-12-16T10:01:00Z'), m('c', true, '2026-12-16T10:02:00Z')]);
    expect(g.filter(x => x.kind === 'group').map(x => x.kind === 'group' ? x.items.length : 0)).toEqual([2, 1]);
    expect(g[0]!.kind).toBe('day');
    expect(relTime(new Date(Date.now() - 5 * 60_000).toISOString())).toBe('5m');
  });

  it('signed out: a sign-in card', async () => {
    const { MessagesHub } = await import('../components/social/messages/MessagesHub');
    const { ToastProvider } = await import('../components/shell/Toast');
    const { ShellProvider } = await import('../components/shell/Shell');
    render(<ToastProvider><ShellProvider><MessagesHub /></ShellProvider></ToastProvider>); await flush();
    expect(screen.getByText(/Sign in to read and send messages/)).toBeTruthy();
  });

  it('signed in: list, thread, optimistic send with Retry on failure', async () => {
    const { MessagesHub } = await import('../components/social/messages/MessagesHub');
    const { ToastProvider } = await import('../components/shell/Toast');
    const { ShellProvider } = await import('../components/shell/Shell');
    const Wrap = () => <ToastProvider><ShellProvider><MessagesHub /></ShellProvider></ToastProvider>;
    window.localStorage.setItem('caravan-next.session', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'me' }, profile: { first_name: 'Ana' } }));
    let fail = true;
    route = (url, body) => {
      if (url.includes('/rpc/my_conversations')) return [{ friend_id: 'f1', first_name: 'Priya', last_name: 'Kumar', school: 'NYU', last_body: 'See you there', last_at: new Date().toISOString(), last_from_me: false, unread: 2 }];
      if (url.includes('/rpc/conversation')) return [{ id: 'm1', from_me: true, body: 'Hi Priya', created_at: '2026-12-16T09:00:00Z', read_at: '2026-12-16T09:05:00Z' }, { id: 'm2', from_me: false, body: 'See you there', created_at: '2026-12-16T09:06:00Z', read_at: null }];
      if (url.includes('/rpc/send_message')) { if (fail) { fail = false; return new Response('{"message":"nope"}', { status: 500 }); } return 'id'; }
      return null;
    };
    render(<Wrap />); await flush();
    const row = screen.getByRole('button', { name: 'Priya K., 2 unread' });
    fireEvent.click(row); await flush();
    expect(replaced.at(-1)).toBe('/messages/?with=f1');
    cleanup();
    render(<Wrap />); await flush();
    const thread = screen.getByRole('region', { name: 'Conversation with Priya K.' });
    expect(within(thread).getByText('See you there')).toBeTruthy();
    expect(calls.some(c => c.url.includes('/rpc/mark_read'))).toBe(true);
    const box = within(thread).getByLabelText('Message Priya K.');
    fireEvent.change(box, { target: { value: 'Running late' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(within(thread).getByText('Running late')).toBeTruthy();
    await flush();
    const retry = within(thread).getByRole('button', { name: /Not sent · Retry/ });
    fireEvent.click(retry); await flush();
    expect(calls.filter(c => c.url.includes('/rpc/send_message')).map(c => c.body)).toEqual([{ p_to: 'f1', p_body: 'Running late' }, { p_to: 'f1', p_body: 'Running late' }]);
  });
});
