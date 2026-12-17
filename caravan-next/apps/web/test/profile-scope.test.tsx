// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let path = '/events/';
vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace: (u: string) => void replaced.push(u), push: (u: string) => void pushed.push(u) }), usePathname: () => path }));
const pushed: string[] = [], replaced: string[] = [];

type Any = Record<string, any>;
const calls: { url: string; method: string; body: Any | null; auth: string | null }[] = [];
let route: (url: string, body: Any | null) => unknown = () => [];

const SESSION = { access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'me-1', email: 'x@example.edu' },
  profile: { first_name: 'Ana', school: 'Georgia Institute of Technology', school_unitid: 139755, show_in_community: true, country: 'India', languages: [], major: 'Computer Science', current_city: 'Atlanta' } };

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON', 'anon');
  calls.length = 0; route = () => [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : null;
    const h = new Headers(init?.headers);
    calls.push({ url: String(url), method: init?.method ?? 'GET', body, auth: h.get('authorization') });
    const r = route(String(url), body);
    return r instanceof Response ? r : Response.json(r);
  }));
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const signIn = () => window.localStorage.setItem('caravan-next.session', JSON.stringify(SESSION));
const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
async function mount(ui: () => Promise<React.ReactElement>) {
  const { ToastProvider } = await import('../components/shell/Toast');
  const { ShellProvider } = await import('../components/shell/Shell');
  const el = await ui();
  render(<ToastProvider><ShellProvider>{el}</ShellProvider></ToastProvider>);
  await flush();
}


describe('campus lookup', () => {
  it('resolves names, slugs and aliases, and finds the nearest campus by distance', async () => {
    const { resolveCampusByName, findNearestCampus, CAMPUSES } = await import('../lib/campuses');
    expect(resolveCampusByName('Georgia Institute of Technology')?.id).toBe('gatech');
    expect(resolveCampusByName('georgia tech')?.id).toBe('gatech');
    expect(resolveCampusByName('GT')?.id).toBe('gatech');
    expect(resolveCampusByName('uga')?.id).toBe('uga');
    expect(resolveCampusByName('University of Texas at Austin')?.id).toBe('utaustin');
    expect(resolveCampusByName('Georgia Institute of Technology-Main Campus')?.id).toBe('gatech');
    expect(resolveCampusByName('Some Community College')).toBeNull();
    const near = findNearestCampus(33.7765, -84.3980);   // Tech Square
    expect(near?.campus.id).toBe('gatech'); expect(near!.distanceKm).toBeLessThan(1);
    expect(findNearestCampus(33.9, -84.7, 25)?.campus.id).toBe('kennesaw');
    expect(findNearestCampus(47.6, -100.4)).toBeNull();   // North Dakota: nothing listed within 25 km
    expect(CAMPUSES.stanford!.state).toBe('CA');
  });
});

const POSTS = [
  { id: 'a', school: 'Georgia Institute of Technology', body: 'Tech Square study spot' },
  { id: 'b', school: 'Emory University', body: 'Emory library tip' },
  { id: 'c', school: null, body: 'Near Emory by position', lat_r: 33.79, lng_r: -84.324 },
].map(p => ({ user_id: 'u', author: 'M', avatar_url: null, kind: 'tip', media: [], created_at: new Date().toISOString(), likes: 0, liked: false, comments: 0, mine: false,
  place_name: null, neighborhood: null, city: null, tags: [], event_title: null, activity: null, lat_r: null, lng_r: null, ...p }));

describe('campus scope on the Feed', () => {
  let geo: { getCurrentPosition: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    const mem = new Map<string, string>();
    Object.defineProperty(window, 'sessionStorage', { configurable: true, value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } });
    geo = { getCurrentPosition: vi.fn() };
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: geo });
  });
  const feed = async () => mount(async () => { const { FeedPage } = await import('../components/features/FeedPage'); return <FeedPage />; });

  it('starts on the profile university, never asks for location on load, and switches campus only after the tap', async () => {
    signIn();
    route = url => url.endsWith('rpc/feed_checkins') ? POSTS : url.endsWith('/auth/v1/user') ? { user_metadata: { university: 'Georgia Tech' } } : [];
    await feed();
    expect(geo.getCurrentPosition).not.toHaveBeenCalled();
    expect(screen.getByText('Tech Square study spot')).toBeTruthy();
    expect(screen.queryByText('Emory library tip')).toBeNull();
    expect(screen.getByText('· Profile')).toBeTruthy();
    geo.getCurrentPosition.mockImplementation((ok: PositionCallback, _e: unknown, opts: PositionOptions) => {
      expect(opts).toEqual({ enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
      ok({ coords: { latitude: 33.7925, longitude: -84.324 } } as GeolocationPosition);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Use my location' })); await flush();
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(screen.getByText('· Location')).toBeTruthy();
    expect(screen.getByText('Emory library tip')).toBeTruthy();
    expect(screen.getByText('Near Emory by position')).toBeTruthy();
    expect(screen.queryByText('Tech Square study spot')).toBeNull();
    expect(JSON.parse(window.sessionStorage.getItem('caravan-next.campus-scope')!).geoId).toBe('emory');   // kept for this visit (campus only, no coordinates)
    fireEvent.click(screen.getByRole('button', { name: 'Reset to Georgia Tech' })); await flush();
    expect(screen.getByText('Tech Square study spot')).toBeTruthy();
  });

  it('falls back to the profile campus with a notice when location is denied', async () => {
    signIn();
    route = url => url.endsWith('rpc/feed_checkins') ? POSTS : url.endsWith('/auth/v1/user') ? { user_metadata: { university: 'Georgia Institute of Technology' } } : [];
    await feed();
    geo.getCurrentPosition.mockImplementation((_ok: unknown, no: PositionErrorCallback) => no({ code: 1 } as GeolocationPositionError));
    fireEvent.click(screen.getByRole('button', { name: 'Use my location' })); await flush();
    expect(screen.getByText('Location unavailable — showing Georgia Tech.')).toBeTruthy();
    expect(screen.getByText('· Profile')).toBeTruthy();
    expect(screen.getByText('Tech Square study spot')).toBeTruthy();
  });
});

describe('Settings › Profile', () => {
  const settings = async (fixed?: 'privacy') => mount(async () => { const { SettingsView } = await import('../components/settings/SettingsView'); return <SettingsView fixed={fixed} />; });
  const META = { first_name: 'Ana', last_name: 'Rao', full_name: 'Ana Rao', school: 'Georgia Institute of Technology', country: 'India' };

  it('Edit my profile goes to /settings?tab=profile and does not sign out', async () => {
    signIn();
    const { SignInSheet } = await import('../components/shell/SignInSheet');
    await mount(async () => <SignInSheet open onClose={() => {}} />);
    const link = screen.getByRole('link', { name: 'Edit my profile' });
    expect(link.getAttribute('href')).toBe('/settings?tab=profile');
    expect(link.getAttribute('target')).toBeNull();
    fireEvent.click(link); await flush();
    expect(calls.some(c => c.url.includes('/auth/v1/logout'))).toBe(false);
    expect(window.localStorage.getItem('caravan-next.session')).not.toBeNull();
  });

  it('loads user_metadata, keeps Save disabled until something changes, validates, and saves with updateUser', async () => {
    signIn();
    window.history.replaceState(null, '', '/settings?tab=profile');
    let saved: Any | null = null;
    route = (url, body) => {
      if (url.endsWith('/auth/v1/user')) { if (body) { saved = body; return { user_metadata: { ...META, ...body.data } }; } return { user_metadata: META }; }
      return [];
    };
    await settings();
    expect(screen.getByRole('tab', { name: 'Profile' }).getAttribute('aria-selected')).toBe('true');
    const name = screen.getByLabelText('Full name') as HTMLInputElement, uni = screen.getByLabelText('School') as HTMLInputElement;
    expect(name.value).toBe('Ana Rao'); expect(uni.value).toBe('Georgia Institute of Technology');
    expect((screen.getByLabelText('Country of origin') as HTMLInputElement).value).toBe('India');
    const save = screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(name, { target: { value: '  ' } });
    expect(save.disabled).toBe(false);
    fireEvent.click(save); await flush();
    expect(screen.getByText('Add your name.')).toBeTruthy();
    expect(saved).toBeNull();
    fireEvent.change(name, { target: { value: 'Ana R. Rao' } });
    fireEvent.change(uni, { target: { value: 'emory' } });
    fireEvent.keyDown(uni, { key: 'Enter' });
    expect(uni.value).toBe('Emory University');
    fireEvent.change(screen.getByLabelText('Year in school'), { target: { value: 'Junior' } });
    fireEvent.change(screen.getByLabelText('Graduation year'), { target: { value: '2028' } });
    fireEvent.click(save); await flush();
    expect(saved).toEqual({ data: { full_name: 'Ana R. Rao', university: 'Emory University', academic_year: 'Junior', graduation_year: '2028', home_country: 'India' } });
    expect(calls.find(c => c.method === 'PUT')!.url).toBe('https://db.example/auth/v1/user');
    // Dec 17, 2026 (Raj): name, school and country of origin also go to the member's own profiles row (the real record);
    // the changed school clears the old school_unitid.
    const row = calls.find(c => c.method === 'PATCH' && c.url.includes('/rest/v1/profiles?id=eq.'))!;
    expect(row.body).toEqual({ first_name: 'Ana', last_name: 'R. Rao', school: 'Emory University', country: 'India', school_unitid: null });
    expect(screen.getAllByText('Profile updated').length).toBeGreaterThan(0);
    expect(save.disabled).toBe(true);
    const { getSession, firstName } = await import('../lib/auth');
    expect(getSession()!.meta!.university).toBe('Emory University');   // the scope and the header read this at once
    expect(firstName(getSession())).toBe('Ana');
  });

  it('keeps a school that is not listed, and shows an error when the save fails', async () => {
    signIn();
    route = (url, body) => url.endsWith('/auth/v1/user') ? (body ? new Response('{}', { status: 500 }) : { user_metadata: META }) : [];
    await settings();
    const uni = screen.getByLabelText('School') as HTMLInputElement;
    fireEvent.change(uni, { target: { value: 'Clayton State University' } }); await flush();
    expect(screen.getByRole('option', { name: 'Use “Clayton State University”' })).toBeTruthy();
    expect(screen.getByText('Not one of the listed campuses yet, so Feed and Marketplace show every campus.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' })); await flush();
    expect(screen.getByText('Couldn’t save your profile. Check your connection and try again.')).toBeTruthy();
  });

  it('switches tabs through the address', async () => {
    signIn();
    route = url => url.endsWith('/auth/v1/user') ? { user_metadata: META } : url.includes('profiles?id=eq.') ? [SESSION.profile] : [];
    await settings('privacy');
    expect(screen.getByRole('tab', { name: 'Privacy' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Profile' }));
    expect(replaced.at(-1)).toBe('/settings?tab=profile');
  });
});

describe('shared sign-in', () => {
  it('a refresh that loses the race with the main app adopts its tokens instead of signing out', async () => {
    window.localStorage.setItem('sb-javznbuiujiywzavssiw-auth-token', JSON.stringify({ access_token: 'a1', refresh_token: 'r1', expires_at: 1, user: { id: 'me-1' } }));
    route = url => {
      if (url.includes('grant_type=refresh_token')) {
        // the main app rotated r1 first and saved r2
        window.localStorage.setItem('sb-javznbuiujiywzavssiw-auth-token', JSON.stringify({ access_token: 'a2', refresh_token: 'r2', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'me-1' } }));
        return new Response(JSON.stringify({ error_code: 'refresh_token_already_used', msg: 'Invalid Refresh Token' }), { status: 400 });
      }
      return [];
    };
    const { accessToken, getSession } = await import('../lib/auth');
    expect(await accessToken()).toBe('a2');
    expect(getSession()?.user.id).toBe('me-1');
    expect(window.localStorage.getItem('sb-javznbuiujiywzavssiw-auth-token')).not.toBeNull();
  });
});

describe('Settings › where you live and LinkedIn', () => {
  it('accepts only the member’s own profile link and saves it with their city', async () => {
    const { normalizeLinkedIn } = await import('../lib/linkedin/link');
    expect(normalizeLinkedIn('linkedin.com/in/priya-rao')).toEqual({ ok: true, url: 'https://www.linkedin.com/in/priya-rao' });
    expect(normalizeLinkedIn('https://in.linkedin.com/in/priya-rao/?utm_source=x')).toEqual({ ok: true, url: 'https://www.linkedin.com/in/priya-rao' });
    expect(normalizeLinkedIn('')).toEqual({ ok: true, url: null });
    for (const bad of ['https://www.linkedin.com/company/acme', 'https://evil.com/in/priya', 'priya rao', 'javascript:alert(1)']) expect(normalizeLinkedIn(bad).ok, bad).toBe(false);

    signIn();
    route = url => url.includes('/profiles?id=eq.me-1&select=current_city,linkedin_url') ? [{ current_city: 'Atlanta', linkedin_url: null }] : [];
    await mount(async () => { const { WhereAndLinkedIn } = await import('../components/settings/WhereAndLinkedIn'); return <WhereAndLinkedIn />; });
    expect((screen.getByLabelText('City you live in') as HTMLInputElement).value).toBe('Atlanta');
    fireEvent.change(screen.getByLabelText('LinkedIn profile link (optional)'), { target: { value: 'linkedin.com/company/acme' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Where you live and LinkedIn' }));
    await flush();
    expect(screen.getByText(/Paste your profile link/)).toBeTruthy();
    expect(calls.some(c => c.method === 'PATCH')).toBe(false);
    fireEvent.change(screen.getByLabelText('LinkedIn profile link (optional)'), { target: { value: 'www.linkedin.com/in/ana-m/' } });
    fireEvent.change(screen.getByLabelText('City you live in'), { target: { value: ' Decatur ' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Where you live and LinkedIn' }));
    await flush();
    const p = calls.find(c => c.method === 'PATCH')!;
    expect(p.url).toBe('https://db.example/rest/v1/profiles?id=eq.me-1');
    expect(p.body).toEqual({ current_city: 'Decatur', linkedin_url: 'https://www.linkedin.com/in/ana-m' });
    expect(within(screen.getByRole('form', { name: 'Where you live and LinkedIn' })).getByRole('status').textContent).toMatch(/Saved/);
  });

  it('still saves the city before the LinkedIn column exists', async () => {
    signIn();
    route = url => url.includes('linkedin_url') ? new Response(JSON.stringify({ message: 'column profiles.linkedin_url does not exist' }), { status: 400 }) : url.includes('select=current_city') ? [{ current_city: null }] : [];
    await mount(async () => { const { WhereAndLinkedIn } = await import('../components/settings/WhereAndLinkedIn'); return <WhereAndLinkedIn />; });
    expect(screen.queryByLabelText('LinkedIn profile link (optional)')).toBeNull();
    fireEvent.change(screen.getByLabelText('City you live in'), { target: { value: 'Atlanta' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Where you live and LinkedIn' }));
    await flush();
    expect(calls.find(c => c.method === 'PATCH')!.body).toEqual({ current_city: 'Atlanta' });
  });
});
