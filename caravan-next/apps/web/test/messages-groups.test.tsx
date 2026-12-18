// @vitest-environment jsdom
// Dec 16, 2026: Messages replies, private photos, group chats, and the fallback before the migration is applied.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const replaced: string[] = [];
vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace: (u: string) => { replaced.push(u); window.history.replaceState(null, '', u); }, push: () => {} }), usePathname: () => '/messages/' }));

type Any = Record<string, any>;
let route: (url: string, body: Any | null) => unknown = () => [];
const calls: { url: string; body: Any | null }[] = [];
const fn = (u: string) => u.split('/rpc/')[1] ?? u;
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON', 'anon');
  calls.length = 0; replaced.length = 0;
  window.history.replaceState(null, '', '/messages/');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), body });
    const r = route(String(url), body);
    return r instanceof Response ? r : Response.json(r);
  }));
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 800, height: 600 })));
  URL.createObjectURL = vi.fn(() => 'blob:local') as never;
  HTMLCanvasElement.prototype.getContext = (() => ({ drawImage() {} })) as never;
  HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) { cb(new Blob([new Uint8Array(500)], { type: 'image/jpeg' })); };
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  const mem = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
  window.localStorage.setItem('caravan-next.session', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'me' }, profile: { first_name: 'Ana' } }));
  Element.prototype.scrollTo = function () {} as never;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const flush = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
const missing = () => new Response(JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }), { status: 404 });
const Wrap = async () => {
  const { MessagesHub } = await import('../components/social/messages/MessagesHub');
  const { ToastProvider } = await import('../components/shell/Toast');
  const { ShellProvider } = await import('../components/shell/Shell');
  return () => <ToastProvider><ShellProvider><MessagesHub /></ShellProvider></ToastProvider>;
};
const convo = { friend_id: 'f1', first_name: 'Priya', last_name: 'Kumar', school: 'NYU', last_body: 'Hi', last_at: '2026-12-16T09:00:00Z', last_from_me: false, unread: 0 };
const group = { group_id: 'g1', name: 'Move-in crew', members: 3, last_body: 'See you', last_at: '2026-12-16T10:00:00Z', last_from_me: false, last_sender: 'Ben', unread: 1 };

describe('Messages: replies, photos, groups', () => {
  it('the conversations card fills the space down to the room kept for the tab bar, on any screen; phones drop the description in a thread', async () => {
    route = u => {
      const f = fn(u);
      if (f === 'my_conversations') return [convo];
      if (f === 'my_groups' || f === 'conversation_v2') return missing();
      if (f === 'conversation') return [{ id: 'm1', from_me: false, body: 'Hi', created_at: '2026-12-16T09:00:00Z', read_at: '2026-12-16T09:01:00Z' }];
      return 'id';
    };
    const top = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { top: this.classList.contains('glass-card') ? 190 : 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON() {} } as DOMRect;
    });
    const size = (h: number) => { Object.defineProperty(window, 'innerHeight', { configurable: true, value: h }); window.dispatchEvent(new Event('resize')); };
    window.history.replaceState(null, '', '/messages/?with=f1');
    size(844);
    const W = await Wrap(); render(<main style={{ paddingBottom: '120px' }}><W /></main>); await flush();
    const card = document.querySelector<HTMLElement>('.glass-card')!;
    expect(card.style.height).toBe('534px');                 // 844 - 190 from the top - 120 kept for the tab bar and Ask Caravan
    await act(async () => size(568));
    expect(card.style.height).toBe('280px');                 // a short phone never squeezes below 280px; the page scrolls instead
    await act(async () => size(1024));
    expect(card.style.height).toBe('714px');
    const head = card.previousElementSibling as HTMLElement;
    expect(head.querySelector('p')!.className).toContain('max-sm:hidden');   // thread open: phones keep only the title
    top.mockRestore();
  });

  it('before the migration: no group button, no reply or photo controls, plain sends unchanged', async () => {
    route = u => {
      const f = fn(u);
      if (f === 'my_conversations') return [convo];
      if (f === 'my_groups' || f === 'conversation_v2') return missing();
      if (f === 'conversation') return [{ id: 'm1', from_me: false, body: 'Hi', created_at: '2026-12-16T09:00:00Z', read_at: '2026-12-16T09:01:00Z' }];
      return 'id';
    };
    window.history.replaceState(null, '', '/messages/?with=f1');
    const W = await Wrap(); render(<W />); await flush();
    expect(screen.queryByRole('button', { name: 'New group' })).toBeNull();
    const thread = screen.getByRole('region', { name: 'Conversation with Priya K.' });
    expect(within(thread).getByText('Hi')).toBeTruthy();
    expect(within(thread).queryByRole('button', { name: /Reply to/ })).toBeNull();
    expect(within(thread).queryByRole('button', { name: 'Add a photo' })).toBeNull();
    const box = within(thread).getByLabelText('Message Priya K.');
    fireEvent.change(box, { target: { value: 'Hello' } }); fireEvent.keyDown(box, { key: 'Enter' }); await flush();
    expect(calls.filter(c => fn(c.url).startsWith('send_message')).map(c => [fn(c.url), c.body])).toEqual([['send_message', { p_to: 'f1', p_body: 'Hello' }]]);
  });

  it('1:1 reply and photo go through send_message_v2 with the quote and a private upload path', async () => {
    route = u => {
      const f = fn(u);
      if (f === 'my_conversations') return [convo];
      if (f === 'my_groups') return [];
      if (f === 'conversation_v2') return [
        { id: 'm1', from_me: false, body: 'Are you coming?', created_at: '2026-12-16T09:00:00Z', read_at: null, kind: 'text' },
        { id: 'm2', from_me: true, body: '', created_at: '2026-12-16T09:02:00Z', read_at: null, kind: 'photo', attachment: { path: 'me/f1/a.jpg', w: 800, h: 600 }, reply_to: 'm1', reply_body: 'Are you coming?', reply_from_me: false },
      ];
      if (u.includes('/object/sign/')) return { signedURL: '/object/sign/dm-photos/me/f1/a.jpg?token=t' };
      if (u.includes('/storage/v1/object/dm-photos/')) return { Key: 'ok' };
      return 'id';
    };
    window.history.replaceState(null, '', '/messages/?with=f1');
    const W = await Wrap(); render(<W />); await flush();
    const thread = screen.getByRole('region', { name: 'Conversation with Priya K.' });
    const img = within(thread).getByRole('img', { name: 'Photo from you' }) as HTMLImageElement;
    expect(img.src).toBe('https://db.example/storage/v1/object/sign/dm-photos/me/f1/a.jpg?token=t');
    expect(within(thread).getAllByText('Are you coming?').length).toBe(2); // the message and the quote on the reply
    expect(calls.some(c => fn(c.url) === 'mark_read')).toBe(true);

    fireEvent.click(within(thread).getByRole('button', { name: /Reply to Priya: Are you coming/ }));
    expect(within(thread).getByText(/Replying to/)).toBeTruthy();
    const box = within(thread).getByLabelText('Message Priya K.');
    fireEvent.change(box, { target: { value: 'Yes!' } }); fireEvent.keyDown(box, { key: 'Enter' }); await flush();
    expect(calls.find(c => fn(c.url) === 'send_message_v2')?.body).toEqual({ p_to: 'f1', p_body: 'Yes!', p_reply_to: 'm1', p_attachment: null });

    const file = new File([new Uint8Array(1000)], 'p.jpg', { type: 'image/jpeg' });
    const input = thread.parentElement!.querySelector('input[type=file]') as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files: [file] } }); }); await flush();
    expect(within(thread).getByRole('img', { name: 'Photo to send' })).toBeTruthy();
    fireEvent.click(within(thread).getByRole('button', { name: 'Send' })); await flush();
    const up = calls.find(c => c.url.includes('/storage/v1/object/dm-photos/'))!;
    expect(up.url).toMatch(/\/storage\/v1\/object\/dm-photos\/me\/f1\/[a-z0-9]+-[a-z0-9]+\.jpg$/);
    const sent = calls.filter(c => fn(c.url) === 'send_message_v2').at(-1)!.body!;
    expect(sent).toMatchObject({ p_to: 'f1', p_body: '', p_reply_to: null, p_attachment: { w: 800, h: 600 } });
    expect(sent.p_attachment.path).toBe(up.url.split('/dm-photos/')[1]);
  });

  it('groups: listed with 1:1 chats, opened by ?group=, messages show the sender, created from connections', async () => {
    route = (u, b) => {
      const f = fn(u);
      if (f === 'my_conversations') return [convo];
      if (f === 'my_groups') return [group];
      if (f === 'group_messages') return [
        { id: 's1', from_me: false, sender_id: 'b', sender_name: 'Ben', body: 'created the group', created_at: '2026-12-16T09:59:00Z', kind: 'system' },
        { id: 'x1', from_me: false, sender_id: 'b', sender_name: 'Ben', body: 'See you', created_at: '2026-12-16T10:00:00Z', kind: 'text' },
      ];
      if (f === 'my_friends') return [{ id: 'f1', first_name: 'Priya', last_name: 'Kumar', school: 'NYU' }, { id: 'f2', first_name: 'Sam', last_name: 'Lee', school: 'NYU' }];
      if (f === 'create_group') return b?.p_members?.length >= 2 ? 'g2' : new Response('{"message":"too_few"}', { status: 400 });
      if (f === 'group_members') return [{ user_id: 'me', first_name: 'Ana', last_name: 'B', school: 'NYU', role: 'owner', is_me: true }, { user_id: 'b', first_name: 'Ben', last_name: 'C', school: 'NYU', role: 'member', is_me: false }];
      return 'id';
    };
    const W = await Wrap(); render(<W />); await flush();
    const list = screen.getByRole('region', { name: 'Conversations' });
    const items = within(list).getAllByRole('button').filter(b => b.getAttribute('aria-label')?.match(/unread|Priya/));
    expect(items.map(b => b.getAttribute('aria-label'))).toEqual(['Group Move-in crew, 1 unread', 'Priya K.']); // newest first
    expect(within(list).getByText('Ben: See you')).toBeTruthy();

    fireEvent.click(within(list).getByRole('button', { name: 'Group Move-in crew, 1 unread' })); await flush();
    expect(replaced.at(-1)).toBe('/messages/?group=g1');
    cleanup(); render(<W />); await flush();
    const thread = screen.getByRole('region', { name: 'Group chat Move-in crew' });
    expect(within(thread).getByText('Ben created the group')).toBeTruthy();
    expect(within(thread).getByText('Ben')).toBeTruthy();
    expect(calls.some(c => fn(c.url) === 'mark_group_read')).toBe(true);
    const box = within(thread).getByLabelText('Message Move-in crew');
    fireEvent.change(box, { target: { value: 'On my way' } }); fireEvent.keyDown(box, { key: 'Enter' }); await flush();
    expect(calls.find(c => fn(c.url) === 'send_group_message')?.body).toEqual({ p_group: 'g1', p_body: 'On my way', p_reply_to: null, p_attachment: null });

    fireEvent.click(within(thread).getByRole('button', { name: 'People in this group' })); await flush();
    const ms = screen.getByRole('dialog', { name: 'Move-in crew' });
    expect(within(ms).getByText('You')).toBeTruthy();
    fireEvent.click(within(ms).getByRole('button', { name: 'Leave group' }));
    expect(calls.some(c => fn(c.url) === 'leave_group')).toBe(false); // first tap only asks
    expect(within(ms).getByRole('button', { name: 'Tap again to leave the group' })).toBeTruthy();
    fireEvent.click(within(ms).getByRole('button', { name: /Close/ })); await flush();

    fireEvent.click(screen.getByRole('button', { name: 'New group' })); await flush();
    const sheet = screen.getByRole('dialog', { name: 'New group' });
    const create = within(sheet).getByRole('button', { name: 'Create group' }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    fireEvent.change(within(sheet).getByLabelText('Group name'), { target: { value: 'Study' } });
    fireEvent.click(within(sheet).getByRole('checkbox', { name: /Priya K\./ }));
    fireEvent.click(within(sheet).getByRole('checkbox', { name: /Sam L\./ }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Create group with 2 people' })); await flush();
    expect(calls.find(c => fn(c.url) === 'create_group')?.body).toEqual({ p_name: 'Study', p_members: ['f1', 'f2'] });
    expect(replaced.at(-1)).toBe('/messages/?group=g2');
  });
});
