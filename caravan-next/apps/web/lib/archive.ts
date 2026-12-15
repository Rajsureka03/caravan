'use client';
/**
 * The Archive (Dec 15, 2026): past Ask Caravan chats and searches. Kept per account (or "guest" when signed out) in
 * localStorage, so one person's history never shows for another account on the same browser.
 *
 * Dual storage (Dec 15, 2026, topic-aware threads): every chat is written here first (instant, works offline), then, for a
 * signed-in member, copied to their own rows in Supabase `ask_threads` (row-level security: own rows only) so it follows
 * them to other devices. `pull()` merges the account's chats in by id, keeping whichever copy is newer. If the database
 * can't be reached the chat simply stays on this device (`sync` says which). Chats with other members are not copied here:
 * they live in Caravan's messages and are read live.
 */
import { useSyncExternalStore } from 'react';
import { getSession } from './auth';
import { remove as sbRemove, sbReady, select, upsert } from './sb';

export interface ArchivedChat { id: string; title: string; at: number; questions: number; turns: unknown[]; topic?: string }
export interface ArchivedSearch { id: string; q: string; at: number; kinds: string[] }
export type SyncState = 'device' | 'syncing' | 'synced' | 'error';
interface Data { chats: ArchivedChat[]; searches: ArchivedSearch[]; sync: SyncState }

const MAX_CHATS = 40, MAX_SEARCHES = 100, MAX_JSON = 300_000;
const uid = () => getSession()?.user.id ?? null;
const key = () => `caravan-next.archive.v1:${uid() ?? 'guest'}`;
const EMPTY: Data = { chats: [], searches: [], sync: 'device' };
let cache: { k: string; d: Data } | null = null;
const subs = new Set<() => void>();

function read(): Data {
  if (typeof window === 'undefined') return EMPTY;
  const k = key();
  if (cache?.k === k) return cache.d;
  let d = EMPTY;
  try { const j = JSON.parse(localStorage.getItem(k) || 'null'); if (j && Array.isArray(j.chats) && Array.isArray(j.searches)) d = { sync: 'device', ...j }; } catch { /* ignore */ }
  cache = { k, d }; return d;
}
function write(d: Data) {
  const k = key();
  // Full storage: drop the oldest chats until it fits (searches are tiny).
  for (let c = d; ; c = { ...c, chats: c.chats.slice(0, -1) }) {
    try { localStorage.setItem(k, JSON.stringify(c)); d = c; break; } catch { if (!c.chats.length) break; }
  }
  cache = { k, d }; subs.forEach(f => f());
}
const setSync = (sync: SyncState) => { const d = read(); if (d.sync !== sync) { cache = { k: key(), d: { ...d, sync } }; subs.forEach(f => f()); } };

/* ---- Account copy ---- */
const online = () => sbReady && !!uid();
/** Very large chats (long event lists) keep their questions and answers but drop bulky result lists in the account copy. */
function compact(turns: unknown[]): unknown[] {
  if (JSON.stringify(turns).length <= MAX_JSON) return turns;
  return turns.map(t => {
    const x = t as { kind?: string; res?: Record<string, unknown> };
    if (x.kind !== 'search' || !x.res) return t;
    const r = x.res;
    return { ...x, res: { query: r.query, criteria: r.criteria, categories: r.categories, filters: r.filters, immigration: r.immigration, general: r.general, trimmed: true } };
  }).filter(t => JSON.stringify(t).length < MAX_JSON / 4);
}
const timers = new Map<string, ReturnType<typeof setTimeout>>();
function push(c: ArchivedChat) {
  if (!online()) return;
  const me = uid()!;
  clearTimeout(timers.get(c.id));
  timers.set(c.id, setTimeout(async () => {
    timers.delete(c.id);
    if (uid() !== me) return;   // signed out or switched accounts meanwhile
    setSync('syncing');
    try {
      await upsert('ask_threads', { id: c.id, user_id: me, title: c.title, topic: c.topic ?? null, questions: c.questions, turns: compact(c.turns), updated_at: new Date(c.at).toISOString() }, 'user_id,id');
      setSync('synced');
    } catch { setSync('error'); }
  }, 1500));
}
interface Row { id: string; title: string; topic: string | null; questions: number; turns: unknown[]; updated_at: string }

export const archive = {
  get: read,
  sub: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  /** Saves (or updates) the current chat on this device, then in the account. `turns` must be plain JSON. */
  saveChat(id: string, title: string, questions: number, turns: unknown[], topic?: string) {
    if (!questions) return;
    const d = read(), old = d.chats.find(c => c.id === id), rest = d.chats.filter(c => c.id !== id);
    const chat: ArchivedChat = { id, title: title.slice(0, 120), at: Date.now(), questions, turns, topic: topic ?? old?.topic };
    write({ ...d, chats: [chat, ...rest].slice(0, MAX_CHATS) });
    push(chat);
  },
  addSearch(q: string, kinds: string[] = []) {
    const d = read(), t = q.trim(); if (!t) return;
    const rest = d.searches.filter(s => s.q.toLowerCase() !== t.toLowerCase());
    write({ ...d, searches: [{ id: Math.random().toString(36).slice(2), q: t.slice(0, 200), at: Date.now(), kinds }, ...rest].slice(0, MAX_SEARCHES) });
  },
  remove(kind: 'chat' | 'search', id: string) {
    const d = read();
    write(kind === 'chat' ? { ...d, chats: d.chats.filter(c => c.id !== id) } : { ...d, searches: d.searches.filter(s => s.id !== id) });
    if (kind === 'chat' && online()) void sbRemove(`ask_threads?user_id=eq.${uid()}&id=eq.${encodeURIComponent(id)}`).catch(() => setSync('error'));
  },
  /** Puts a removed chat back (Undo), on this device and in the account. */
  restore(c: ArchivedChat) {
    const d = read();
    write({ ...d, chats: [c, ...d.chats.filter(x => x.id !== c.id)].sort((a, b) => b.at - a.at).slice(0, MAX_CHATS) });
    push(c);
  },
  /** Reads the account's chats and merges them in (newer copy wins); uploads chats that exist only on this device. */
  async pull() {
    if (!online()) { setSync('device'); return; }
    const me = uid();
    setSync('syncing');
    try {
      const rows = await select<Row[]>(`ask_threads?select=id,title,topic,questions,turns,updated_at&order=updated_at.desc&limit=${MAX_CHATS}`, true);
      if (uid() !== me) return;
      const d = read(), byId = new Map(d.chats.map(c => [c.id, c]));
      for (const r of rows) {
        const at = Date.parse(r.updated_at) || 0, mine = byId.get(r.id);
        if (!mine || at > mine.at) byId.set(r.id, { id: r.id, title: r.title, at, questions: r.questions, turns: Array.isArray(r.turns) ? r.turns : [], topic: r.topic ?? undefined });
      }
      const remote = new Set(rows.map(r => r.id));
      write({ ...d, sync: 'synced', chats: [...byId.values()].sort((a, b) => b.at - a.at).slice(0, MAX_CHATS) });
      for (const c of d.chats) if (!remote.has(c.id)) push(c);
    } catch { setSync('error'); }
  },
  clear() { write({ chats: [], searches: [], sync: read().sync }); },
};
export const useArchive = () => useSyncExternalStore(archive.sub, archive.get, () => EMPTY);
