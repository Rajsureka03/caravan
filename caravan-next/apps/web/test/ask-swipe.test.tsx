// @vitest-environment jsdom
// Dec 17, 2026 (Raj): on phones Ask Caravan collapses to a slim handle above the tab bar; swipe up or tap opens it, swipe
// down closes it, and the drawer never covers the tab bar. The gesture itself is checked in a real browser (touch).
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let path = '/events/', fine = false;
vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
const pushed: string[] = [];
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace() {}, push: (u: string) => void pushed.push(u) }), usePathname: () => path }));

beforeEach(() => {
  vi.resetModules(); pushed.length = 0; fine = false; path = '/events/';
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example'); vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON', 'anon');
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([])));
  // A phone: narrower than 1024px, touch (no fine pointer).
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce') || (fine && q.includes('pointer: fine')), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
  window.sessionStorage.clear();
  Element.prototype.scrollTo = function () {} as never;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
vi.setConfig({ testTimeout: 30000 });
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
async function mount() {
  const { ToastProvider } = await import('../components/shell/Toast');
  const { ShellProvider } = await import('../components/shell/Shell');
  render(<ToastProvider><ShellProvider><div /></ShellProvider></ToastProvider>);
  await flush();
}

describe('Ask Caravan on phones', () => {
  it('collapses to a slim handle above the tab bar instead of the typing bar', async () => {
    await mount();
    expect(screen.queryByRole('search', { name: 'Ask Caravan' })).toBeNull();
    const handle = screen.getByRole('button', { name: 'Open Ask Caravan' });
    expect(handle.textContent).toBe('Ask Caravan');
    expect(['none', 'pan-x']).toContain(handle.style.touchAction); // the handle takes vertical swipes; the page keeps its scrolling
    expect((handle.parentElement as HTMLElement).style.bottom).toContain('4.75rem');
  });

  it('tap opens a drawer that sits above the tab bar and does not pop the keyboard; Escape closes it back to the handle', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Open Ask Caravan' }));
    await flush(); await act(async () => { await new Promise(r => setTimeout(r, 40)); });
    const panel = screen.getByRole('dialog', { name: 'Ask Caravan' });
    expect(panel.style.bottom).toMatch(/max\(calc\(4\.75rem/);
    expect(panel.querySelector('[data-swipe-zone]')?.className).toContain('touch-none'); // the swipe zone is the top strip only
    expect(panel.querySelector('[data-swipe-zone] textarea')).toBeNull(); // the conversation and box scroll and type as usual
    expect(document.activeElement).toBe(panel);
    expect(document.activeElement).not.toBe(within(panel).getByRole('textbox', { name: 'Ask Caravan' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ask Caravan' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Open Ask Caravan' })).toBeTruthy();
  });

  it('with a mouse or trackpad the box is ready to type in', async () => {
    fine = true;
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Open Ask Caravan' }));
    await flush(); await act(async () => { await new Promise(r => setTimeout(r, 40)); });
    const panel = screen.getByRole('dialog', { name: 'Ask Caravan' });
    expect(document.activeElement).toBe(within(panel).getByRole('textbox', { name: 'Ask Caravan' }));
  });

  it('on Feed the handle goes to Welcome back, like the bar does', async () => {
    path = '/feed/';
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Open Ask Caravan' }));
    await flush();
    expect(pushed).toEqual(['/']);
    expect(screen.queryByRole('dialog', { name: 'Ask Caravan' })).toBeNull();
  });

  it('is not on Community or Chat, where the page is the conversation', async () => {
    for (const p of ['/', '/chat/']) {
      path = p; await mount();
      expect(screen.queryByRole('button', { name: 'Open Ask Caravan' })).toBeNull();
      cleanup();
    }
  });
});
