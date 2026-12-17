'use client';
import { useSyncExternalStore } from 'react';

/**
 * Tiny device-local store (localStorage + in-memory), shared across components with useSyncExternalStore.
 * Server render and the first client render use `initial`, so markup never mismatches during hydration.
 */
export function createLocalStore<T>(key: string, initial: T) {
  let value = initial, loaded = false;
  const subs = new Set<() => void>();
  const load = () => {
    if (loaded || typeof window === 'undefined') return;
    loaded = true;
    try { const raw = localStorage.getItem(key); if (raw) value = JSON.parse(raw) as T; } catch { /* private mode or bad JSON: keep initial */ }
  };
  const get = () => { load(); return value; };
  const set = (next: T | ((prev: T) => T)) => {
    load();
    value = typeof next === 'function' ? (next as (p: T) => T)(value) : next;
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked: still works for this visit */ }
    subs.forEach(f => f());
  };
  const subscribe = (f: () => void) => {
    subs.add(f);
    const onStorage = (e: StorageEvent) => { if (e.key === key) { loaded = false; f(); } };
    window.addEventListener('storage', onStorage);
    return () => { subs.delete(f); window.removeEventListener('storage', onStorage); };
  };
  // A hook in all but name: store.use() is only ever called from components and other hooks.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const use = () => useSyncExternalStore(subscribe, get, () => initial);
  /** Back to `initial` and nothing stored (used when a member signs out). */
  const reset = () => { loaded = true; value = initial; try { localStorage.removeItem(key); } catch { /* blocked */ } subs.forEach(f => f()); };
  return { get, set, use, reset };
}
