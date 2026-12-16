'use client';
/**
 * What each page is showing right now (Dec 16, 2026), so Ask Caravan can say "Showing 12 roles" and preview the top
 * matches after it filters the page. Pages publish; nothing leaves the device.
 */
import { useSyncExternalStore } from 'react';
import type { AskSection } from './askFilter';

export interface ResultItem { id: string; title: string; sub: string; ll?: [number, number] | null; llp?: 'venue' | 'campus' | 'city'; start?: string | null; href?: string }
export interface SectionResults { section: AskSection; count: number; total: number; items: ResultItem[]; loading: boolean; at: number }

let cur: Partial<Record<AskSection, SectionResults>> = {};
const subs = new Set<() => void>();
export function publishResults(r: Omit<SectionResults, 'at'>) {
  const prev = cur[r.section];
  if (prev && prev.count === r.count && prev.total === r.total && prev.loading === r.loading && prev.items.map(i => i.id).join() === r.items.map(i => i.id).join()) return;
  cur = { ...cur, [r.section]: { ...r, at: Date.now() } };
  subs.forEach(f => f());
}
export const getResults = (s: AskSection) => cur[s] ?? null;
export function useResults(s: AskSection) {
  return useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => cur[s] ?? null, () => null);
}
/** Resolves when the page has published results newer than `since` (or after `ms`, with whatever is there). */
export function waitForResults(s: AskSection, since: number, ms = 6000): Promise<SectionResults | null> {
  return new Promise(resolve => {
    const done = () => { const r = cur[s]; if (r && r.at > since && !r.loading) { subs.delete(done); clearTimeout(t); resolve(r); } };
    const t = setTimeout(() => { subs.delete(done); resolve(cur[s] ?? null); }, ms);
    subs.add(done); done();
  });
}
