// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'caravan_campus_v1';
let store: Record<string, string> = {};
const state = () => JSON.parse(store[KEY] ?? '{}');

/** The store keeps one in-memory copy per module, so each test loads a fresh module. */
async function mount() {
  cleanup();
  vi.resetModules();
  const { CampusSocial } = await import('@/components/campus/CampusSocial');
  render(<CampusSocial showFilterPills />);
  await act(async () => {});
}
const feed = () => screen.getAllByRole('list', { name: 'Posts' })[0]!;
const cards = () => within(feed()).getAllByRole('article');

beforeEach(() => {
  store = {};
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); },
    removeItem: (k: string) => { delete store[k]; }, clear: () => { store = {}; },
  } });
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo; });
afterEach(cleanup);

describe('Caravan Campus', () => {
  it('opens with 14 Sample seed posts, filters by pill, circle and search', async () => {
    await mount();
    expect(cards()).toHaveLength(14);
    expect(screen.getAllByText('Sample').length).toBeGreaterThanOrEqual(14);
    fireEvent.click(screen.getByRole('button', { name: 'Housing' }));
    expect(cards().map(c => c.getAttribute('aria-label'))).toEqual(['Summer sublet, Home Park', 'Room for Spring, Tempe']);
    fireEvent.click(screen.getByRole('button', { name: 'For You' }));
    fireEvent.click(screen.getByRole('listitem', { name: 'Diwali Night, Purdue' }));
    expect(cards()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Clear circle' }));
    fireEvent.change(screen.getByPlaceholderText('Search posts, people, schools'), { target: { value: 'korean ucla' } });
    expect(cards().map(c => c.getAttribute('aria-label'))).toEqual(['Best tteokbokki near Westwood']);
  });

  it('creates, edits and deletes your own post, and it survives a reload', async () => {
    await mount();
    fireEvent.click(screen.getAllByRole('button', { name: /Create/ })[0]!);
    const dlg = screen.getByRole('dialog', { name: 'New post' });
    fireEvent.click(within(dlg).getByRole('radio', { name: 'Sublet' }));
    fireEvent.change(within(dlg).getByLabelText('Title'), { target: { value: 'Studio near NYU' } });
    fireEvent.change(within(dlg).getByLabelText('Post'), { target: { value: 'Jan to May, furnished.' } });
    fireEvent.change(within(dlg).getByLabelText('Price'), { target: { value: '$1,400/mo' } });
    expect(within(within(dlg).getByRole('region', { name: 'Preview' })).getByText('$1,400/mo')).toBeTruthy();
    await act(async () => { fireEvent.click(within(dlg).getByRole('button', { name: 'Post' })); });
    expect(cards()[0]!.getAttribute('aria-label')).toBe('Studio near NYU');
    expect(state().posts[0]).toMatchObject({ title: 'Studio near NYU', cat: 'housing', price: '$1,400/mo', mine: true });

    await mount(); // reload from localStorage
    const mine = cards()[0]!;
    fireEvent.click(within(mine).getByRole('button', { name: 'Post actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const edit = screen.getByRole('dialog', { name: 'Edit post' });
    fireEvent.change(within(edit).getByLabelText('Title'), { target: { value: 'Studio near NYU (Jan–May)' } });
    await act(async () => { fireEvent.click(within(edit).getByRole('button', { name: 'Save changes' })); });
    expect(state().posts[0]).toMatchObject({ title: 'Studio near NYU (Jan–May)', edited: true });

    fireEvent.click(within(cards()[0]!).getByRole('button', { name: 'Post actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const confirm = screen.getByRole('alertdialog');
    await act(async () => { fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' })); });
    expect(state().posts.some((p: { mine?: boolean }) => p.mine)).toBe(false);
    expect(cards()).toHaveLength(14);
  });

  it('sample posts can be hidden but never edited or deleted', async () => {
    await mount();
    fireEvent.click(within(cards()[0]!).getByRole('button', { name: 'Post actions' }));
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: 'Hide post' })); });
    expect(cards()).toHaveLength(13);
    expect(state().hidden).toHaveLength(1);
  });

  it('likes, reactions, bookmarks, the Saved view, joining groups and the theme persist', async () => {
    await mount();
    const kenji = cards().find(c => c.getAttribute('aria-label') === 'Summer sublet, Home Park')!;
    await act(async () => { fireEvent.click(within(kenji).getByRole('button', { name: 'Like' })); });
    await act(async () => { fireEvent.click(within(kenji).getByRole('button', { name: 'React 🙌' })); });
    await act(async () => { fireEvent.click(within(kenji).getByRole('button', { name: 'Save' })); });
    expect(within(kenji).getByRole('button', { name: 'Unlike' }).textContent).toContain('42');
    expect(state()).toMatchObject({ liked: ['s2'], saved: ['s2'], reacted: { s2: ['🙌'] } });

    fireEvent.click(screen.getAllByRole('button', { name: 'Saved' })[0]!);
    expect(screen.getByRole('heading', { name: 'Saved' })).toBeTruthy();
    expect(cards().map(c => c.getAttribute('aria-label'))).toEqual(['Summer sublet, Home Park']);
    fireEvent.click(screen.getByRole('button', { name: 'Events' }));
    expect(screen.getByText('No saved posts match')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Groups' })[0]!);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Join Diwali Night' })); });
    expect(state().joined).toEqual(['diwali']);

    // Follows the app's look (the light look by default); a picked theme is kept.
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' })); });
    expect(state().theme).toBe('dark');
    expect(state().themeSet).toBe(true);
    await mount();
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeTruthy();
  });
});
