// @vitest-environment jsdom
// Dec 19, 2026 (founder brief): the violet glass look is on for everyone (html[data-skin="violet"] on top of the black
// look); a device that saves `violetGlass` off gets the black look back. Plus the About page from the header.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
beforeEach(() => {
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
  vi.stubGlobal('localStorage', window.localStorage);
  vi.resetModules(); document.documentElement.dataset.look = 'indigo'; document.documentElement.dataset.skin = 'violet'; window.history.replaceState(null, '', '/'); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const flush = async () => { for (let i = 0; i < 4; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
const run = async () => { const { LOOK_SCRIPT } = await import('../lib/look'); new Function(LOOK_SCRIPT)(); };

describe('violet glass switch', () => {
  it('ships on; other saved flags leave it on', async () => {
    const { FLAGS } = await import('../lib/flags');
    expect(FLAGS.violetGlass).toBe(true);
    localStorage.setItem('caravan-next.flags', JSON.stringify({ actionCards: true }));
    await run();
    expect(document.documentElement.dataset.skin).toBe('violet');
    expect(document.documentElement.dataset.look).toBe('indigo');
  });
  it('saved off: the black look, before paint and after load', async () => {
    localStorage.setItem('caravan-next.flags', JSON.stringify({ violetGlass: false }));
    await run();
    expect(document.documentElement.dataset.skin).toBeUndefined();
    expect(document.documentElement.dataset.look).toBe('indigo');
    document.documentElement.dataset.skin = 'violet';
    const { LookSync } = await import('../components/shell/LookSync');
    render(<LookSync />); await flush();
    expect(document.documentElement.dataset.skin).toBeUndefined();
  });
  it('bad saved JSON is safe', async () => {
    localStorage.setItem('caravan-next.flags', '{oops');
    await run();
    expect(document.documentElement.dataset.skin).toBe('violet');
  });
});

describe('About', () => {
  it('says what Caravan is, lists the hubs and links each tab, Account and Privacy', async () => {
    const { AboutPage } = await import('../components/about/AboutPage');
    render(<AboutPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Caravan' })).toBeTruthy();
    expect(screen.getByText(/Anything marked Sample is an example/)).toBeTruthy();
    const { HUBS } = await import('../lib/hubs');
    for (const h of HUBS) expect(screen.getByRole('link', { name: new RegExp(h.label) }).getAttribute('href')).toBe(`/feed/?hub=${h.id}`);
    for (const [n, href] of [['Community', '/'], ['Feed', '/feed/'], ['Ask Caravan', '/askcaravan/'], ['Events', '/events/'], ['Messages', '/messages/'], ['Account', '/profile/'], ['Privacy', '/settings/privacy/']])
      expect(screen.getByRole('link', { name: new RegExp(`^${n}`) }).getAttribute('href')).toBe(href);
  });
});
