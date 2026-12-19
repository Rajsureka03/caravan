// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let query = new URLSearchParams();
vi.mock('next/navigation', () => ({ useSearchParams: () => query, usePathname: () => '/chat/' }));
vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));

let store: Record<string, string> = {};
const saved = () => JSON.parse(store.caravan_profile_v1 ?? 'null');

const newPost = vi.fn();
/** Yours, as the Community hub hosts it (the hub passes its own rendered post lists). */
async function mount(ctx: Partial<{ posts: React.ReactNode; postCount: number; saved: React.ReactNode; savedCount: number }> = {}) {
  cleanup(); vi.resetModules();
  const { YoursHub } = await import('@/components/profile/YoursHub');
  const { ToastProvider } = await import('@/components/shell/Toast');
  render(<ToastProvider><YoursHub posts={null} postCount={0} saved={null} savedCount={0} newPost={newPost} {...ctx} /></ToastProvider>);
  await act(async () => {});
}
async function mountPublic() {
  cleanup(); vi.resetModules();
  const { ProfileScreen } = await import('@/components/profile/ProfileScreen');
  const { ToastProvider } = await import('@/components/shell/Toast');
  render(<ToastProvider><ProfileScreen /></ToastProvider>);
  await act(async () => {});
}
const dialog = () => screen.getByRole('dialog');
const done = () => fireEvent.click(within(dialog()).getByRole('button', { name: 'Done' }));
const cancel = () => fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));

beforeEach(() => {
  store = {}; query = new URLSearchParams();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); },
    removeItem: (k: string) => { delete store[k]; }, clear: () => { store = {}; },
  } });
});
afterEach(cleanup);

describe('Yours: the student profile hub', () => {
  it('owner view: hero, verified check, stats, roots + languages, labelled Sample', async () => {
    await mount();
    expect(screen.getByRole('heading', { level: 2, name: /Rohan Mehta/ })).toBeTruthy();
    expect(screen.getByRole('img', { name: '.edu verified' })).toBeTruthy();
    expect(screen.getByText("NYU Tandon • Computer Science '27")).toBeTruthy();
    expect(screen.getByText('Connections')).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Roots and languages' })).getByText(/Mumbai, India/)).toBeTruthy();
    expect(screen.getByText('Sample')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Yours' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit Profile' })).toBeTruthy();
  });

  it('Edit Profile: Done saves status, bio and interests (max 6); Cancel discards', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Profile' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: /Roommate search/ }));
    fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Bio' }), { target: { value: 'x'.repeat(200) } });
    for (const i of ['Chess', 'Hiking']) fireEvent.click(within(dialog()).getByRole('button', { name: i }));
    expect((within(dialog()).getByRole('button', { name: 'Gaming' }) as HTMLButtonElement).disabled).toBe(true);
    done();
    expect(saved().status_vibe.label).toBe('Roommate search');
    expect(saved().bio).toHaveLength(120);
    expect(saved().interests).toHaveLength(6);

    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Profile' }));
    fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Bio' }), { target: { value: 'changed' } });
    cancel();
    expect(saved().bio).toHaveLength(120);
  });

  it('Privacy: switches save instantly; Cancel restores; hiding home city updates the hero', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Privacy' }));
    const city = within(dialog()).getByRole('switch', { name: 'Show Home City' });
    fireEvent.click(city);
    expect(saved().privacy.show_home_city).toBe(false);
    expect(within(screen.getByRole('list', { name: 'Roots and languages' })).queryByText(/Mumbai/)).toBeNull();
    fireEvent.click(within(dialog()).getByRole('switch', { name: 'Allow DMs' }));
    cancel();
    expect(saved().privacy).toEqual({ show_home_city: true, edu_only_visibility: false, allow_direct_messages: true });
  });

  it('visitor view: wave toggles, saved jobs stay private, segmented tabs switch', async () => {
    await mount();
    fireEvent.click(screen.getByRole('radio', { name: 'visitor' }));
    expect(screen.getByRole('heading', { level: 2, name: /Amara Okafor/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Wave/ }));
    expect(screen.getByRole('button', { name: /Waved/ }).getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(store.caravan_profile_waves_v1!)).toEqual({ 'sample-amara': true });
    fireEvent.click(screen.getByRole('tab', { name: 'Events' }));
    expect(screen.getByText('Afrobeats Night')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Saved' }));
    expect(screen.getByText('Only Amara sees this')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit Profile' })).toBeNull();
  });

  it('/profile?u= shows another student, view only; DMs off and unverified are respected', async () => {
    query = new URLSearchParams('u=mingyu.lee');
    await mountPublic();
    expect(screen.queryByRole('radio', { name: 'owner' })).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: /Min-gyu Lee/ })).toBeTruthy();
    expect(screen.queryByRole('img', { name: '.edu verified' })).toBeNull();
    expect((screen.getByRole('button', { name: /DMs off/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(screen.getByRole('list', { name: 'Roots and languages' })).queryByText(/Seoul/)).toBeNull();
  });

  it('a handle that is not another student renders nothing and goes to Account (/profile/)', async () => {
    const replace = vi.fn();
    vi.stubGlobal('location', { ...window.location, href: 'http://x/next/profile/?u=nobody', hash: '', replace });
    await mountPublic();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(replace).toHaveBeenCalledWith('http://x/next/profile/');
    vi.unstubAllGlobals();
  });

  it('one Posts | Events | Saved switcher holds your posts, events and saved items', async () => {
    store['cv-saved-v1'] = JSON.stringify([{ kind: 'event', id: 'e9', title: 'Holi on the Quad', meta: 'Mar 14', href: '/events/' }, { kind: 'place', id: 'p1', title: 'Saravanaa Bhavan', href: '/discover/' }]);
    store.caravan_v3_state = JSON.stringify({ savedJobs: ['https://x/job'], rsvps: ['a', 'b'] });
    await mount({ posts: <p>MY POST CARDS</p>, postCount: 1, saved: <p>SAVED POST CARDS</p>, savedCount: 1 });
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(['Posts', 'Events', 'Saved']);
    expect(screen.getByText('MY POST CARDS')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Events' }));
    expect(screen.getByText('Holi on the Quad')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Saved' }));
    expect(screen.getByText('SAVED POST CARDS')).toBeTruthy();
    expect(screen.getByText('Saravanaa Bhavan')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Saved jobs/ }).getAttribute('href')).toBe('/jobs/?saved=1');
    expect(screen.queryByText('Holi on the Quad')).toBeNull();
  });

  it('no posts yet: Create opens the hub composer', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(newPost).toHaveBeenCalled();
  });

  it('follows the app look until picked (light by default); the toggle persists and sets data-theme', async () => {
    await mount();
    expect(document.querySelector('.cv-profile')!.getAttribute('data-theme')).toBe('light');
    fireEvent.click(screen.getByRole('button', { name: 'Dark appearance' }));
    expect(document.querySelector('.cv-profile')!.getAttribute('data-theme')).toBe('dark');
    expect(store.caravan_profile_theme_v1).toBe('"dark"');
  });
});
