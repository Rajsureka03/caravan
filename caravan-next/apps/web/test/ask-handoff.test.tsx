// @vitest-environment jsdom
// The typing bar is the computer layout (1024px and up); phones get the swipe handle (test/ask-swipe.test.tsx).
// Dec 16, 2026 (Raj): a handed-over question is sent once on Ask Caravan (never again on refresh) and survives Sign in.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let pathName = '/feed/';
const pushed: string[] = [], replaced: string[] = [];
// The hub rollout reads /rollout.json in the background; these tests count fetch calls, so keep it out of the way.
vi.mock('@/lib/rollout', () => ({ useSocialFeedV2: () => false }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ push: (u: string) => pushed.push(u), replace: (u: string) => replaced.push(u) }), usePathname: () => pathName }));
let session: unknown = null;
vi.mock('@/lib/auth', () => ({ accessToken: async () => null, getSession: () => session, useSession: () => session, firstName: () => null, getUserMeta: async () => null, refreshProfile: async () => null }));

const asked: string[] = [];
const sse = (s: string) => new Response(new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(s)); c.close(); } }), { headers: { 'content-type': 'text/event-stream' } });
const done = `event: done\ndata: ${JSON.stringify({ query: 'q', categories: ['general'], general: { status: 'answered', answer: 'Here is the answer.', sources: [], checkedAt: '' } })}\n\n`;

beforeEach(() => {
  vi.resetModules(); pushed.length = 0; replaced.length = 0; asked.length = 0; session = null; pathName = '/feed/';
  window.sessionStorage.clear(); window.history.replaceState(null, '', '/');
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: RequestInit) => { asked.push(JSON.parse(String(init?.body ?? '{}')).q); return sse(done); }));
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce') || q.includes('1024px'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  Element.prototype.scrollTo = function () {} as never;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
vi.setConfig({ testTimeout: 30000 });
const flush = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };

describe('Community → Caravan AI handoff', () => {
  // Dec 19, 2026: Community (/) is its own page now; a question waiting for Welcome Back (e.g. through Sign in, which lands
  // on /) or an old /?q= link is forwarded to Ask Caravan at /askcaravan, which sends it.
  it('Community forwards a waiting question to Ask Caravan, once', async () => {
    const { saveHandoff } = await import('../lib/askHandoff');
    expect(saveHandoff('  How do I open a bank account?  ')).toBe(true);
    const { CommunityHome } = await import('../components/community/CommunityHome');
    render(<CommunityHome />); await flush();
    expect(replaced).toEqual(['/askcaravan/']);
    expect(JSON.parse(sessionStorage.getItem('caravan_ask_handoff_v1')!).q).toBe('How do I open a bank account?'); // still there for Ask Caravan
  });

  it('Community forwards an old /?q= link with its question', async () => {
    window.history.replaceState(null, '', '/?q=opt%20rules');
    const { CommunityHome } = await import('../components/community/CommunityHome');
    render(<CommunityHome />); await flush();
    expect(replaced).toEqual(['/askcaravan/?q=opt%20rules']);
  });

  it('Community without a waiting question stays put', async () => {
    const { CommunityHome } = await import('../components/community/CommunityHome');
    render(<CommunityHome />); await flush();
    expect(replaced).toEqual([]);
    expect(screen.getByRole('heading', { level: 1, name: 'Your community' })).toBeTruthy();
  });

  it('Welcome Back sends the handed-over question exactly once; a refresh does not repeat it', async () => {
    pathName = '/';
    const { saveHandoff } = await import('../lib/askHandoff');
    expect(saveHandoff('   ')).toBe(false); // whitespace only: nothing saved
    saveHandoff('How do I apply for OPT?');
    const { CommunityChat } = await import('../components/community/CommunityChat');
    const first = render(<CommunityChat />); await flush();
    expect(asked).toEqual(['How do I apply for OPT?']);
    expect(screen.getByText('Here is the answer.')).toBeTruthy();
    expect(sessionStorage.getItem('caravan_ask_handoff_v1')).toBeNull();
    first.unmount(); sessionStorage.removeItem('caravan_community_chat_v1');
    render(<CommunityChat />); await flush(); // "refresh"
    expect(asked).toEqual(['How do I apply for OPT?']);
  });

  it('an old saved question (an abandoned sign-in) is dropped, not sent', async () => {
    const { takeHandoff, HANDOFF_TTL_MS } = await import('../lib/askHandoff');
    sessionStorage.setItem('caravan_ask_handoff_v1', JSON.stringify({ q: 'stale', source: 'community', at: Date.now() - HANDOFF_TTL_MS - 1 }));
    expect(takeHandoff()).toBeNull();
    expect(sessionStorage.getItem('caravan_ask_handoff_v1')).toBeNull();
  });
});
