// @vitest-environment jsdom
// Dec 16, 2026: Community = the Ask Caravan conversation at /. Welcome first, a thread after the first message, and the
// conversation is kept while the member visits other tabs (even an answer that finishes while they're away).
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const replaced: string[] = [];
let pathName = '/';
// The hub rollout reads /rollout.json in the background; these tests count fetch calls, so keep it out of the way.
vi.mock('@/lib/rollout', () => ({ useSocialFeedV2: () => false }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace: (u: string) => { replaced.push(u); window.history.replaceState(null, '', u); }, push: () => {} }), usePathname: () => pathName }));
vi.mock('@/lib/auth', () => ({ accessToken: async () => null, getSession: () => null, useSession: () => null, firstName: () => null }));

const sse = (s: string) => new Response(new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(s)); c.close(); } }), { headers: { 'content-type': 'text/event-stream' } });
const done = (answer: string) => `event: done\ndata: ${JSON.stringify({ query: 'q', categories: ['general'], general: { status: 'answered', answer, sources: [], checkedAt: '' } })}\n\n`;
let answer: () => Promise<Response> = async () => sse(done('Start with your school’s housing board.'));
const asked: string[] = [];

beforeEach(() => {
  vi.resetModules();
  replaced.length = 0; asked.length = 0; pathName = '/';
  window.history.replaceState(null, '', '/');
  window.sessionStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: RequestInit) => { asked.push(JSON.parse(String(init?.body ?? '{}')).q); return answer(); }));
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  Element.prototype.scrollTo = function () {} as never;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const flush = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };

describe('Community chat', () => {
  it('starts as a centred welcome; a starter turns it into a thread on the same page', async () => {
    const { CommunityChat } = await import('../components/community/CommunityChat');
    render(<CommunityChat />); await flush();
    expect(screen.getByText('Welcome to Caravan — Ask Me Anything')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('list', { name: 'Try asking' })).getByRole('button', { name: 'Housing & subleases' })); await flush();
    expect(asked).toEqual(['How do I find a room or sublease near campus?']);
    expect(screen.queryByText('Welcome to Caravan — Ask Me Anything')).toBeNull();
    expect(screen.queryByRole('list', { name: 'Try asking' })).toBeNull();
    expect(screen.getByText('How do I find a room or sublease near campus?')).toBeTruthy();
    expect(screen.getByText('Start with your school’s housing board.')).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Ask Caravan' })).toBeTruthy(); // the input is still there, now under the thread
    expect(replaced).toEqual([]); // no navigation, no reload
  });

  it('keeps the conversation when you leave Community and come back, including an answer that finished meanwhile', async () => {
    let release!: () => void;
    answer = () => new Promise(res => { release = () => res(sse(done('Most banks need your passport and I-20.'))); });
    const { CommunityChat } = await import('../components/community/CommunityChat');
    const first = render(<CommunityChat />); await flush();
    const box = screen.getByRole('textbox', { name: 'Ask Caravan' });
    fireEvent.change(box, { target: { value: 'How do I open a bank account?' } }); fireEvent.keyDown(box, { key: 'Enter' }); await flush();
    first.unmount(); // off to another tab while Caravan is still answering
    await act(async () => { release(); }); await flush();
    render(<CommunityChat />); await flush();
    expect(screen.getByText('How do I open a bank account?')).toBeTruthy();
    expect(screen.getByText('Most banks need your passport and I-20.')).toBeTruthy();
    expect(screen.queryByText('Welcome to Caravan — Ask Me Anything')).toBeNull();
  });

  it('a reload in the same tab keeps the thread; anything still being written shows as stopped', async () => {
    window.sessionStorage.setItem('caravan_community_chat_v1', JSON.stringify({ history: ['x'], turns: [
      { id: 'u1', role: 'user', text: 'Where can I get a SIM card?' },
      { id: 'a1', role: 'assistant', q: 'Where can I get a SIM card?', section: 'other', status: 'streaming', progress: '', text: 'Most carriers sell', chips: [], cards: [], followups: [], sources: [], anchor: null, clarify: false },
    ] }));
    const { CommunityChat } = await import('../components/community/CommunityChat');
    render(<CommunityChat />); await flush();
    expect(screen.getByText('Where can I get a SIM card?')).toBeTruthy();
    expect(screen.getByText(/Most carriers sell/)).toBeTruthy();
    expect(screen.getByText(/\(Stopped\)/)).toBeTruthy();
  });

  it('?q= from an old link is asked once and removed from the address', async () => {
    answer = async () => sse(done('OPT lets you work for up to 12 months.'));
    window.history.replaceState(null, '', '/?q=what%20is%20opt');
    const { CommunityChat } = await import('../components/community/CommunityChat');
    render(<CommunityChat />); await flush();
    expect(replaced).toEqual(['/']);
    expect(asked).toEqual(['what is opt']);
    expect(screen.getByText('OPT lets you work for up to 12 months.')).toBeTruthy();
  });
});
