// @vitest-environment jsdom
// Dec 17, 2026: "Friends going" + "Who else is attending" on events, and bubble bullets in answers.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Any = Record<string, any>;
let route: (fn: string, body: Any | null) => unknown = () => [];
const calls: { fn: string; body: Any | null }[] = [];
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON', 'anon');
  calls.length = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : null;
    const fn = String(url).split('/rpc/')[1] ?? String(url);
    calls.push({ fn, body });
    const r = route(fn, body);
    return r instanceof Response ? r : Response.json(r);
  }));
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
  window.localStorage.setItem('caravan-next.session', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'me' }, profile: { first_name: 'Ana' } }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const ev = (id: string, url: string, title = 'Language Exchange') => ({ id, url, title, start: '2026-12-19T19:00:00-05:00', end: '2026-12-19T21:00:00-05:00', venue: 'Somewhere', host: 'Host', cost: 'Free', online: 'In person', sources: [], summary: '', why: '' }) as never;
const missing = () => new Response(JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }), { status: 404 });
const P = (first_name: string, id?: string) => ({ id, first_name, last_initial: first_name.charAt(0), avatar_url: null });

describe('loadAttendance', () => {
  it('sends each event with its registration keys and maps friends, others and totals', async () => {
    route = fn => fn === 'event_attendance' ? [{ event_id: 'a', total: 5, friends: [P('Priya', 'f1')], others: [P('Sam')] }] : [];
    const { loadAttendance } = await import('../components/social/events/Attendance');
    const m = await loadAttendance([ev('a', 'https://www.meetup.com/x/events/317490705/'), ev('b', 'https://www.eventbrite.com/e/x-tickets-2005418506738')]);
    const sent = calls.find(c => c.fn === 'event_attendance')!.body!.p_events;
    expect(sent[0]).toEqual({ id: 'a', keys: ['mu:317490705', 't:language exchange|2026-12-20'] });
    expect(sent[1].keys[0]).toBe('eb:2005418506738');
    expect(m.get('a')).toEqual({ total: 5, friends: [P('Priya', 'f1')], others: [P('Sam')] });
    expect(m.has('b')).toBe(false);
  });

  it('before the new function is installed, falls back to friends_going (friends only, no totals, no repeats)', async () => {
    route = fn => fn === 'event_attendance' ? missing() : fn === 'friends_going'
      ? [{ event_key: 'mu:317490705', user_id: 'f1', first_name: 'Priya', last_initial: 'K' }, { event_key: 't:language exchange|2026-12-20', user_id: 'f1', first_name: 'Priya', last_initial: 'K' }]
      : [];
    const { loadAttendance } = await import('../components/social/events/Attendance');
    const m = await loadAttendance([ev('a', 'https://www.meetup.com/x/events/317490705/')]);
    expect(m.get('a')).toEqual({ total: null, friends: [{ id: 'f1', first_name: 'Priya', last_initial: 'K', avatar_url: null }], others: [] });
  });
});

describe('Friends going strip and Who’s going sheet', () => {
  it('names friends on the card and opens the sheet', async () => {
    const { FriendsGoing, friendsLine } = await import('../components/social/events/Attendance');
    expect(friendsLine([P('A'), P('B'), P('C'), P('D'), P('E')])).toBe('A, B and 3 other friends are going');
    const open = vi.fn();
    render(<FriendsGoing a={{ total: 4, friends: [P('Priya', 'f1'), P('Sam', 'f2')], others: [] }} onOpen={open} />);
    expect(screen.getByText('Priya and Sam are going')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Who’s going' }));
    expect(open).toHaveBeenCalled();
  });

  it('shows only the headcount when no friends are going, and nothing when no one is', async () => {
    const { FriendsGoing } = await import('../components/social/events/Attendance');
    const { container, rerender } = render(<FriendsGoing a={{ total: 3, friends: [], others: [] }} onOpen={() => {}} />);
    expect(container.textContent).toContain('3 going on Caravan');
    rerender(<FriendsGoing a={{ total: 0, friends: [], others: [] }} onOpen={() => {}} />);
    expect(container.textContent).toBe('');
  });

  it('lists friends, other attendees and how many keep their plans private', async () => {
    const { WhoIsGoing } = await import('../components/social/events/Attendance');
    render(<WhoIsGoing e={ev('a', 'https://x.org/e')} a={{ total: 6, friends: [P('Priya', 'f1')], others: [P('Sam'), P('Lee')] }} youGoing onClose={() => {}} />);
    expect(document.body.textContent).toContain('6 going on Caravan, including you.');
    expect(screen.getByRole('list', { name: 'Friends going' }).textContent).toContain('Priya P.');
    expect(screen.getByRole('list', { name: 'In your wider network' }).textContent).toContain('Sam S.');
    expect(document.body.textContent).toContain('2 more people keep their plans private.');
  });

  it('has clear empty states', async () => {
    const { WhoIsGoing } = await import('../components/social/events/Attendance');
    const { rerender } = render(<WhoIsGoing e={ev('a', 'https://x.org/e')} a={{ total: 0, friends: [], others: [] }} youGoing={false} onClose={() => {}} />);
    expect(screen.getByText('No one on Caravan has said they’re going yet.')).toBeTruthy();
    expect(screen.getByText('None of your connections are going yet.')).toBeTruthy();
    expect(screen.getByText('No one else in your network has shared that they’re going.')).toBeTruthy();
    rerender(<WhoIsGoing e={ev('a', 'https://x.org/e')} a={{ total: null, friends: [], others: [] }} youGoing={false} onClose={() => {}} />);
    expect(screen.getByText('Your wider network isn’t available yet.')).toBeTruthy();
  });
});

describe('Answer bullets', () => {
  it('puts each bullet in its own bubble; numbered lists stay numbered', async () => {
    const { Markdown } = await import('../components/chat/kit/Markdown');
    const { container } = render(<Markdown text={'- Keep your I-20 safe.\n- Carry your passport.\n\n1. First\n2. Second'} />);
    const bubbles = container.querySelectorAll('ul.cv-bullets > li.cv-bubble');
    expect(bubbles).toHaveLength(2);
    expect(bubbles[0]!.textContent).toBe('Keep your I-20 safe.');
    expect(container.querySelector('ol.list-decimal')?.children).toHaveLength(2);
  });
});
