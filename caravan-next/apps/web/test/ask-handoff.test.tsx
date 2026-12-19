// @vitest-environment jsdom
// The typing bar is the computer layout (1024px and up); phones get the swipe handle (test/ask-swipe.test.tsx).
// Dec 16, 2026 (Raj): a question asked from the community stream (Feed) is handed to Welcome Back (/), sent there once
// (never again on refresh), and survives Sign in when asked signed out.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let pathName = '/feed/';
const pushed: string[] = [];
// The hub rollout reads /rollout.json in the background; these tests count fetch calls, so keep it out of the way.
vi.mock('@/lib/rollout', () => ({ useSocialFeedV2: () => false }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ push: (u: string) => pushed.push(u), replace() {} }), usePathname: () => pathName }));
let session: unknown = null;
vi.mock('@/lib/auth', () => ({ accessToken: async () => null, getSession: () => session, useSession: () => session, firstName: () => null, getUserMeta: async () => null, refreshProfile: async () => null }));

const asked: string[] = [];
const sse = (s: string) => new Response(new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(s)); c.close(); } }), { headers: { 'content-type': 'text/event-stream' } });
const done = `event: done\ndata: ${JSON.stringify({ query: 'q', categories: ['general'], general: { status: 'answered', answer: 'Here is the answer.', sources: [], checkedAt: '' } })}\n\n`;

beforeEach(() => {
  vi.resetModules(); pushed.length = 0; asked.length = 0; session = null; pathName = '/feed/';
  window.sessionStorage.clear(); window.history.replaceState(null, '', '/');
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: RequestInit) => { asked.push(JSON.parse(String(init?.body ?? '{}')).q); return sse(done); }));
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce') || q.includes('1024px'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  Element.prototype.scrollTo = function () {} as never;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
vi.setConfig({ testTimeout: 30000 });
const flush = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };

async function askOnFeed(text: string) {
  const { AskPanel } = await import('../components/shell/AskPanel');
  const onOpen = vi.fn();
  render(<AskPanel open={false} onOpen={onOpen} onClose={() => {}} />); await flush();
  const box = screen.getByRole('search', { name: 'Ask Caravan' }).querySelector('input')!;
  fireEvent.change(box, { target: { value: text } });
  const form = screen.getByRole('search', { name: 'Ask Caravan' });
  fireEvent.submit(form); fireEvent.submit(form); // a double tap
  await flush();
  return onOpen;
}

describe('Community → Caravan AI handoff', () => {
  it('signed in: the Feed bar saves the trimmed question and goes to Welcome Back once; no drawer', async () => {
    session = { user: { id: 'u1' } };
    const onOpen = await askOnFeed('  Where can I get a SIM card, cheaply?  ');
    expect(pushed).toEqual(['/']);
    expect(onOpen).not.toHaveBeenCalled();
    expect(JSON.parse(sessionStorage.getItem('caravan_ask_handoff_v1')!)).toMatchObject({ q: 'Where can I get a SIM card, cheaply?', source: 'community' });
  });

  it('signed out: the question waits through Sign in', async () => {
    await askOnFeed('How do I open a bank account?');
    expect(pushed).toEqual(['/signin/']);
    expect(JSON.parse(sessionStorage.getItem('caravan_ask_handoff_v1')!).q).toBe('How do I open a bank account?');
  });

  it('other pages keep the drawer that filters the page', async () => {
    pathName = '/events/';
    const onOpen = await askOnFeed('free events');
    expect(onOpen).toHaveBeenCalledWith('free events');
    expect(pushed).toEqual([]);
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
