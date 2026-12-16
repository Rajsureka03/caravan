// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let query = new URLSearchParams();
vi.mock('next/navigation', () => ({ useSearchParams: () => query, usePathname: () => '/profile/' }));

let store: Record<string, string> = {};
const saved = () => JSON.parse(store.caravan_profile_v1 ?? 'null');

async function mount() {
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

describe('Student profile', () => {
  it('owner view: hero, verified check, stats, roots + languages, labelled Sample', async () => {
    await mount();
    expect(screen.getByRole('heading', { level: 1, name: /Rohan Mehta/ })).toBeTruthy();
    expect(screen.getByRole('img', { name: '.edu verified' })).toBeTruthy();
    expect(screen.getByText("NYU Tandon • Computer Science '27")).toBeTruthy();
    expect(screen.getByText('Connections')).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Roots and languages' })).getByText(/Mumbai, India/)).toBeTruthy();
    expect(screen.getByText('Sample')).toBeTruthy();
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
    expect(screen.getByRole('heading', { level: 1, name: /Amara Okafor/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Wave/ }));
    expect(screen.getByRole('button', { name: /Waved/ }).getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(store.caravan_profile_waves_v1!)).toEqual({ 'sample-amara': true });
    fireEvent.click(screen.getByRole('tab', { name: 'Events' }));
    expect(screen.getByText('Afrobeats Night')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Saved' }));
    expect(screen.getByText('Only Amara sees this')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit Profile' })).toBeNull();
  });

  it('?u= picks the visited student; DMs off and unverified are respected', async () => {
    query = new URLSearchParams('u=mingyu.lee');
    store.caravan_profile_mode_v1 = '"visitor"';
    await mount();
    expect(screen.getByRole('heading', { level: 1, name: /Min-gyu Lee/ })).toBeTruthy();
    expect(screen.queryByRole('img', { name: '.edu verified' })).toBeNull();
    expect((screen.getByRole('button', { name: /DMs off/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(screen.getByRole('list', { name: 'Roots and languages' })).queryByText(/Seoul/)).toBeNull();
  });

  it('light/dark toggle persists and sets data-theme', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Light appearance' }));
    expect(document.querySelector('.cv-profile')!.getAttribute('data-theme')).toBe('light');
    expect(store.caravan_profile_theme_v1).toBe('"light"');
  });
});
