// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/workspace/Workspace', () => ({ Workspace: () => <p>ASK WORKSPACE</p> }));
const replaced: string[] = [];
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: (u: string) => void replaced.push(u), push: () => {} }), usePathname: () => location.pathname, useSearchParams: () => new URLSearchParams(location.search) }));
const search = vi.fn();
vi.mock('@/lib/search', () => ({ universalSearch: (...a: unknown[]) => search(...a) }));

const KEY = 'caravan_community_v1';
let store: Record<string, string> = {};
const state = () => JSON.parse(store[KEY] ?? '{}');

async function mountHub(props: Record<string, unknown> = { showFilterPills: true }) {
  cleanup(); vi.resetModules();
  const { CommunityHub } = await import('@/components/community/CommunityHub');
  render(<CommunityHub {...props} />);
  await act(async () => {});
}
const posts = () => within(screen.getByRole('list', { name: 'Posts' })).getAllByRole('article');
const submitIn = (el: HTMLElement) => within(el).getAllByRole('button', { name: 'Reply' }).find(b => b.getAttribute('type') === 'submit')!;
const titles = () => posts().map(a => a.getAttribute('aria-label'));

beforeEach(() => {
  store = {}; search.mockReset(); replaced.length = 0;
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); },
    removeItem: (k: string) => { delete store[k]; }, clear: () => { store = {}; },
  } });
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  history.replaceState(null, '', '/chat/');
});
afterEach(cleanup);

describe('Community hub', () => {
  it('loads 10 Sample posts; channels, search and sort filter live', async () => {
    await mountHub();
    expect(posts()).toHaveLength(10);
    expect(screen.getAllByText('Sample').length).toBeGreaterThanOrEqual(10);
    fireEvent.click(within(screen.getByRole('group', { name: 'Channel' })).getByRole('button', { name: 'Housing & sublets' }));
    expect(titles()).toHaveLength(2);
    fireEvent.click(within(screen.getByRole('group', { name: 'Channel' })).getByRole('button', { name: 'All' }));
    fireEvent.change(screen.getByPlaceholderText('Search posts, schools, languages'), { target: { value: 'korean' } });
    expect(titles()).toEqual(['Tteokbokki that tastes like Seoul, 25 min from Westwood']);
    fireEvent.change(screen.getByPlaceholderText('Search posts, schools, languages'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Top' }));
    expect(titles()[0]).toBe('Got the offer: product design, H-1B sponsored');
  });

  it('creates a Cards post, edits it, deletes it with a second tap, and it persists', async () => {
    await mountHub();
    fireEvent.click(screen.getAllByRole('button', { name: 'Create' })[0]!);
    const dlg = screen.getByRole('dialog', { name: 'Create' });
    fireEvent.click(within(dlg).getByRole('radio', { name: 'Cards' }));
    fireEvent.click(within(dlg).getByRole('button', { name: 'Grad life' }));
    fireEvent.change(within(dlg).getByLabelText('Title'), { target: { value: 'Lab survival tips' } });
    fireEvent.change(within(dlg).getByLabelText('Card 1 text'), { target: { value: 'Label every sample.' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Add a card' }));
    fireEvent.change(within(dlg).getByLabelText('Card 2 text'), { target: { value: 'Back up nightly.' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Research' }));
    await act(async () => { fireEvent.click(within(dlg).getByRole('button', { name: 'Post' })); });
    expect(state().posts[0]).toMatchObject({ title: 'Lab survival tips', kind: 'cards', channel: 'grad', flair: ['Research'], mine: true, slides: [{ text: 'Label every sample.' }, { text: 'Back up nightly.' }] });

    await mountHub(); // reload
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    const mine = posts()[0]!;
    expect(mine.getAttribute('aria-label')).toBe('Lab survival tips');
    fireEvent.click(within(mine).getByRole('button', { name: 'Post actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const edit = screen.getByRole('dialog', { name: 'Edit post' });
    fireEvent.change(within(edit).getByLabelText('Title'), { target: { value: 'Lab survival, 2 tips' } });
    await act(async () => { fireEvent.click(within(edit).getByRole('button', { name: 'Save changes' })); });
    expect(state().posts[0]).toMatchObject({ title: 'Lab survival, 2 tips', edited: true });

    fireEvent.click(within(posts()[0]!).getByRole('button', { name: 'Post actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Delete post?' })); });
    expect(state().posts.some((p: { mine?: boolean }) => p.mine)).toBe(false);
  });

  it('votes, reactions and saves persist; Saved shows only saved posts; sample posts have no edit menu', async () => {
    await mountHub();
    const kofi = posts().find(a => a.getAttribute('aria-label')?.startsWith('Summer sublet'))!;
    expect(within(kofi).queryByRole('button', { name: 'Post actions' })).toBeNull();
    await act(async () => { fireEvent.click(within(kofi).getAllByRole('button', { name: 'Upvote' })[0]!); });
    await act(async () => { fireEvent.click(within(kofi).getByRole('button', { name: 'React 🫶' })); });
    await act(async () => { fireEvent.click(within(kofi).getByRole('button', { name: 'Save' })); });
    expect(state()).toMatchObject({ myVotes: { s2: 1 }, myReacts: { s2: ['🫶'] }, saved: ['s2'] });
    fireEvent.click(screen.getAllByRole('button', { name: /^Saved/ })[0]!);
    expect(titles()).toEqual(['Summer sublet near Home Park, $780/mo']);
  });

  it('threaded replies: reply, reply to a reply, edit, delete removes the branch', async () => {
    await mountHub();
    fireEvent.click(screen.getByRole('button', { name: 'Incoming in Fall: how did you find housing without seeing it?' }));
    const th = screen.getByRole('dialog');
    expect(within(th).getByText(/Video tour on a call/)).toBeTruthy();
    fireEvent.change(within(th).getByLabelText('Your reply'), { target: { value: 'Ask for a live video, not a recorded one.' } });
    await act(async () => { fireEvent.click(submitIn(th)); });
    const mine = state().replies.find((r: { mine?: boolean }) => r.mine);
    expect(mine).toMatchObject({ postId: 's9', parentId: null });
    const myLi = within(th).getByText('Ask for a live video, not a recorded one.').closest('li')!;
    fireEvent.click(within(myLi).getAllByRole('button', { name: 'Reply' })[0]!);
    fireEvent.change(within(myLi).getByLabelText('Reply to yourself'), { target: { value: 'And check the street view.' } });
    await act(async () => { fireEvent.click(submitIn(myLi)); });
    expect(state().replies.filter((r: { mine?: boolean }) => r.mine)).toHaveLength(2);
    fireEvent.click(within(myLi).getAllByRole('button', { name: 'Edit' })[0]!);
    fireEvent.change(within(myLi).getByLabelText('Edit reply'), { target: { value: 'Ask for a live video call.' } });
    await act(async () => { fireEvent.click(within(myLi).getByRole('button', { name: 'Save' })); });
    expect(state().replies.find((r: { id: string }) => r.id === mine.id)).toMatchObject({ text: 'Ask for a live video call.', edited: true });
    const li2 = within(th).getByText('Ask for a live video call.').closest('li')!;
    fireEvent.click(within(li2).getAllByRole('button', { name: 'Delete' })[0]!);
    await act(async () => { fireEvent.click(within(li2).getByRole('button', { name: 'Delete reply?' })); });
    expect(state().replies.some((r: { mine?: boolean }) => r.mine)).toBe(false);
  });

  it('drafting help only suggests; official sources are attached only when ticked', async () => {
    const findSources = vi.fn(async () => [{ title: 'OPT for F-1 students | USCIS', url: 'https://www.uscis.gov/opt' }]);
    await mountHub({ findSources });
    fireEvent.click(screen.getAllByRole('button', { name: 'Create' })[0]!);
    const dlg = screen.getByRole('dialog', { name: 'Create' });
    fireEvent.change(within(dlg).getByLabelText('Title'), { target: { value: 'Filing for STEM OPT next month' } });
    fireEvent.change(within(dlg).getByLabelText('Post'), { target: { value: 'My SEVIS is N0012345678, call 404-555-1234' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Suggest channel & flair' }));
    expect(within(dlg).getByRole('button', { name: 'First year' }).getAttribute('aria-pressed')).toBe('true'); // unchanged until Use
    fireEvent.click(within(dlg).getByRole('button', { name: 'Use this' }));
    expect(within(dlg).getByRole('button', { name: 'Visa & work' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(dlg).getByRole('button', { name: 'Check before posting' }));
    expect(within(dlg).getByText(/SEVIS or USCIS case number/)).toBeTruthy();
    expect(within(dlg).getByText(/phone number will be public/)).toBeTruthy();
    await act(async () => { fireEvent.click(within(dlg).getByRole('button', { name: 'Find official sources' })); });
    expect(findSources).toHaveBeenCalledOnce();
    fireEvent.click(within(dlg).getByRole('checkbox'));
    await act(async () => { fireEvent.click(within(dlg).getByRole('button', { name: 'Post' })); });
    expect(state().posts[0]).toMatchObject({ channel: 'visa', flair: ['OPT'], sources: [{ url: 'https://www.uscis.gov/opt' }] });
  });
});

describe('one navigation (Dec 16, 2026): Feed is its own tab, Community (/) is the chat, /chat keeps its deep links', () => {
  const mountChat = async () => { cleanup(); vi.resetModules(); const { ChatHome } = await import('@/components/community/ChatHome'); render(<ChatHome />); await act(async () => {}); };
  it('plain /chat and /chat?q= open Ask Caravan (the conversation at /askcaravan since Dec 19, 2026)', async () => {
    for (const [u, to] of [['/chat/', '/askcaravan/'], ['/chat/?q=halal', '/askcaravan/?q=halal']] as const) {
      replaced.length = 0; history.replaceState(null, '', u);
      await mountChat();
      expect(replaced).toEqual([to]);
      expect(screen.queryByText('ASK WORKSPACE')).toBeNull();
    }
  });
  it('the hub’s old addresses forward to their new homes: #yours → Account, #options → Compare options, #discover → Events', async () => {
    for (const [hash, to] of [['#yours', '/profile/'], ['#options', '/profile/'], ['#discover', '/events/']] as const) {
      replaced.length = 0; history.replaceState(null, '', `/chat/${hash}`);
      await mountChat();
      expect(replaced).toEqual([to]);
      expect(screen.queryByText('ASK WORKSPACE')).toBeNull();
    }
  });
  it('old deep links (/chat#market, /chat?kind=…#discover, /chat?place=…#discover) still open the workspace', async () => {
    for (const u of ['/chat/#market', '/chat/?kind=food#discover', '/chat/?place=p1#discover']) {
      replaced.length = 0; history.replaceState(null, '', u);
      await mountChat();
      expect(screen.getByText('ASK WORKSPACE')).toBeTruthy();
      expect(replaced).toEqual([]);
    }
  });
  it('Feed (hideNav) draws no tab bar of its own, keeps Create, and shows the same 10 posts in the same order', async () => {
    await mountHub({});
    const order = titles();
    cleanup(); vi.resetModules();
    const { FeedHome } = await import('@/components/community/FeedHome');
    render(<FeedHome />); await act(async () => {});
    // Dec 16, 2026 audit: the page is titled Feed, the app rail is the only side menu, and channels + sort sit in one chip row.
    expect(screen.getByRole('heading', { level: 1, name: 'Feed' })).toBeTruthy();
    expect(screen.queryAllByRole('navigation', { name: 'Community' })).toHaveLength(0);
    const channels = screen.getByRole('group', { name: 'Channel' });
    expect(within(channels).getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(screen.getByRole('group', { name: 'Sort' })).getByRole('button', { name: /Hot/ })).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThanOrEqual(10);
    expect(screen.queryByRole('button', { name: 'Ask Caravan' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Create' }).length).toBeGreaterThan(0);
    expect(titles()).toEqual(order);
    expect(order).toHaveLength(10);
  });
});
