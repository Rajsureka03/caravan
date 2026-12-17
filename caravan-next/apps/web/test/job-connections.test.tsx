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
  render(<ToastProvider><ShellProvider><JobsBoard /></ShellProvider></ToastProvider>);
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
    const who = screen.getByRole('list', { name: 'Connections who applied' });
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

describe('required sharing choice', () => {
  const privacy = (row: Any | null) => (url: string) => url.includes('jobs-sponsored.json') ? JOBS
    : url.includes('/rest/v1/profiles?') && url.includes('activity_privacy_set_at') ? (row ? [row] : []) : [];
  const patches = () => calls.filter(c => c.url.includes('/rest/v1/profiles?id=eq.me') && c.body && 'share_event_activity' in c.body);

  it('not chosen yet: Jobs asks once, both start off, "Keep both private" records the choice', async () => {
    signIn();
    route = privacy({ share_event_activity: false, share_job_activity: false, activity_privacy_set_at: null });
    await mount();
    const card = screen.getByRole('region', { name: 'Share your plans with your connections?' });
    const boxes = within(card).getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes.map(b => b.checked)).toEqual([false, false]);
    fireEvent.click(within(card).getByRole('button', { name: 'Keep both private' })); await flush();
    expect(patches()[0]!.body).toMatchObject({ share_event_activity: false, share_job_activity: false });
    expect(typeof patches()[0]!.body!.activity_privacy_set_at).toBe('string');
    expect(screen.queryByRole('region', { name: 'Share your plans with your connections?' })).toBeNull();
  });

  it('opting in to jobs only saves exactly that', async () => {
    signIn();
    route = privacy({ share_event_activity: false, share_job_activity: false, activity_privacy_set_at: null });
    await mount();
    const card = screen.getByRole('region', { name: 'Share your plans with your connections?' });
    fireEvent.click(within(card).getByRole('checkbox', { name: 'Jobs I’ve applied to' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Save my choice' })); await flush();
    expect(patches()[0]!.body).toMatchObject({ share_event_activity: false, share_job_activity: true });
  });

  it('already chosen, signed out, or setting not installed: no prompt', async () => {
    signIn();
    route = privacy({ share_event_activity: true, share_job_activity: false, activity_privacy_set_at: '2026-12-17T00:00:00Z' });
    await mount();
    expect(screen.queryByRole('region', { name: 'Share your plans with your connections?' })).toBeNull();
    cleanup(); vi.resetModules(); window.localStorage.removeItem('caravan-next.session'); calls.length = 0;
    route = privacy({ share_event_activity: false, share_job_activity: false, activity_privacy_set_at: null });
    await mount();
    expect(screen.queryByRole('region', { name: 'Share your plans with your connections?' })).toBeNull();
    expect(calls.some(c => c.url.includes('activity_privacy_set_at'))).toBe(false);
    cleanup(); vi.resetModules(); signIn();
    route = url => url.includes('jobs-sponsored.json') ? JOBS : url.includes('activity_privacy_set_at') ? new Response('{"message":"column does not exist"}', { status: 400 }) : [];
    await mount();
    expect(screen.queryByRole('region', { name: 'Share your plans with your connections?' })).toBeNull();
  });

  it('marking Applied before choosing: the toast says it is private and offers the choice', async () => {
    signIn();
    const base = privacy({ share_event_activity: false, share_job_activity: false, activity_privacy_set_at: null });
    route = (url, body) => url.endsWith('/rpc/job_track_stage') ? { ok: true } : base(url);
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' })); await flush();
    fireEvent.click(within(screen.getByRole('list', { name: 'Jobs' })).getAllByRole('button')[0]!); await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Applied' })); await flush();
    expect(screen.getByText('Saved. Only you can see this job until you choose who sees your plans.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Choose' })); await flush();
    expect(screen.getByRole('dialog', { name: 'Share your plans?' })).toBeTruthy();
  });

  it('shows up to three faces, then +N', async () => {
    const { Faces } = await import('../components/social/events/Attendance');
    render(<Faces list={['Ana', 'Ben', 'Cy', 'Dev', 'Eli'].map((n, i) => P(n, 'x' + i))} />);
    expect(screen.getByText('+2')).toBeTruthy();
    expect(screen.getAllByText(/^[ABC]$/)).toHaveLength(3);
  });

  it('Settings › Privacy: both switches, off until chosen; changing one records the choice', async () => {
    signIn();
    route = privacy({ share_event_activity: false, share_job_activity: false, activity_privacy_set_at: null });
    const { ToastProvider } = await import('../components/shell/Toast');
    const { ShellProvider } = await import('../components/shell/Shell');
    const { PrivacySettings } = await import('../components/settings/PrivacySettings');
    render(<ToastProvider><ShellProvider><PrivacySettings /></ShellProvider></ToastProvider>); await flush();
    expect(screen.getByText('You haven’t chosen yet, so nothing is shared. Pick what your connections can see.')).toBeTruthy();
    const ev = screen.getByRole('checkbox', { name: 'Let my connections see events I’ve registered for' }) as HTMLInputElement;
    expect(ev.checked).toBe(false);
    fireEvent.click(ev); await flush();
    expect(patches()[0]!.body).toMatchObject({ share_event_activity: true, share_job_activity: false });
    expect(screen.queryByText(/You haven’t chosen yet/)).toBeNull();
  });
});
