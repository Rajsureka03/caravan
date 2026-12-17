// @vitest-environment jsdom
// Dec 17, 2026 (Raj): the red Sign Out at the bottom of your own Account. Only for a signed-in member viewing their own
// profile; "Signing out…" and disabled while it works; the page switches to its signed-out view; an offline note when
// Supabase can't be reached, and the button never stays stuck.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => '/profile/', useRouter: () => ({ replace() {}, push() {}, prefetch() {} }) }));
vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));

const SESSION = { access_token: 'at', refresh_token: 'rt', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'm1', email: 'maya@example.edu' }, profile: null, meta: { first_name: 'Maya' } };
let store: Record<string, string>;
let logout: () => Promise<Response>;

async function mount() {
  cleanup(); vi.resetModules();
  const { YoursHub } = await import('@/components/profile/YoursHub');
  const { ToastProvider } = await import('@/components/shell/Toast');
  render(<ToastProvider><YoursHub posts={null} postCount={0} saved={null} savedCount={0} newPost={() => {}} /></ToastProvider>);
  await act(async () => { await new Promise(r => setTimeout(r, 0)); });
}
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };

beforeEach(() => {
  store = {};
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); },
    removeItem: (k: string) => { delete store[k]; }, clear: () => { store = {}; },
  } });
  logout = async () => new Response(null, { status: 204 });
  vi.stubGlobal('fetch', vi.fn(async (u: string) => String(u).includes('/auth/v1/logout') ? logout() : new Response('null')));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
vi.setConfig({ testTimeout: 30000 });

describe('Account: Sign Out', () => {
  it('signed out (the Sample preview): no Sign Out', async () => {
    await mount();
    expect(screen.queryByRole('button', { name: 'Sign Out' })).toBeNull();
  });

  it('signed in: one red Sign Out, last on the page, under who is signed in', async () => {
    store['caravan-next.session'] = JSON.stringify(SESSION);
    await mount();
    const btn = screen.getByRole('button', { name: 'Sign Out' });
    expect(btn.className).toContain('pf-danger');
    const exit = screen.getByRole('region', { name: 'Session' });
    expect(exit.textContent).toContain('maya@example.edu');
    const after: Element[] = []; for (let n = exit.nextElementSibling; n; n = n.nextElementSibling) if (n.textContent?.trim()) after.push(n);
    expect(after).toEqual([]); // nothing visible below it
  });

  it('"Signing out…" and disabled while Supabase is told, then the signed-out view and a toast', async () => {
    store['caravan-next.session'] = JSON.stringify(SESSION);
    let finish!: () => void;
    logout = () => new Promise(res => { finish = () => res(new Response(null, { status: 204 })); });
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' })); await flush();
    expect(store['caravan-next.session']).toBeUndefined(); // signed out on this device at once
    const busy = screen.getByRole('button', { name: 'Signing out…' }) as HTMLButtonElement;
    expect(busy.disabled).toBe(true); expect(busy.getAttribute('aria-busy')).toBe('true');
    const logouts = () => (fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls.filter(c => String(c[0]).includes('/auth/v1/logout')).length;
    expect(logouts()).toBe(1);
    fireEvent.click(busy); await flush();
    expect(logouts()).toBe(1); // a second press sends nothing
    expect(screen.queryByText('maya@example.edu')).toBeNull(); // no signed-in details left behind
    await act(async () => { finish(); }); await flush();
    expect(screen.queryByRole('button', { name: /Sign Out|Signing out/ })).toBeNull();
    expect(screen.getByText('You’re signed out.')).toBeTruthy();
  });

  it('offline: still signed out on this device, with a note to check the connection', async () => {
    store['caravan-next.session'] = JSON.stringify(SESSION);
    logout = async () => { throw new TypeError('offline'); };
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' })); await flush();
    expect(screen.getByText(/Signed out on this device/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign Out' })).toBeNull();
  });
});
