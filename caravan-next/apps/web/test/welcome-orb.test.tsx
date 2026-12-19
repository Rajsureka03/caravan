// @vitest-environment jsdom
// Welcome back flag orb (Dec 18, 2026): the country catalog and its flag files, the weighted cycle (popular-first, no quick
// repeats), the flag prefix under /next, and the splash: unchanged with the flag off; with it on, a frosted welcome with the
// orb (CSS fallback in jsdom, which has no WebGL). v2 (Dec 18): the members' welcome is ambient (no buttons, no caption),
// sits under the tab bar, and after 2 s / one tap / Escape goes on to Feed once; tapping a tab goes there instead.
import fs from 'node:fs';
import path from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({ path: '/', push: (() => {}) as (href: string) => void }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.path, useRouter: () => ({ push: (h: string) => nav.push(h), replace() {} }) }));
// jsdom has no animation frames, so framer-motion's exit fade never ends: remove on close straight away.
vi.mock('framer-motion', async () => ({ ...(await vi.importActual<object>('framer-motion')), AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

let reduce = false;
beforeEach(() => {
  const store = () => { const mem = new Map<string, string>(); return { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 }; };
  Object.defineProperty(window, 'localStorage', { configurable: true, value: store() });
  Object.defineProperty(window, 'sessionStorage', { configurable: true, value: store() });
  window.history.replaceState(null, '', '/');
  nav.path = '/'; nav.push = vi.fn();
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: reduce && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  HTMLCanvasElement.prototype.getContext = (() => null) as never; // no WebGL in jsdom: the CSS orb
});
afterEach(() => { cleanup(); vi.useRealTimers(); reduce = false; document.head.querySelectorAll('script').forEach(s => s.remove()); });

const seq = (vals: number[]) => { let i = 0; return () => vals[i++ % vals.length]!; };

describe('country catalog', () => {
  it('has 180+ unique ISO alpha-2 countries with tiers, and a flag file for each', async () => {
    const { COUNTRIES } = await import('../lib/countries');
    expect(COUNTRIES.length).toBeGreaterThanOrEqual(180);
    const codes = COUNTRIES.map(c => c.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.every(c => /^[A-Z]{2}$/.test(c))).toBe(true);
    expect(COUNTRIES.filter(c => c.tier === 1).length).toBeGreaterThanOrEqual(15);
    expect(COUNTRIES.find(c => c.code === 'IN')).toMatchObject({ name: 'India', region: 'south-asia', tier: 1 });
    for (const c of codes) expect(fs.existsSync(path.join(__dirname, '../public/flags', `${c.toLowerCase()}.svg`)), c).toBe(true);
  });

  it('serves flags under the app prefix taken from its own /_next/ script', async () => {
    const { flagSrc, basePath } = await import('../lib/countries');
    expect(basePath()).toBe('');
    expect(flagSrc('IN')).toBe('/flags/in.svg');
    const s = document.createElement('script'); s.src = '/next/_next/static/chunks/main.js'; document.head.appendChild(s);
    expect(basePath()).toBe('/next');
    expect(flagSrc('BR')).toBe('/next/flags/br.svg');
  });
});

describe('flag cycle', () => {
  it('draws about 75% from tiers 1–2 and never repeats within the last 12', async () => {
    const { createFlagCycle, RECENT } = await import('../lib/flagCycle');
    let x = 7; const rand = () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
    const cyc = createFlagCycle({ rand }), seen: string[] = [];
    let popular = 0;
    for (let i = 0; i < 4000; i++) { const c = cyc.next(); if (c.tier < 3) popular++; seen.push(c.code); }
    expect(popular / 4000).toBeGreaterThan(0.68);
    expect(popular / 4000).toBeLessThan(0.82);
    for (let i = RECENT; i < seen.length; i++) expect(seen.slice(i - RECENT, i)).not.toContain(seen[i]);
    expect(new Set(seen).size).toBeGreaterThan(150); // the long tail does come round
  });

  it('starts with the given country, then follows the weights', async () => {
    const { createFlagCycle } = await import('../lib/flagCycle');
    const { COUNTRIES } = await import('../lib/countries');
    const cyc = createFlagCycle({ first: 'ke', rand: seq([0.1, 0]) });
    expect(cyc.next().code).toBe('KE');
    const second = cyc.next();
    expect(second.tier).toBeLessThan(3);
    expect(second.code).toBe(COUNTRIES.find(c => c.tier < 3)!.code);
    // a tiny catalog still works without getting stuck
    const two = createFlagCycle({ countries: COUNTRIES.slice(0, 2), rand: seq([0.9]) });
    const run = [two.next().code, two.next().code, two.next().code];
    expect(run[0]).not.toBe(run[1]); expect(run[2]).toBe(run[0]); // with two, they alternate
  });
});

describe('Welcome back splash', () => {
  const orbOn = () => window.localStorage.setItem('caravan-next.flags', JSON.stringify({ welcomeOrb: true }));
  const layer = () => document.querySelector('[data-welcome-orb]') as HTMLElement | null;

  it('flag off, signed out: the plain two-second splash, no orb, stays on the page', async () => {
    vi.useFakeTimers();
    const { Splash } = await import('../components/shell/Splash');
    render(<Splash />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(screen.getByRole('status').textContent).toContain('Welcome back');
    expect(layer()).toBeNull();
    expect(document.querySelector('.wfo-css, canvas')).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
    expect(screen.queryByText('Welcome back')).toBeNull();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it('orb welcome: ambient orb under the tab bar, no buttons or caption, greeting announced', async () => {
    orbOn(); reduce = true;
    const { Splash } = await import('../components/shell/Splash');
    render(<Splash />);
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    const el = layer()!;
    expect(el.className).toContain('spatial-frost');
    expect(el.className).toContain('z-[25]'); // the tab bar (z-30) stays above and usable
    expect(el.querySelectorAll('button')).toHaveLength(0);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Welcome back');
    const orb = el.querySelector('.wfo-css')!.parentElement!;
    expect(orb.getAttribute('aria-hidden')).toBe('true');
    expect(orb.className).toContain('pointer-events-none');
    expect(el.querySelector('.wfo-css img')!.getAttribute('src')).toMatch(/^\/flags\/[a-z]{2}\.svg$/);
  });

  it('after 2 seconds it goes on to Feed, once', async () => {
    orbOn(); vi.useFakeTimers();
    const { Splash, ORB_SPLASH_MS } = await import('../components/shell/Splash');
    expect(ORB_SPLASH_MS).toBe(2000);
    render(<Splash />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(layer()).not.toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(layer()).toBeNull();
    expect(nav.push).toHaveBeenCalledTimes(1);
    expect(nav.push).toHaveBeenCalledWith('/feed/');
  });

  it('one tap goes straight on to Feed; a second tap or the timer does nothing more', async () => {
    orbOn(); vi.useFakeTimers();
    const { Splash } = await import('../components/shell/Splash');
    render(<Splash />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    const el = layer()!;
    fireEvent.click(el); fireEvent.click(el);
    fireEvent.keyDown(document, { key: 'Escape' });
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(nav.push).toHaveBeenCalledTimes(1);
    expect(layer()).toBeNull();
  });

  it('tapping a tab goes to that tab, not Feed', async () => {
    orbOn(); vi.useFakeTimers();
    const { Splash } = await import('../components/shell/Splash');
    const r = render(<Splash />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    nav.path = '/events/';
    r.rerender(<Splash />);
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(layer()).toBeNull();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it('already on Feed: fades away without navigating', async () => {
    orbOn(); vi.useFakeTimers(); nav.path = '/feed/';
    const { Splash } = await import('../components/shell/Splash');
    render(<Splash />);
    await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
    expect(layer()).toBeNull();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it('a Strict Mode double mount still shows it once and navigates once', async () => {
    orbOn(); vi.useFakeTimers();
    const { StrictMode } = await import('react');
    const { Splash } = await import('../components/shell/Splash');
    render(<StrictMode><Splash /></StrictMode>);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(document.querySelectorAll('[data-welcome-orb]')).toHaveLength(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
    expect(nav.push).toHaveBeenCalledTimes(1);
  });

  it('the ambient CSS orb holds one flag: no buttons, no caption, no auto-advance', async () => {
    vi.useFakeTimers();
    const { WelcomeFlagOrb, TURN_S } = await import('../components/shell/WelcomeFlagOrb');
    render(<WelcomeFlagOrb ambient first="IN" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(document.querySelector('[aria-live]')).toBeNull();
    expect(document.querySelectorAll('button')).toHaveLength(0);
    expect(document.querySelector('.wfo-css img')!.getAttribute('src')).toBe('/flags/in.svg');
    await act(async () => { await vi.advanceTimersByTimeAsync(TURN_S * 3000); });
    expect(document.querySelector('.wfo-css img')!.getAttribute('src')).toBe('/flags/in.svg');
  });

  it('the full orb (not the welcome) still advances by itself, and Pause stops it', async () => {
    vi.useFakeTimers();
    const { WelcomeFlagOrb, TURN_S } = await import('../components/shell/WelcomeFlagOrb');
    render(<WelcomeFlagOrb first="IN" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    const caption = document.querySelector('[aria-live="polite"]')!;
    expect(caption.textContent).toBe('India');
    await act(async () => { await vi.advanceTimersByTimeAsync(TURN_S * 1000 + 10); });
    const after = caption.textContent;
    expect(after).not.toBe('India');
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(TURN_S * 3000); });
    expect(caption.textContent).toBe(after);
  });
});

describe('orb for new members only', () => {
  it('counts accounts up to 14 days old as new', async () => {
    const { isNewMember, NEW_MEMBER_DAYS } = await import('../components/shell/Splash');
    const now = Date.parse('2026-12-18T12:00:00Z'), day = 86_400_000;
    expect(NEW_MEMBER_DAYS).toBe(14);
    expect(isNewMember(new Date(now - 2 * day).toISOString(), now)).toBe(true);
    expect(isNewMember(new Date(now - 14 * day).toISOString(), now)).toBe(true);
    expect(isNewMember(new Date(now - 15 * day).toISOString(), now)).toBe(false);
    expect(isNewMember(null, now)).toBe(false);
    expect(isNewMember('not a date', now)).toBe(false);
  });

  it('greets once per person per session, so joining after a signed-out visit still gets a welcome', async () => {
    const { splashSeen } = await import('../components/shell/Splash');
    expect(splashSeen(null, 'anon')).toBe(false);
    expect(splashSeen('anon', 'anon')).toBe(true);
    expect(splashSeen('1', 'anon')).toBe(true);       // older sessions
    expect(splashSeen('anon', 'u-new')).toBe(false);  // signed out, then signed up
    expect(splashSeen('u-new', 'u-new')).toBe(true);
  });

  const withMember = async (createdAt: string | null) => {
    vi.resetModules();
    vi.doMock('@/lib/auth', () => ({ getSession: () => ({ user: { id: 'u1' } }), firstName: () => 'Maya', accountCreatedAt: async () => createdAt }));
    const { Splash } = await import('../components/shell/Splash');
    render(<Splash />);
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    vi.doUnmock('@/lib/auth');
  };

  it('a member who joined this week gets the orb', async () => {
    await withMember(new Date(Date.now() - 3 * 86_400_000).toISOString());
    expect(document.querySelector('[data-welcome-orb]')).not.toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Welcome back, Maya');
    expect(document.querySelector('.wfo-css')).not.toBeNull();
  });

  it('an older member gets the plain welcome', async () => {
    await withMember(new Date(Date.now() - 90 * 86_400_000).toISOString());
    expect(document.querySelector('[data-welcome-orb]')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Welcome back, Maya');
  });
});

describe('missing flag file', () => {
  it('skips a country whose flag fails to load, and hides a broken caption flag', async () => {
    reduce = true;
    const { WelcomeFlagOrb } = await import('../components/shell/WelcomeFlagOrb');
    render(<WelcomeFlagOrb first="IN" />);
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    const caption = document.querySelector('[aria-live="polite"]')!;
    expect(caption.textContent).toBe('India');
    fireEvent.error(caption.querySelector('img')!);
    expect((caption.querySelector('img') as HTMLImageElement).hidden).toBe(true); // name stays, no broken icon
    fireEvent.error(document.querySelector('.wfo-css img')!);
    expect(caption.textContent).not.toBe('India');
    fireEvent.click(screen.getByRole('button', { name: 'Previous country' }));
    expect(caption.textContent).not.toBe('India'); // the missing one isn't offered again
  });
});

describe('sign in backdrop', () => {
  it('shows the frosted spatial backdrop for everyone, no flag needed', async () => {
    vi.doMock('next/navigation', () => ({ usePathname: () => '/signin/', useRouter: () => ({ replace() {}, push() {} }), useSearchParams: () => new URLSearchParams() }));
    vi.doMock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));
    vi.resetModules();
    const { SignInPage } = await import('../components/auth/AuthPages');
    render(<SignInPage />);
    await act(async () => { await new Promise(r => setTimeout(r, 10)); });
    expect(document.querySelector('.auth-backdrop')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Sign in to Caravan' })).toBeTruthy();
  });
});
