// @vitest-environment jsdom
// Caravan Search Agent UI (Dec 18, 2026): search shows cards but never acts; Tsenta only on a click (with an optional review);
// gated events open the confirmation dialog and nothing is registered until Confirm; free Caravan events RSVP on the tap;
// flags off = nothing new renders; Activity shows receipts with their undo.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace() {}, push() {} }), usePathname: () => '/chat/' }));

const JOB = { company: 'Acme', title: 'Data Analyst Intern', cat: 'Data', type: 'Internship', loc: 'Atlanta, GA', workplace: '', filings: 12, ef: 3, wage: null,
  apply_url: 'https://boards.greenhouse.io/acme/jobs/1', states: ['GA'], ev: 'says', quote: '', f1: true, source: 'greenhouse', posted: null,
  id: 'j1', visas: ['OPT', 'H-1B'], workMode: 'hybrid', fit: { score: 4, by: 'career-ops', profile: 'x', highlights: ['SQL', 'Python'] } };
const ev = (o: Record<string, unknown>) => ({ id: 'e', title: 'Event', start: '2026-12-20T23:00:00Z', end: '2026-12-21T01:00:00Z', venue: 'Student Center', cost: 'Free',
  online: '', host: 'Caravan', school: null, city: 'Atlanta', url: null, summary: null, tags: ['social'], sources: [{ name: 'Caravan', url: null }],
  checkedAt: '2026-12-18', cancelled: false, ...o });
const FREE = ev({ id: 'free1', title: 'Board game night' });
const PAID = ev({ id: 'paid1', title: 'Gala dinner', cost: '$25', host: 'ISA', sources: [{ name: 'Eventbrite', url: 'https://eventbrite.com/e/1' }], url: 'https://eventbrite.com/e/1' });

let events = [FREE, PAID];
vi.mock('@/lib/jobs', async orig => ({ ...(await orig<typeof import('@/lib/jobs')>()), loadJobs: async () => ({ updated: null, rule: null, jobs: [JOB] }) }));
vi.mock('@/lib/search', async orig => ({ ...(await orig<typeof import('@/lib/search')>()), listEvents: async () => ({ exact: events, total: events.length, checkedAt: '', filters: [] }) }));

const open = vi.fn();
beforeEach(() => {
  events = [FREE, PAID];
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  open.mockReset(); vi.stubGlobal('open', open);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(async () => {}) } });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });
vi.setConfig({ testTimeout: 30000 });

const flush = async (ms = 400) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const flags = (f: Record<string, boolean>) => window.localStorage.setItem('caravan-next.flags', JSON.stringify(f));
async function cards(query: string) {
  const { ToastProvider } = await import('../components/shell/Toast');
  const { AgentCards } = await import('../components/search/AgentCards');
  render(<ToastProvider><AgentCards query={query} /></ToastProvider>);
  await flush();
}

describe('search-to-agent cards', () => {
  it('search without Tsenta: a job query shows the role and opens nothing', async () => {
    flags({ actionCards: true, tsentaHandoff: true });
    await cards('data analyst internship');
    expect(screen.getByText('Data Analyst Intern')).toBeTruthy();
    expect(screen.getByText('OPT')).toBeTruthy();
    expect(screen.getByText('Atlanta, GA')).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('caravan-next.receipts.anon')).toBeNull();
  });

  it('click to Tsenta: opens Tsenta, copies the link, and writes a receipt', async () => {
    flags({ actionCards: true, tsentaHandoff: true });
    await cards('data analyst internship');
    fireEvent.click(screen.getByRole('button', { name: 'Send to Tsenta' }));
    await flush(50);
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0]![0]).toMatch(/tsenta/);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('https://boards.greenhouse.io/acme/jobs/1');
    const rec = JSON.parse(window.localStorage.getItem('caravan-next.receipts.anon')!);
    expect(rec[0]).toMatchObject({ kind: 'tsenta_handoff', ref: 'j1', status: 'sent' });
  });

  it('Review first shows the check and sends only from its own button', async () => {
    flags({ actionCards: true, tsentaHandoff: true });
    await cards('data analyst internship');
    fireEvent.click(screen.getByRole('button', { name: 'Review first' }));
    await flush(50);
    const dlg = screen.getByRole('dialog');
    expect(within(dlg).getByText('SQL')).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
    fireEvent.click(within(dlg).getByRole('button', { name: 'Send to Tsenta' }));
    await flush(50);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('with the Tsenta flag off there is no Send to Tsenta, only the posting', async () => {
    flags({ actionCards: true });
    await cards('data analyst internship');
    expect(screen.queryByRole('button', { name: 'Send to Tsenta' })).toBeNull();
    expect(screen.getByRole('link', { name: /Open posting/ })).toBeTruthy();
  });

  it('a free Caravan event RSVPs on the tap, with no dialog', async () => {
    flags({ actionCards: true });
    await cards('events this weekend');
    const row = screen.getByText('Board game night').closest('li')!;
    fireEvent.click(within(row).getByRole('button', { name: 'RSVP' }));
    await flush(50);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(row).getByRole('button', { name: 'Going ✓' })).toBeTruthy();
  });

  it('a paid, outside-sign-up event opens the confirmation and registers nothing until Confirm', async () => {
    flags({ actionCards: true });
    await cards('events this weekend');
    const row = screen.getByText('Gala dinner').closest('li')!;
    expect(within(row).getByText('Paid')).toBeTruthy();
    expect(within(row).getByText('Outside sign-up')).toBeTruthy();
    fireEvent.click(within(row).getByRole('button', { name: 'RSVP' }));
    await flush(50);
    const dlg = screen.getByRole('dialog');
    expect(within(dlg).getByText(/It costs \$25/)).toBeTruthy();
    expect(within(dlg).getByRole('link', { name: /Open sign-up page/ })).toBeTruthy();
    expect(within(row).getByRole('button', { name: 'RSVP' })).toBeTruthy();       // still not going
    fireEvent.click(within(dlg).getByRole('button', { name: 'Cancel' }));
    await flush(50);
    expect(within(row).getByRole('button', { name: 'RSVP' })).toBeTruthy();
    fireEvent.click(within(row).getByRole('button', { name: 'RSVP' }));
    await flush(50);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirm RSVP' }));
    await flush(50);
    expect(within(row).getByRole('button', { name: 'Going ✓' })).toBeTruthy();
    const rec = JSON.parse(window.localStorage.getItem('caravan-next.receipts.anon')!);
    expect(rec[0]).toMatchObject({ kind: 'rsvp_confirmed', ref: 'paid1', status: 'done' });
    expect(rec[0].meta.gates).toEqual(['paid', 'external']);
  });

  it('a waitlist event is gated too', async () => {
    events = [ev({ id: 'w1', title: 'Startup panel', summary: 'Join the waitlist' })];
    flags({ actionCards: true });
    await cards('events this weekend');
    expect(screen.getByText('Waitlist')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'RSVP' }));
    await flush(50);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('Not a match hides the item', async () => {
    flags({ actionCards: true });
    await cards('events this weekend');
    fireEvent.click(screen.getByRole('button', { name: 'Not a match: Board game night' }));
    await flush(50);
    expect(screen.queryByText('Board game night')).toBeNull();
  });

  it('questions get no cards', async () => {
    flags({ actionCards: true, tsentaHandoff: true });
    await cards('how do I renew my passport');
    expect(screen.queryByRole('complementary')).toBeNull();
  });
});

describe('flags off: nothing new renders', () => {
  it('Activity and the settings stay hidden', async () => {
    const { ToastProvider } = await import('../components/shell/Toast');
    const { ActionReceipts } = await import('../components/profile/ActionReceipts');
    const { AgentSettings } = await import('../components/settings/AgentSettings');
    const { container } = render(<ToastProvider><ActionReceipts /><AgentSettings /></ToastProvider>);
    await flush(50);
    expect(container.textContent).toBe('');
  });
});

describe('Activity: receipts with undo', () => {
  it('lists a Tsenta handoff with its details and lets the member mark it applied', async () => {
    flags({ actionReceipts: true });
    const { logReceipt } = await import('../lib/agentApi');
    await logReceipt('tsenta_handoff', 'j1', { title: 'Data Analyst Intern', company: 'Acme', url: 'https://boards.greenhouse.io/acme/jobs/1', visas: ['OPT'] }, 'sent');
    await logReceipt('rsvp_confirmed', 'paid1', { title: 'Gala dinner', gates: ['paid'] }, 'done');
    const { ToastProvider } = await import('../components/shell/Toast');
    const { ActionReceipts } = await import('../components/profile/ActionReceipts');
    render(<ToastProvider><ActionReceipts /></ToastProvider>);
    await flush(50);
    expect(screen.getByText(/Sent to Tsenta/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel RSVP' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(screen.getByText('Acme', { selector: 'dd' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'I applied' }));
    await flush(50);
    expect(screen.getByText(/You applied/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel RSVP' }));
    await flush(50);
    expect(screen.getByText(/Cancelled/)).toBeTruthy();
  });
});
