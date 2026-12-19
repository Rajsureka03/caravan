// @vitest-environment jsdom
// Dec 17, 2026 (Raj): after signing in, members land on Welcome back · Ask me anything (/), not the old "Find items,
// people, events, or ask…" workspace; Market, People and Events stay one tap away.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/workspace/Workspace', () => ({ Workspace: () => <p>ASK WORKSPACE</p> }));
const replaced: string[] = [];
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: (u: string) => void replaced.push(u), push() {}, prefetch() {} }), usePathname: () => location.pathname, useSearchParams: () => new URLSearchParams(location.search) }));
let session: unknown = null;
let fine = false;
vi.mock('@/lib/auth', async () => {
  const real = await vi.importActual<typeof import('../lib/auth')>('../lib/auth');
  return { ...real, useSession: () => session, getSession: () => session, accessToken: async () => null, finishFromUrl: async () => null, getUserMeta: async () => null, refreshProfile: async () => null };
});

beforeEach(() => {
  vi.resetModules(); replaced.length = 0; session = null; fine = false; window.sessionStorage.clear();
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')));
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce') || (fine && q.includes('pointer: fine')), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  Element.prototype.scrollTo = function () {} as never;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
vi.setConfig({ testTimeout: 30000 });
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };

describe('landing after sign-in', () => {
  it('the Ask-only /chat addresses open Welcome back; item, people, events and History links keep the workspace', async () => {
    const { ChatHome } = await import('../components/community/ChatHome');
    for (const h of ['#ask', '#places', '#checklist']) {
      replaced.length = 0; history.replaceState(null, '', `/chat/${h}`);
      render(<ChatHome />); await flush(); cleanup();
      expect(replaced).toEqual(['/']);
    }
    for (const u of ['/chat/#events', '/chat/#market', '/chat/#people', '/chat/#reopen', '/chat/?e_q=diwali#events']) {
      replaced.length = 0; history.replaceState(null, '', u);
      render(<ChatHome />); await flush();
      expect(replaced).toEqual([]);
      expect(screen.getByText('ASK WORKSPACE')).toBeTruthy();
      cleanup();
    }
  });

  it('/onboarding opens Welcome back', async () => {
    const { default: O } = await import('../app/onboarding/page');
    render(<O />); await flush();
    expect(replaced).toEqual(['/']);
  });

  it('a sign-in that finishes on the page goes on to Welcome to Caravan; arriving already signed in shows the card', async () => {
    const { SignInPage } = await import('../components/auth/AuthPages');
    history.replaceState(null, '', '/signin/');
    const { rerender } = render(<SignInPage />); await flush();
    expect(replaced).toEqual([]);
    session = { user: { id: 'u1', email: 'm@example.edu' } };
    rerender(<SignInPage />); await flush();
    expect(replaced).toEqual(['/askcaravan/']); // Welcome to Caravan (Dec 19, 2026)
    cleanup(); replaced.length = 0;
    render(<SignInPage />); await flush();
    expect(replaced).toEqual([]);
    expect(screen.getByText('You’re signed in')).toBeTruthy();
  });

  it('signing out and back in on the same page lands on Welcome to Caravan again (Dec 19, 2026)', async () => {
    const { SignInPage } = await import('../components/auth/AuthPages');
    history.replaceState(null, '', '/signin/');
    session = null;
    const { rerender } = render(<SignInPage />); await flush();
    session = { user: { id: 'u1', email: 'm@example.edu' } }; rerender(<SignInPage />); await flush();
    session = null; rerender(<SignInPage />); await flush();
    session = { user: { id: 'u1', email: 'm@example.edu' } }; rerender(<SignInPage />); await flush();
    expect(replaced).toEqual(['/askcaravan/', '/askcaravan/']);
  });

  it('Welcome back offers Market, People and Events until the conversation starts', async () => {
    session = { user: { id: 'u1' }, meta: { first_name: 'Maya' }, profile: null };
    history.replaceState(null, '', '/');
    const { CommunityChat } = await import('../components/community/CommunityChat');
    render(<CommunityChat />); await flush();
    expect(screen.getByText('Welcome back, Maya')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Welcome to Caravan — Ask Me Anything' })).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: 'Browse Caravan' });
    expect([...nav.querySelectorAll('a')].map(a => [a.textContent, a.getAttribute('href')?.replace(/\/$/, '')])).toEqual([['Market', '/market'], ['People', '/people'], ['Events', '/events']]);
    const box = screen.getByRole('textbox', { name: 'Ask Caravan' });
    fireEvent.change(box, { target: { value: 'How do I apply for OPT?' } }); fireEvent.keyDown(box, { key: 'Enter' });
    await flush();
    expect(screen.queryByRole('navigation', { name: 'Browse Caravan' })).toBeNull();
  });

  it('greets by first name with a plain fallback, and readies the Ask box on a computer but not on a phone', async () => {
    history.replaceState(null, '', '/');
    session = { user: { id: 'u1' }, meta: {}, profile: null };
    fine = true;
    let { CommunityChat } = await import('../components/community/CommunityChat');
    render(<CommunityChat />); await flush();
    await act(async () => { await new Promise(r => setTimeout(r, 60)); }); // the focus waits one animation frame
    expect(screen.getByText('Welcome back')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Ask Caravan' }));
    cleanup(); vi.resetModules(); fine = false;
    ({ CommunityChat } = await import('../components/community/CommunityChat'));
    render(<CommunityChat />); await flush();
    await act(async () => { await new Promise(r => setTimeout(r, 60)); });
    expect(document.activeElement).not.toBe(screen.getByRole('textbox', { name: 'Ask Caravan' }));
    expect(screen.getByRole('list', { name: 'Try asking' })).toBeTruthy();
  });
});
