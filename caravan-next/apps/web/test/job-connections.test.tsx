// @vitest-environment jsdom
// Dec 17, 2026 (Raj): connections who applied, on the Jobs board. Signed-in only; only connections who share their job
// activity (the database decides); nothing shown for zero; "+N other connections" for many; quiet when the function is
// missing or fails; signed-in stage changes go to the account (job_track_stage) with the main app's job key.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace() {}, push() {} }), usePathname: () => '/jobs/' }));

type Any = Record<string, any>;
let route: (url: string, body: Any | null) => unknown = () => [];
const calls: { url: string; body: Any | null }[] = [];
const sj = (o: Any) => ({ canonicalUrl: o.applyUrl, sources: ['career-ops'], salary: null, checkedAt: '2026-12-17T00:00:00Z', fit: null, dol: null, ats: 'greenhouse',
  category: 'Software engineering', type: 'Internship', workMode: 'hybrid', postedAt: '2026-11-20', visas: ['OPT'],
  evidence: [{ kind: 'jd-phrase', visas: ['OPT'], snippet: 'F-1 students on OPT are welcome.', matched: 'OPT' }], ...o });
const JOBS = { updated: '2026-12-17', rule: 'Sponsored only', fitProfile: 'x', jobs: [
  sj({ id: 'a1', applyUrl: 'https://a.example/1', company: 'Datadog', title: 'Software Engineer Intern', location: 'Boston, MA' }),
  sj({ id: 'a2', applyUrl: 'https://a.example/2', company: 'Stripe', title: 'Data Intern', location: 'Seattle, WA' }),
  sj({ id: 'a3', applyUrl: 'https://a.example/3', company: 'Figma', title: 'Design Intern', location: 'New York, NY' }),
] };
const P = (first_name: string, id: string) => ({ id, first_name, last_initial: 'K', avatar_url: null });
const missing = () => new Response(JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }), { status: 404 });
const SESSION = { access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'me' }, profile: { first_name: 'Ana' } };

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON', 'anon');
  calls.length = 0; route = () => [];
  window.history.replaceState(null, '', '/jobs/');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), body });
    const r = route(String(url), body);
    return r instanceof Response ? r : Response.json(r);
  }));
  // Phone width: the job opens in a sheet.
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
vi.setConfig({ testTimeout: 30000 });

const flush = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
async function mount() {
  const { ToastProvider } = await import('../components/shell/Toast');
  const { ShellProvider } = await import('../components/shell/Shell');
  const { JobsBoard } = await import('../components/social/jobs/JobsBoard');
  const { PlanSharePrompt } = await import('../components/social/ActivityPrivacy');
  render(<ToastProvider><ShellProvider><JobsBoard /><PlanSharePrompt /></ShellProvider></ToastProvider>);
  await flush();
}
const signIn = () => window.localStorage.setItem('caravan-next.session', JSON.stringify(SESSION));
const rpcCalls = (fn: string) => calls.filter(c => c.url.endsWith('/rpc/' + fn));

describe('job keys and wording', () => {
  it('matches the main app’s jobKey (hashN of company|title|loc, base 36)', async () => {
    const { jobKey } = await import('../lib/jobNetwork');
    let h = 7; for (const ch of 'Datadog|Software Engineer Intern|Boston, MA') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    expect(jobKey({ company: 'Datadog', title: 'Software Engineer Intern', loc: 'Boston, MA' })).toBe((h >>> 0).toString(36));
  });
  it('one, two, three, and many connections', async () => {
    const { appliedLine } = await import('../lib/jobNetwork');
    expect(appliedLine([P('Priya', '1')])).toBe('Priya applied');
    expect(appliedLine([P('Priya', '1'), P('Sam', '2')])).toBe('Priya and Sam applied');
    expect(appliedLine([P('A', '1'), P('B', '2'), P('C', '3')])).toBe('A, B and C applied');
    expect(appliedLine([P('A', '1'), P('B', '2'), P('C', '3'), P('D', '4'), P('E', '5')])).toBe('A, B and 3 other connections applied');
  });
});

describe('Jobs board: connections who applied', () => {
  it('signed out: never asks, shows nothing', async () => {
    route = url => url.includes('jobs-sponsored.json') ? JOBS : [];
    await mount();
    expect(screen.getByText('Software Engineer Intern')).toBeTruthy();
    expect(rpcCalls('jobs_connections_applied')).toHaveLength(0);
    expect(screen.queryByText(/applied$/)).toBeNull();
  });

  it('signed in: one connection on one job, many on another, nothing on the rest', async () => {
    signIn();
    const { jobKey } = await import('../lib/jobNetwork');
    const k1 = jobKey({ company: 'Datadog', title: 'Software Engineer Intern', loc: 'Boston, MA' });
    const k2 = jobKey({ company: 'Stripe', title: 'Data Intern', loc: 'Seattle, WA' });
    route = url => url.includes('jobs-sponsored.json') ? JOBS : url.endsWith('/rpc/jobs_connections_applied')
      ? [{ job_key: k1, friends: [P('Priya', 'f1')] }, { job_key: k2, friends: ['Ana', 'Ben', 'Cy', 'Dev', 'Eli'].map((n, i) => P(n, 'g' + i)) }] : [];
    await mount();
    const sent = rpcCalls('jobs_connections_applied')[0]!.body!.p_keys as string[];
    expect(sent).toHaveLength(3); expect(sent).toContain(k1);
    const rows = within(screen.getByRole('list', { name: 'Jobs' })).getAllByRole('listitem');
    expect(within(rows[0]!).getByText('Priya applied')).toBeTruthy();
    expect(within(rows[1]!).getByText('Ana, Ben and 3 other connections applied')).toBeTruthy();
    expect(rows[2]!.textContent).not.toMatch(/applied/); // zero: no empty badge
    // The detail lists everyone, by first name and last initial.
    fireEvent.click(within(rows[1]!).getByRole('button')); await flush();
    const who = screen.getByRole('list', { name: 'Your connections' });
    expect(within(who).getAllByRole('listitem')).toHaveLength(5);
    expect(within(who).getByText('Eli K.')).toBeTruthy();
  });

  it('before the database function exists, or when it fails: the board works and shows nothing extra', async () => {
    signIn();
    route = url => url.includes('jobs-sponsored.json') ? JOBS : url.endsWith('/rpc/jobs_connections_applied') ? missing() : [];
    await mount();
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(screen.queryByText(/applied$/)).toBeNull();
    cleanup(); vi.resetModules(); calls.length = 0;
    route = url => url.includes('jobs-sponsored.json') ? JOBS : url.endsWith('/rpc/jobs_connections_applied') ? new Response('{"message":"boom"}', { status: 500 }) : [];
    await mount();
    expect(screen.getByText('Data Intern')).toBeTruthy();
    expect(screen.queryByText(/applied$/)).toBeNull();
  });

  it('signed in: marking Applied saves it to the account with the shared job key', async () => {
    signIn();
    route = url => url.includes('jobs-sponsored.json') ? JOBS : url.endsWith('/rpc/job_track_stage') ? { ok: true } : [];
    await mount();
    fireEvent.click(within(screen.getAllByRole('listitem')[0]!).getByRole('button')); await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Applied' })); await flush();
    const { jobKey } = await import('../lib/jobNetwork');
    const sent = rpcCalls('job_track_stage')[0]!.body!;
    expect(sent).toMatchObject({ p_key: jobKey({ company: 'Datadog', title: 'Software Engineer Intern', loc: 'Boston, MA' }), p_status: 'applied', p_company: 'Datadog' });
    expect(screen.getByText('Marked applied in your account.')).toBeTruthy();
  });

  it('signed out: marking Applied stays on this device and calls nothing', async () => {
    route = url => url.includes('jobs-sponsored.json') ? JOBS : [];
    await mount();
    fireEvent.click(within(screen.getAllByRole('listitem')[0]!).getByRole('button')); await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Applied' })); await flush();
    expect(rpcCalls('job_track_stage')).toHaveLength(0);
    expect(screen.getByText('Marked applied on this device.')).toBeTruthy();
  });
});

describe('one-time sharing pop-up and wider network', () => {
  const prefsUrl = (u: string) => u.includes('/rest/v1/user_prefs?user_id=eq.me');
  const withPrefs = (row: Any | null, extra: (u: string) => unknown = () => []) => (url: string) => url.includes('jobs-sponsored.json') ? JOBS
    : prefsUrl(url) ? (row ? [row] : []) : url.endsWith('/rpc/job_track_stage') ? { ok: true } : extra(url);
  const upserts = () => calls.filter(c => c.url.includes('/rest/v1/user_prefs?on_conflict=user_id'));
  const markApplied = async () => {
    fireEvent.click(within(screen.getByRole('list', { name: 'Jobs' })).getAllByRole('button')[0]!); await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Applied' })); await flush();
    // On phones the job is a sheet; the pop-up waits until it's closed so two dialogs never compete.
    expect(screen.queryByRole('dialog', { name: 'Share your plans?' })).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' }); await flush();
    await act(async () => { await new Promise(r => setTimeout(r, 1500)); }); await flush();
  };
  const reset = async () => { const m = await import('../lib/activityPrivacy'); m._resetPlanShare(); };

  it('no sharing card or banner on the Jobs screen, even before choosing', async () => {
    signIn(); route = withPrefs(null);
    await mount();
    expect(screen.queryByText(/Share your plans/)).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('first application, not seen yet: the pop-up opens with Friends only selected; Broader saves and marks seen', async () => {
    signIn(); route = withPrefs(null); await reset();
    await mount();
    await markApplied();
    const dlg = screen.getByRole('dialog', { name: 'Share your plans?' });
    const radios = within(dlg).getAllByRole('radio') as HTMLInputElement[];
    expect(radios.map(r => r.checked)).toEqual([true, false]);
    fireEvent.click(within(dlg).getByRole('radio', { name: /Broader connections/ }));
    fireEvent.click(within(dlg).getByRole('button', { name: 'Save' })); await flush();
    expect(upserts()[0]!.body).toMatchObject({ user_id: 'me', connection_plan_share_scope: 'broader_connections', has_seen_plan_share_prompt: true });
    expect(screen.getByText('Broader connections can see your plans. Change it any time in Settings.')).toBeTruthy();
    expect(document.documentElement.style.overflow).not.toBe('hidden'); // closed
  });

  it('closing the pop-up saves Friends only and marks it seen', async () => {
    signIn(); route = withPrefs(null); await reset();
    await mount();
    await markApplied();
    fireEvent.keyDown(document, { key: 'Escape' }); await flush();
    expect(upserts()[0]!.body).toMatchObject({ connection_plan_share_scope: 'friends_only', has_seen_plan_share_prompt: true });
  });

  it('already seen (e.g. after a refresh), or signed out: never opens', async () => {
    signIn(); route = withPrefs({ connection_plan_share_scope: 'friends_only', has_seen_plan_share_prompt: true }); await reset();
    await mount();
    await markApplied();
    expect(screen.queryByRole('dialog', { name: 'Share your plans?' })).toBeNull();
    cleanup(); vi.resetModules(); window.localStorage.removeItem('caravan-next.session'); calls.length = 0;
    route = withPrefs(null);
    await mount();
    await markApplied();
    expect(screen.queryByRole('dialog', { name: 'Share your plans?' })).toBeNull();
    expect(calls.some(c => c.url.includes('user_prefs'))).toBe(false);
  });

  it('setting not installed yet: never opens, the job is still saved', async () => {
    signIn(); await reset();
    route = url => url.includes('jobs-sponsored.json') ? JOBS : url.includes('user_prefs') ? new Response('{"message":"column does not exist"}', { status: 400 })
      : url.endsWith('/rpc/job_track_stage') ? { ok: true } : [];
    await mount();
    await markApplied();
    expect(screen.queryByRole('dialog', { name: 'Share your plans?' })).toBeNull();
    expect(screen.getByText('Marked applied in your account.')).toBeTruthy();
  });

  it('wider network only: "2 people in your network applied", listed under In your wider network', async () => {
    signIn();
    const { jobKey } = await import('../lib/jobNetwork');
    const k1 = jobKey({ company: 'Datadog', title: 'Software Engineer Intern', loc: 'Boston, MA' });
    route = withPrefs({ connection_plan_share_scope: 'friends_only', has_seen_plan_share_prompt: true },
      url => url.endsWith('/rpc/jobs_connections_applied') ? [{ job_key: k1, friends: [], others: [P('Lin', ''), P('Mo', '')].map(({ id, ...o }) => o) }] : []);
    await mount();
    const rows = within(screen.getByRole('list', { name: 'Jobs' })).getAllByRole('listitem');
    expect(within(rows[0]!).getByText('2 people in your network applied')).toBeTruthy();
    fireEvent.click(within(rows[0]!).getByRole('button')); await flush();
    expect(within(screen.getByRole('list', { name: 'In your wider network' })).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByRole('list', { name: 'Your connections' })).toBeNull();
  });

  it('shows up to three faces, then +N', async () => {
    const { Faces } = await import('../components/social/events/Attendance');
    render(<Faces list={['Ana', 'Ben', 'Cy', 'Dev', 'Eli'].map((n, i) => P(n, 'x' + i))} />);
    expect(screen.getByText('+2')).toBeTruthy();
    expect(screen.getAllByText(/^[ABC]$/)).toHaveLength(3);
  });

  it('Settings › Privacy: shows the current scope and saves a change', async () => {
    signIn(); route = withPrefs({ connection_plan_share_scope: 'friends_only', has_seen_plan_share_prompt: true }); await reset();
    const { ToastProvider } = await import('../components/shell/Toast');
    const { ShellProvider } = await import('../components/shell/Shell');
    const { PrivacySettings } = await import('../components/settings/PrivacySettings');
    render(<ToastProvider><ShellProvider><PrivacySettings /></ShellProvider></ToastProvider>); await flush();
    const sec = screen.getByRole('region', { name: 'Who sees your plans' });
    expect(sec.textContent).toContain('are shown to: Friends only.');
    expect((within(sec).getByRole('radio', { name: /Friends only/ }) as HTMLInputElement).checked).toBe(true);
    const save = within(sec).getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.click(within(sec).getByRole('radio', { name: /Broader connections/ }));
    fireEvent.click(save); await flush();
    expect(upserts()[0]!.body).toMatchObject({ connection_plan_share_scope: 'broader_connections', has_seen_plan_share_prompt: true });
  });

  it('Settings before the pop-up: says nothing is shared yet', async () => {
    signIn(); route = withPrefs(null); await reset();
    const { ToastProvider } = await import('../components/shell/Toast');
    const { ShellProvider } = await import('../components/shell/Shell');
    const { PrivacySettings } = await import('../components/settings/PrivacySettings');
    render(<ToastProvider><ShellProvider><PrivacySettings /></ShellProvider></ToastProvider>); await flush();
    expect(screen.getByText(/Nothing is shared yet/)).toBeTruthy();
  });
});
