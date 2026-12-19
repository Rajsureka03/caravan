// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('framer-motion', async orig => {
  const m = await orig<typeof import('framer-motion')>();
  return { ...m, AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</> };
});
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: () => {}, push: () => {} }), usePathname: () => location.pathname, useSearchParams: () => new URLSearchParams(location.search) }));
const v2 = { on: true };
vi.mock('@/lib/rollout', async orig => ({ ...(await orig<typeof import('@/lib/rollout')>()), useSocialFeedV2: () => v2.on }));

let store: Record<string, string> = {};
beforeEach(() => {
  store = {}; v2.on = true;
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); },
    removeItem: (k: string) => { delete store[k]; }, clear: () => { store = {}; },
  } });
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  history.replaceState(null, '', '/feed/');
});
afterEach(() => { cleanup(); vi.resetModules(); });

async function mountFeed(on = true) {
  const { CommunityHub } = await import('@/components/community/CommunityHub');
  render(<CommunityHub hideNav title="Feed" v2={on} />);
  await act(async () => {});
}
const cards = () => within(screen.getByRole('list', { name: 'Posts' })).getAllByRole('article');
const card = (i: number) => cards()[i]!;

describe('hub data', () => {
  it('every guide has a bundled photo, a credit and one https source; Atlanta comes first', async () => {
    const { HUB_GUIDES, HUB_ANSWERS } = await import('@/lib/hubs');
    expect(HUB_GUIDES[0]!.hub).toBe('atl');
    expect(HUB_GUIDES.filter(g => g.hub === 'atl').length).toBeGreaterThanOrEqual(4);
    for (const g of HUB_GUIDES) {
      expect(existsSync(join(__dirname, '..', 'public', g.image.src))).toBe(true);
      expect(g.image.credit && g.image.license && g.image.href.startsWith('https://commons.wikimedia.org/')).toBeTruthy();
      expect(g.source.url.startsWith('https://')).toBe(true);
    }
    for (const a of HUB_ANSWERS) expect(a.source.url.startsWith('https://')).toBe(true);
  });

  it('no sample / mock / demo / placeholder wording anywhere in the copy', async () => {
    const { HUB_GUIDES, HUB_ANSWERS, HUBS } = await import('@/lib/hubs');
    const text = JSON.stringify([HUB_GUIDES.map(g => [g.title, g.body, g.image.alt]), HUB_ANSWERS.map(a => [a.question, a.answer]), HUBS]);
    expect(text).not.toMatch(/\b(sample|mock|demo|placeholder|lorem)\b/i);
  });
});

describe('rollout', () => {
  it('kill switch wins; qa needs the device switch; hub stage is Atlanta only; on is everyone', async () => {
    const { decide } = await import('@/lib/rollout');
    expect(decide('off', true, 'atl')).toBe(false);
    expect(decide('qa', undefined, 'atl')).toBe(false);
    expect(decide('qa', true, 'all')).toBe(true);
    expect(decide('hub', undefined, 'atl')).toBe(true);
    expect(decide('hub', undefined, 'nyc')).toBe(false);
    expect(decide('on', undefined, 'all')).toBe(true);
    expect(decide('on', false, 'atl')).toBe(false);
    expect(decide('hub', undefined, 'all', true)).toBe(true); // chose Atlanta before, then "All hubs"
    expect(decide('off', undefined, 'atl', true)).toBe(false);
  });

  it('ships on for everyone (Dec 19, 2026), and the flag ships off', async () => {
    const j = JSON.parse(readFileSync(join(__dirname, '..', 'public', 'rollout.json'), 'utf8'));
    expect(j.socialFeedV2).toBe('on');
    const { FLAGS } = await import('@/lib/flags');
    expect(FLAGS.socialFeedV2).toBe(false);
  });
});

describe('Feed v2', () => {
  it('shows image-first team guides, Atlanta first, and none of the invented Sample posts', async () => {
    await mountFeed();
    const list = cards();
    expect(list.length).toBe(25);
    expect(list[0]!.hasAttribute('data-media-card')).toBe(true);
    expect(within(list[0]!).getByRole('img').getAttribute('src')).toMatch(/\/hubs\/atl-/);
    expect(within(list[0]!).getByRole('link', { name: /Photo: .* · CC/ })).toBeTruthy();
    expect(screen.queryByText('Sample')).toBeNull();
    expect(document.body.textContent).not.toMatch(/\b(mock|demo|placeholder)\b/i);
  });

  it('the hub filter scopes the list and "All hubs" brings everything back', async () => {
    await mountFeed();
    fireEvent.click(screen.getByRole('button', { name: 'New York' }));
    expect(cards().length).toBe(5);   // Dec 19, 2026: every hub has the same five guides as Atlanta
    expect(JSON.parse(JSON.stringify(store['caravan-next.hub']))).toBe('nyc');
    fireEvent.click(screen.getByRole('button', { name: 'All hubs' }));
    expect(cards().length).toBe(25);
  });

  it('save and share act on the card without opening the drawer; the title opens it with one source button', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    await mountFeed();
    const first = card(0);
    fireEvent.click(within(first).getByRole('button', { name: 'Save' }));
    await act(async () => {});
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(within(first).getByRole('button', { name: 'Share or copy link' }));
    await act(async () => {});
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/feed\/\?post=g-atl-arrive$/));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(within(first).getByRole('button', { name: 'Airport to Georgia Tech on MARTA' }));
    const dlg = screen.getByRole('dialog');
    const outLinks = within(dlg).getAllByRole('link').filter(a => !/commons\.wikimedia/.test(a.getAttribute('href') ?? ''));
    expect(outLinks).toHaveLength(1);
    expect(outLinks[0]!.textContent).toMatch(/Read on itsmarta\.com/);
    expect(within(dlg).getByLabelText('Your reply')).toBeTruthy();
  });

  it('a broken photo becomes a labelled tile, never a broken frame', async () => {
    await mountFeed();
    const img = within(card(0)).getByRole('img');
    fireEvent.error(img);
    expect(within(card(0)).getByRole('img', { name: /MARTA/ }).tagName).toBe('DIV');
  });

  it('?post= opens that guide', async () => {
    history.replaceState(null, '', '/feed/?post=g-bay-clipper');
    await mountFeed();
    expect(within(screen.getByRole('dialog')).getByText('One card for BART, Muni and the buses')).toBeTruthy();
  });

  it('with the switch off the Feed is unchanged (labelled Sample posts, no hub chips)', async () => {
    await mountFeed(false);
    expect(cards()).toHaveLength(10);
    expect(screen.queryByRole('group', { name: 'Hub' })).toBeNull();
  });
});

describe('Q&A v2', () => {
  it('lists team-answered threads for the hub; the answer sheet has one source button', async () => {
    store['caravan-next.hub'] = 'atl';
    const { ToastProvider } = await import('../components/shell/Toast');
    const { ShellProvider } = await import('../components/shell/Shell');
    const { QuestionsHub } = await import('../components/social/questions/QuestionsHub');
    render(<ToastProvider><ShellProvider><QuestionsHub /></ShellProvider></ToastProvider>);
    await act(async () => {});
    const list = screen.getByRole('list', { name: 'Answered questions' });
    expect(within(list).getAllByRole('article')).toHaveLength(3);
    expect(within(list).getAllByText('Answered')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'All hubs' }));
    expect(within(screen.getByRole('list', { name: 'Answered questions' })).getAllByRole('article')).toHaveLength(15);
    fireEvent.click(screen.getAllByRole('button', { name: 'When can I apply for OPT after my degree?' })[0]!);
    await act(async () => {});
    const dlg = screen.getByRole('dialog');
    expect(within(dlg).getAllByRole('link').map(a => a.textContent)).toEqual(['Read on uscis.gov']);
  });
});
