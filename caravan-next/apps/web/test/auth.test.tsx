// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const replaced: string[] = [];
vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace: (u: string) => void replaced.push(u), push: () => {} }), usePathname: () => '/signin/' }));

type Any = Record<string, any>;
const calls: { url: string; method: string; body: Any | null }[] = [];
let route: (url: string, body: Any | null) => Response | unknown = () => ({});

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON', 'anon');
  calls.length = 0; replaced.length = 0; route = () => ({});
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), method: init?.method ?? 'GET', body });
    const r = route(String(url), body);
    return r instanceof Response ? r : Response.json(r);
  }));
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } });
  window.history.replaceState(null, '', '/signin/?next=%2Fevents%2F');
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
const TOKEN = { access_token: 'at', refresh_token: 'rt', expires_in: 3600, user: { id: 'u1', email: 'ana@school.edu', user_metadata: {} } };

async function signInPage() { const { SignInPage } = await import('../components/auth/AuthPages'); render(<SignInPage />); await flush(); }
async function signUpPage() { const { SignUpPage } = await import('../components/auth/AuthPages'); render(<SignUpPage />); await flush(); }

describe('Sign in', () => {
  it('checks the fields before calling Supabase, with errors tied to each field', async () => {
    await signInPage();
    expect(screen.getByRole('heading', { name: 'Sign in to Caravan' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' })); await flush();
    const email = screen.getByLabelText('Email');
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(email.getAttribute('aria-describedby')!)!.textContent).toBe('Enter your email.');
    expect(document.activeElement).toBe(email);
    expect(calls.some(c => c.url.includes('/auth/'))).toBe(false);
  });

  it('signs in with the same Supabase password grant and lands on Welcome Back, whatever ?next says', async () => {
    route = url => url.includes('grant_type=password') ? TOKEN : url.includes('/rest/v1/profiles') ? [{ first_name: 'Ana' }] : {};
    await signInPage();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@school.edu' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' })); await flush();
    expect(calls.find(c => c.url.includes('grant_type=password'))!.body).toEqual({ email: 'ana@school.edu', password: 'pw' });
    expect(replaced).toEqual(['/']);   // Welcome Back (/), not the ?next=/events/ page
  });

  it('shows the wrong-password message and never leaves the page', async () => {
    route = url => url.includes('grant_type=password') ? new Response(JSON.stringify({ error_code: 'invalid_credentials' }), { status: 400 }) : {};
    await signInPage();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@school.edu' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' })); await flush();
    expect(screen.getByRole('alert').textContent).toContain('don’t match a Caravan account');
    expect(replaced.length).toBe(0);
  });

  it('shows and hides the password, and sends a reset link that opens the main app', async () => {
    route = () => ({});
    await signInPage();
    const pw = screen.getByLabelText('Password') as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(pw.type).toBe('text');
    expect(screen.getByRole('button', { name: 'Hide password' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@school.edu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' })); await flush();
    expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeTruthy();
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('ana@school.edu');   // the email carries over
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' })); await flush();
    const rec = calls.find(c => c.url.includes('/auth/v1/recover'))!;
    expect(rec.url).toContain(encodeURIComponent('https://caravan.rajsureka03.workers.dev/'));
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeTruthy();
  });

  it('finishes a confirmation-email or Facebook return from the address, then cleans the tokens away', async () => {
    window.history.replaceState(null, '', '/signin/?next=%2Ffeed%2F#access_token=at&refresh_token=rt&expires_in=3600&type=signup');
    route = url => url.endsWith('/auth/v1/user') ? TOKEN.user : url.includes('/rest/v1/profiles') ? [{ first_name: 'Ana' }] : {};
    await signInPage();
    expect(location.hash).toBe('');
    expect(replaced).toContain('/');   // Welcome Back, not ?next=/feed/
    expect(replaced).not.toContain('/feed/');
    expect(JSON.parse(localStorage.getItem('caravan-next.session')!).user.id).toBe('u1');
  });

  it('only returns to paths inside the app', async () => {
    window.history.replaceState(null, '', '/signin/?next=%2F%2Fevil.example');
    route = url => url.includes('grant_type=password') ? TOKEN : [];
    await signInPage();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@school.edu' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' })); await flush();
    expect(replaced).toEqual(['/']); // never the other site: Community, Caravan's home page
  });
});

describe('Sign up', () => {
  const fill = async () => {
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Ana' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@school.edu' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Caravan#2026x' } });
    fireEvent.change(screen.getByLabelText('School or alma mater'), { target: { value: 'georgia tech' } });
    await act(async () => { await new Promise(r => setTimeout(r, 260)); }); await flush();
    fireEvent.mouseDown(screen.getByRole('option', { name: /Georgia Institute of Technology/ })); await flush();
    fireEvent.change(screen.getByLabelText('Home country'), { target: { value: 'India' } });
  };
  const SCHOOLS = [{ unitid: 139755, name: 'Georgia Institute of Technology-Main Campus', city: 'Atlanta', state: 'GA' }];

  it('lists every missing field and the password rules before sending anything', async () => {
    await signUpPage();
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' })); await flush();
    expect(document.activeElement).toBe(screen.getByLabelText('First name'));
    for (const t of ['Enter your first name.', 'Enter your email.', 'Pick your school from the list.', 'Choose your home country.']) expect(screen.getByText(t)).toBeTruthy();
    expect(screen.getByText(/Add 10\+ characters, a capital, a number, a symbol\./)).toBeTruthy();
    expect(calls.some(c => c.url.includes('/auth/v1/signup'))).toBe(false);
  });

  it('sends the same sign-up details as the main app, fills the city from the school, and shows Check your email', async () => {
    route = url => url.includes('/rest/v1/schools') ? SCHOOLS : url.includes('/auth/v1/signup') ? { id: 'u1', identities: [{ id: 'x' }] } : {};
    await signUpPage();
    await fill();
    expect((screen.getByLabelText('US city, now or soon') as HTMLInputElement).value).toBe('Atlanta, GA');
    fireEvent.click(screen.getByRole('button', { name: 'Create account' })); await flush();
    const su = calls.find(c => c.url.includes('/auth/v1/signup'))!;
    expect(su.body).toMatchObject({ email: 'ana@school.edu', password: 'Caravan#2026x',
      data: { first_name: 'Ana', full_name: 'Ana', country: 'India', school: SCHOOLS[0]!.name, school_unitid: '139755', current_city: 'Atlanta, GA', caravan_new: true } });
    expect(decodeURIComponent(su.url)).toContain('/signin/?next=%2Fevents%2F');   // the confirmation link comes back here
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeTruthy();
  });

  it('says when the email already has an account', async () => {
    route = url => url.includes('/rest/v1/schools') ? SCHOOLS : url.includes('/auth/v1/signup') ? { id: 'u1', identities: [] } : {};
    await signUpPage();
    await fill();
    fireEvent.click(screen.getByRole('button', { name: 'Create account' })); await flush();
    expect(screen.getByRole('alert').textContent).toContain('already a Caravan account');
  });

  it('keeps the email when switching to Sign in, and the way back', async () => {
    await signUpPage();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'kept@school.edu' } });
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/signin/?next=%2Fevents%2F');
    cleanup();
    const { SignInPage } = await import('../components/auth/AuthPages'); render(<SignInPage />); await flush();
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('kept@school.edu');
  });
});
