'use client';
/**
 * The Archive (Dec 15, 2026): past Ask Caravan chats and searches, saved on this device as they happen. Kept per account
 * (or "guest" when signed out) in localStorage, so one person's history never shows for another account on the same
 * browser. Chats with other members are not copied here: they live in Caravan's database and are read live
 * (my_conversations / conversation RPCs, ArchiveView). Nothing here is sent anywhere.
 */
import { useSyncExternalStore } from 'react';
import { getSession } from './auth';

export interface ArchivedChat { id: string; title: string; at: number; questions: number; turns: unknown[] }
export interface ArchivedSearch { id: string; q: string; at: number; kinds: string[] }
interface Data { chats: ArchivedChat[]; searches: ArchivedSearch[] }

const MAX_CHATS = 40, MAX_SEARCHES = 100;
const key = () => `caravan-next.archive.v1:${getSession()?.user.id ?? 'guest'}`;
const EMPTY: Data = { chats: [], searches: [] };
let cache: { k: string; d: Data } | null = null;
const subs = new Set<() => void>();

function read(): Data {
  if (typeof window === 'undefined') return EMPTY;
  const k = key();
  if (cache?.k === k) return cache.d;
  let d = EMPTY;
  try { const j = JSON.parse(localStorage.getItem(k) || 'null'); if (j && Array.isArray(j.chats) && Array.isArray(j.searches)) d = j; } catch { /* ignore */ }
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

export const archive = {
  get: read,
  sub: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  /** Saves (or updates) the current chat. `turns` must be plain JSON. */
  saveChat(id: string, title: string, questions: number, turns: unknown[]) {
    if (!questions) return;
    const d = read(), rest = d.chats.filter(c => c.id !== id);
    write({ ...d, chats: [{ id, title: title.slice(0, 120), at: Date.now(), questions, turns }, ...rest].slice(0, MAX_CHATS) });
  },
  addSearch(q: string, kinds: string[] = []) {
    const d = read(), t = q.trim(); if (!t) return;
    const rest = d.searches.filter(s => s.q.toLowerCase() !== t.toLowerCase());
    write({ ...d, searches: [{ id: Math.random().toString(36).slice(2), q: t.slice(0, 200), at: Date.now(), kinds }, ...rest].slice(0, MAX_SEARCHES) });
  },
  remove(kind: 'chat' | 'search', id: string) {
    const d = read();
    write(kind === 'chat' ? { ...d, chats: d.chats.filter(c => c.id !== id) } : { ...d, searches: d.searches.filter(s => s.id !== id) });
  },
  clear() { write({ chats: [], searches: [] }); },
};
export const useArchive = () => useSyncExternalStore(archive.sub, archive.get, () => EMPTY);
