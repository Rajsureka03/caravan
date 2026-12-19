// @vitest-environment jsdom
// Dec 17, 2026 (Raj): swipe down closes the drawer and it never covers the tab bar (the gesture itself is checked in a real
// browser). Dec 19, 2026: the handle and the typing bar are gone; the header's Ask button opens the drawer.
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
  const { ShellProvider, useShell } = await import('../components/shell/Shell');
  // Stands in for the header's round Ask button (components/social/SocialFrame).
  function Opener() { const shell = useShell(); return <button type="button" onClick={() => shell.openAsk()}>Ask Caravan</button>; }
  render(<ToastProvider><ShellProvider><Opener /></ShellProvider></ToastProvider>);
  await flush();
}
const open = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Ask Caravan' }));
  await flush(); await act(async () => { await new Promise(r => setTimeout(r, 40)); });
  return screen.getByRole('dialog', { name: 'Ask Caravan' });
};

// Dec 19, 2026 (violet glass shell): no floating bar or handle any more. The header's round Ask button opens the drawer,
// which sits above the floating dock, phone-width and centred on every screen.
describe('Ask Caravan drawer', () => {
  it('no floating Ask bar or handle on any page', async () => {
    await mount();
    expect(screen.queryByRole('search', { name: 'Ask Caravan' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open Ask Caravan' })).toBeNull();
  });

  it('opens above the dock, phone-width, without popping the keyboard on touch; Escape closes it', async () => {
    await mount();
    const panel = await open();
    expect(panel.style.bottom).toMatch(/max\(calc\(5\.5rem/);
    expect(panel.className).toContain('max-w-[414px]');
    expect(panel.querySelector('[data-swipe-zone]')?.className).toContain('touch-none'); // the swipe zone is the top strip only
    expect(panel.querySelector('[data-swipe-zone] textarea')).toBeNull();
    expect(document.activeElement).toBe(panel);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ask Caravan' })).toBeNull());
  });

  it('with a mouse or trackpad the box is ready to type in', async () => {
    fine = true;
    await mount();
    const panel = await open();
    expect(document.activeElement).toBe(within(panel).getByRole('textbox', { name: 'Ask Caravan' }));
  });

  it('opens on Community and Feed too, but not on Ask Caravan or Chat, where the page is the conversation', async () => {
    for (const p of ['/', '/feed/']) {
      path = p; await mount();
      expect(await open()).toBeTruthy(); expect(pushed).toEqual([]);
      cleanup();
    }
    for (const p of ['/askcaravan/', '/chat/']) {
      path = p; await mount();
      fireEvent.click(screen.getByRole('button', { name: 'Ask Caravan' })); await flush();
      expect(screen.queryByRole('dialog', { name: 'Ask Caravan' })).toBeNull();
      cleanup();
    }
  });
});
