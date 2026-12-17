// @vitest-environment jsdom
// Dec 16, 2026 (Raj): the Community greeting uses the member's first name from Supabase, and the topic pills hide while
// Caravan answers or asks the member something, coming back only after a reply that stands on its own.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isFollowUpOrFeedbackPrompt } from '../lib/followUp';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace() {}, push() {} }), usePathname: () => '/' }));
let session: unknown = null;
const loads: string[] = [];
vi.mock('@/lib/auth', async () => {
  const real = await vi.importActual<typeof import('../lib/auth')>('../lib/auth');
  return { accessToken: async () => null, getSession: () => session, useSession: () => session, firstName: real.firstName,
    getUserMeta: async () => { loads.push('meta'); return null; }, refreshProfile: async () => { loads.push('profile'); return null; } };
});

const sse = (s: string) => new Response(new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(s)); c.close(); } }), { headers: { 'content-type': 'text/event-stream' } });
const done = (answer: string) => `event: done\ndata: ${JSON.stringify({ query: 'q', categories: ['general'], general: { status: 'answered', answer, sources: [], checkedAt: '' } })}\n\n`;
let reply: () => Promise<Response>;

beforeEach(() => {
  vi.resetModules(); session = null; loads.length = 0;
  window.sessionStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => reply()));
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  Element.prototype.scrollTo = function () {} as never;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
vi.setConfig({ testTimeout: 30000 });
const flush = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
const pills = () => screen.queryByRole('list', { name: 'Community topics' });
const ask = (q: string) => { const box = screen.getByRole('textbox', { name: 'Ask Caravan' }); fireEvent.change(box, { target: { value: q } }); fireEvent.keyDown(box, { key: 'Enter' }); };

describe('Community greeting', () => {
  it('greets by first name from Supabase metadata', async () => {
    session = { user: { id: 'u1' }, meta: { first_name: 'Maya' }, profile: null };
    const { CommunityChat } = await import('../components/community/CommunityChat');
    render(<CommunityChat />); await flush();
    expect(screen.getByText('Welcome back, Maya')).toBeTruthy();
    expect(loads).toEqual([]); // the name was already there: nothing fetched
  });
  it('uses the first word of full_name or name, then the profiles row', async () => {
    const { firstName } = await vi.importActual<typeof import('../lib/auth')>('../lib/auth');
    expect(firstName({ meta: { full_name: 'Ana Lima' } } as never)).toBe('Ana');
    expect(firstName({ meta: { name: 'Kofi Mensah' } } as never)).toBe('Kofi');
    expect(firstName({ meta: {}, profile: { first_name: ' Priya ' } } as never)).toBe('Priya');
    expect(firstName(null)).toBeNull();
  });
  it('signed in with no name yet: "Welcome back", and loads the name from Supabase once', async () => {
    session = { user: { id: 'u2' } };
    const { CommunityChat } = await import('../components/community/CommunityChat');
    render(<CommunityChat />); await flush();
    expect(screen.getByText('Welcome back')).toBeTruthy();
    expect(loads.sort()).toEqual(['meta', 'profile']);
  });
  it('signed out: only the heading "Welcome to Caravan — Ask Me Anything", no name line', async () => {
    const { CommunityChat } = await import('../components/community/CommunityChat');
    render(<CommunityChat />); await flush();
    expect(screen.getByText('Welcome to Caravan — Ask Me Anything')).toBeTruthy();
    expect(screen.queryByText(/^Welcome back/)).toBeNull();
  });
});

describe('Community topic pills between turns', () => {
  it('hide while Caravan answers, come back after a standalone answer, and hide again for the next question', async () => {
    let release!: () => void;
    reply = () => new Promise(res => { release = () => res(sse(done('Most banks need your passport and I-20.'))); });
    const { CommunityChat } = await import('../components/community/CommunityChat');
    render(<CommunityChat />); await flush();
    ask('How do I open a bank account?'); await flush();
    expect(pills()).toBeNull(); // thinking
    await act(async () => { release(); }); await flush();
    expect(pills()).toBeTruthy(); // answered on its own
    fireEvent.click(within(pills()!).getByRole('button', { name: 'Housing & subleases' })); await flush();
    expect(screen.getByText('How do I find a room or sublease near campus?')).toBeTruthy(); // the pill asks its question
    await act(async () => { await new Promise(r => setTimeout(r, 400)); }); // let the 0.12 s fade-out finish
    expect(pills()).toBeNull(); // and they hide while that one is answered
    await act(async () => { release(); }); await flush();
    expect(pills()).toBeTruthy();
    expect(screen.getAllByRole('list', { name: 'Community topics' })).toHaveLength(1); // never doubled
  });

  it('stay hidden when the reply asks the member something', async () => {
    reply = async () => sse(done('OPT needs a recommendation from your DSO first. Which school are you at?'));
    const { CommunityChat } = await import('../components/community/CommunityChat');
    render(<CommunityChat />); await flush();
    ask('How do I apply for OPT?'); await flush();
    expect(screen.getByText(/Which school are you at\?/)).toBeTruthy();
    expect(pills()).toBeNull();
  });
});

describe('isFollowUpOrFeedbackPrompt', () => {
  it.each([
    ['Ends on a question', 'You can renew it online. Which state are you in?', true],
    ['Asks for feedback', 'Bring your passport and I-20. Let me know if that helps.', true],
    ['Offers to do more', 'Here are three options. Want me to look for ones closer to campus.', true],
    ['Asks for confirmation', 'I found two matches. Please confirm the date you mean.', true],
    ['Narrow it down', 'Here’s what’s newest on Events: **12** events. Tell me what to narrow it to.', true],
    ['Was this helpful', 'Start with your school’s housing board. Was this helpful?', true],
    ['Standalone answer', 'Start with your school’s housing board, then check subleases on Facebook groups.', false],
    ['Question inside the body only', 'Wondering what OPT is? It is work authorization after your degree.', false],
    ['Ends on a list of questions (FAQ)', 'Common questions:\n- What is CPT?\n- When can I apply?', false],
    ['Empty', '', false],
  ])('%s', (_name, text, want) => { expect(isFollowUpOrFeedbackPrompt(text)).toBe(want); });
});
