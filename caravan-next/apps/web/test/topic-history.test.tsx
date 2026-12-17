// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search), useRouter: () => ({ replace: () => {}, push: () => {} }), usePathname: () => '/chat/' }));

type Any = Record<string, any>;
const calls: { url: string; body: Any | null; method: string; prefer?: string }[] = [];
let reply: (url: string, body: Any | null, method: string) => Any | Response = () => ({});
let mem: Map<string, string>;
const MAIN = 'sb-javznbuiujiywzavssiw-auth-token';
const res = (q: string, o: Any = {}): Any => ({ query: q, criteria: { text: q, categories: ['general'], terms: [], hard: {} }, followUp: false, filters: [], categories: ['general'],
  general: { status: 'answered', answer: `Answer about ${q}.`, sources: [], checkedAt: '2026-12-15T10:00:00Z' }, ...o });

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON', 'anon');
  vi.useFakeTimers();
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn(); window.scrollTo = vi.fn() as never;
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
  calls.length = 0;
  reply = (url, b) => (url.endsWith('/api/search') ? res(b?.q ?? 'q') : []);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null, method = init?.method ?? 'GET';
    calls.push({ url: String(url), body, method, prefer: (init?.headers as Record<string, string> | undefined)?.prefer });
    const r = reply(String(url), body, method); return r instanceof Response ? r : Response.json(r);
  }));
  mem = new Map();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const flush = async () => { for (let i = 0; i < 8; i++) await act(async () => { vi.advanceTimersByTime(1000); await Promise.resolve(); await Promise.resolve(); }); };
async function load() {
  const { AskSection } = await import('../components/sections/AskSection');
  const { HeaderActions } = await import('../components/shell/HeaderActions');
  const { ToastProvider } = await import('../components/shell/Toast');
  const { ShellProvider } = await import('../components/shell/Shell');
  render(<ToastProvider><ShellProvider><HeaderActions /><AskSection /></ShellProvider></ToastProvider>);
  await flush();
}
const send = async (text: string) => {
  fireEvent.change(screen.getByLabelText('Ask Caravan'), { target: { value: text } });
  fireEvent.submit(screen.getByLabelText('Ask Caravan').closest('form')!);
  await flush();
};
const convo = () => screen.getByRole('region', { name: 'Conversation' });
const searches = () => calls.filter(c => c.url.endsWith('/api/search'));
const signIn = () => mem.set(MAIN, JSON.stringify({ access_token: 'at', refresh_token: 'rt', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'me' } }));

describe('topic rules (used when the LLM router is unavailable)', () => {
  it('keeps follow-ups, starts fresh on a new topic', async () => {
    const { decideLocally } = await import('../lib/topic');
    expect(decideLocally(['What is the f1 visa'], 'what about OPT?').related).toBe(true);
    expect(decideLocally(['What is the f1 visa'], 'Can I work on campus with it?').related).toBe(true);
    expect(decideLocally(['What is the f1 visa'], 'how does the H-1B lottery work').related).toBe(true);   // same topic: visas
    expect(decideLocally(['What is the f1 visa'], 'Find me an apartment near campus')).toMatchObject({ related: false, topic: 'housing' });
    expect(decideLocally(['What do I need to apply to gatech'], 'best halal restaurants nearby')).toMatchObject({ related: false, topic: 'food' });
  });
  it('asks the LLM router first, and falls back to the rules when it fails', async () => {
    vi.stubEnv('NEXT_PUBLIC_SEARCH_URL', 'https://search.example');
    const { decideTopic } = await import('../lib/topic');
    reply = url => (url.endsWith('/api/topic') ? { related: true, topic: 'visas_immigration', confidence: 'high', via: 'claude' } : []);
    expect(await decideTopic(['What is the f1 visa'], 'and my spouse?')).toMatchObject({ related: true, via: 'claude' });
    expect(calls.at(-1)).toMatchObject({ url: 'https://search.example/api/topic', body: { prev: ['What is the f1 visa'], q: 'and my spouse?' } });
    reply = () => new Response('{"error":"unavailable"}', { status: 503 });
    expect(await decideTopic(['What is the f1 visa'], 'Find me an apartment near campus')).toMatchObject({ related: false, via: 'rules' });
  });
});

describe('Ask conversations by topic', () => {
  it('1. a related follow-up stays in the same conversation, with its context', async () => {
    await load();
    await send('What is the f1 visa');
    await send('what about OPT?');
    const c = convo().textContent!;
    expect(c).toContain('What is the f1 visa');
    expect(c).toContain('what about OPT?');
    expect(c).not.toContain('New topic');
    expect(searches()[1]!.body!.history).toEqual(['What is the f1 visa']);
    expect(searches()[1]!.body!.context).not.toBeNull();
  });

  it('2. an unrelated question clears the view; the earlier conversation is kept in History', async () => {
    await load();
    await send('What is the f1 visa');
    await send('Find me an apartment near campus');
    expect(searches().length).toBe(1);   // the housing guide answers this one on the device
    const c = convo().textContent!;
    expect(c).not.toContain('What is the f1 visa?');
    expect(c).toContain('New topic. Your conversation about “What is the f1 visa” is saved in History.');
    expect(c).toContain('Find me an apartment near campus');
    const { archive } = await import('../lib/archive');
    expect(archive.get().chats.map(x => x.title)).toEqual(['Find me an apartment near campus', 'What is the f1 visa']);
    expect(archive.get().chats[1]!.topic).toBe('visas_immigration');
  });

  it('3. the header History button reopens an earlier conversation as it was', async () => {
    await load();
    await send('What is the f1 visa');
    await send('Find me an apartment near campus');
    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    await flush();
    const sheet = screen.getByRole('dialog', { name: 'History' });
    expect(within(sheet).getByText('Saved on this device. Sign in to keep your history on every device.')).toBeTruthy();
    expect(within(sheet).getAllByText('Visas & immigration').length).toBe(1);
    expect(within(sheet).getByText('Answer about What is the f1 visa.')).toBeTruthy();
    fireEvent.click(within(sheet).getAllByRole('button', { name: 'Reopen “What is the f1 visa”' })[0]!);
    await flush();
    const c = convo().textContent!;
    expect(c).toContain('What is the f1 visa');
    expect(c).not.toContain('Find me an apartment near campus');
    // Asking a follow-up continues the reopened conversation.
    await send('and OPT?');
    expect(searches().at(-1)!.body!.history).toEqual(['What is the f1 visa']);
  });
});

describe('History on the device and in the account', () => {
  it('copies each conversation to the account and brings in ones saved on other devices', async () => {
    signIn();
    const remote = { id: 'cOther', title: 'How do I get a SSN', topic: 'money', questions: 1, updated_at: '2026-12-15T09:00:00Z',
      turns: [{ id: 1, kind: 'user', text: 'How do I get a SSN' }, { id: 2, kind: 'search', res: res('How do I get a SSN') }] };
    reply = (url, b) => (url.endsWith('/api/search') ? res(b?.q ?? 'q') : url.includes('/rest/v1/ask_threads?select') ? [remote] : url.includes('/rest/v1/') ? [] : []);
    await load();
    await send('What is the f1 visa');
    await flush();
    const up = calls.find(c => c.method === 'POST' && c.url.startsWith('https://db.example/rest/v1/ask_threads'))!;
    expect(up.url).toContain('on_conflict=user_id,id');
    expect(up.body).toMatchObject({ user_id: 'me', title: 'What is the f1 visa', topic: 'visas_immigration', questions: 1 });
    // Opening History pulls the account's conversations and merges them with this device's.
    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    await flush();
    const sheet = screen.getByRole('dialog', { name: 'History' });
    expect(within(sheet).getByText('Saved on this device and in your account.')).toBeTruthy();
    fireEvent.click(within(sheet).getAllByRole('button', { name: 'Reopen “How do I get a SSN”' })[0]!);
    await flush();
    expect(convo().textContent).toContain('Answer about How do I get a SSN.');
  });

  it('keeps working on this device when the account copy fails', async () => {
    signIn();
    reply = (url, b) => (url.endsWith('/api/search') ? res(b?.q ?? 'q') : url.includes('/rest/v1/') ? new Response('{"message":"down"}', { status: 500 }) : []);
    await load();
    await send('What is the f1 visa');
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    await flush();
    const sheet = screen.getByRole('dialog', { name: 'History' });
    expect(within(sheet).getByText(/Saved on this device. Your account copy will update/)).toBeTruthy();
    expect(within(sheet).getAllByRole('button', { name: 'Reopen “What is the f1 visa”' }).length).toBeGreaterThan(0);
  });
});
