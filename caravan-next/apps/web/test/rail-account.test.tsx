// @vitest-environment jsdom
// The typing bar is the computer layout (1024px and up); phones get the swipe handle (test/ask-swipe.test.tsx).
// Dec 17, 2026 (Raj): the right-hand Ask Caravan rail on Feed / Discover / Messages / Account (20vw minus the screen padding,
// 1280px and wider), the real identity on Account, and "Ask me anything" on the landing page.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let pathName = '/feed/';
const pushed: string[] = [];
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: (u: string) => pushed.push(u), replace() {} }), usePathname: () => pathName }));
let session: unknown = null;
vi.mock('@/lib/auth', () => ({ accessToken: async () => null, getSession: () => session, useSession: () => session, firstName: () => 'Ana', getUserMeta: async () => null, refreshProfile: async () => null }));

const asked: string[] = [];
const sse = () => new Response(new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(`event: done\ndata: ${JSON.stringify({ query: 'q', categories: ['general'], general: { status: 'answered', answer: 'Rail answer.', sources: [], checkedAt: '' } })}\n\n`)); c.close(); } }), { headers: { 'content-type': 'text/event-stream' } });
let wide = true;
beforeEach(() => {
  vi.resetModules(); pushed.length = 0; asked.length = 0; session = { user: { id: 'u1', email: 'ana@school.edu' } }; pathName = '/feed/'; wide = true;
  window.sessionStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: RequestInit) => { asked.push(JSON.parse(String(init?.body ?? '{}')).q); return sse(); }));
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce') || q.includes('1024px') || (wide && q.includes('1280px')), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  Element.prototype.scrollTo = function () {} as never;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
vi.setConfig({ testTimeout: 30000 });
const flush = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };

const ask = async (text: string) => {
  const box = screen.getByRole('textbox', { name: 'Ask Caravan' });
  fireEvent.change(box, { target: { value: text } });
  fireEvent.keyDown(box, { key: 'Enter' }); await flush();
};

// Dec 19, 2026: the right-hand rail and the floating bar are gone (the app is a centred phone-width column); wide screens
// get the same drawer as phones.
describe('Ask Caravan on wide screens', () => {
  it('is the drawer, not a rail, and asks in place on the page it filters', async () => {
    pathName = '/events/';
    const { AskPanel } = await import('../components/shell/AskPanel');
    render(<AskPanel open onOpen={() => {}} onClose={() => {}} />); await flush();
    expect(screen.queryByRole('complementary', { name: 'Ask Caravan' })).toBeNull();
    expect(screen.queryByRole('search', { name: 'Ask Caravan' })).toBeNull();
    const drawer = screen.getByRole('dialog', { name: 'Ask Caravan' });
    await ask('free events');
    expect(drawer.textContent).toContain('free events');
    expect(pushed).toEqual([]);
  });
});

describe('Account identity', () => {
  it('reads Name, School and Country of origin from the profiles row first, then user metadata', async () => {
    const { identityOf, withIdentity, blankProfile, flagOf } = await import('../lib/profile/account');
    const s = { user: { id: 'u1', email: 'ana.r@school.edu' }, meta: { full_name: 'Ana Rao', university: 'Old U', home_country: 'Kenya' }, profile: { school: 'Emory University', country: 'India', first_name: 'Ana' } } as never;
    expect(identityOf(s)).toEqual({ name: 'Ana Rao', school: 'Emory University', country: 'India' });
    const p = withIdentity(blankProfile('u1', 'ana.r@school.edu'), identityOf(s));
    expect(p).toMatchObject({ id: 'u1', handle: 'ana.r', full_name: 'Ana Rao', bio: '', interests: [], university: { name: 'Emory University' }, roots: { home_country: 'India' } });
    expect(p.roots.flag_emoji).toBe(flagOf('India'));
    expect(identityOf({ user: { id: 'u2' }, meta: {}, profile: null } as never)).toEqual({ name: '', school: '', country: '' });
  });

  it('the card asks for a missing School and Country of origin in Settings, with no Sample data', async () => {
    const { withIdentity, blankProfile } = await import('../lib/profile/account');
    const { ProfileHeroCard } = await import('../components/profile/ProfileHeroCard');
    const p = withIdentity(blankProfile('u1', 'ana@school.edu'), { name: 'Ana Rao', school: '', country: '' });
    const noop = () => {};
    render(<ProfileHeroCard profile={p} mode="owner" waved={false} askIdentity onWave={noop} onEdit={noop} onPrivacy={noop} onMessage={noop} onShare={noop} />);
    expect(screen.getByRole('heading', { name: 'Ana Rao' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Add your school' }).getAttribute('href')).toBe('/settings?tab=profile');
    expect(screen.getByRole('link', { name: 'Add your country of origin' }).getAttribute('href')).toBe('/settings?tab=profile');
    expect(document.body.textContent).not.toMatch(/Rohan|NYU|Mumbai/);
  });
});

describe('Landing', () => {
  it('says Welcome back, {name} above "Welcome to Caravan — Ask Me Anything", with the four topic pills', async () => {
    pathName = '/';
    const { CommunityChat } = await import('../components/community/CommunityChat');
    render(<CommunityChat />); await flush();
    expect(screen.getByText('Welcome back, Ana')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Welcome to Caravan — Ask Me Anything' })).toBeTruthy();
    for (const n of ['Things to do nearby', 'Housing & subleases', 'Events this weekend', 'Campus & visa questions']) expect(screen.getByRole('button', { name: new RegExp(n) })).toBeTruthy();
  });
});
