'use client';
import { useCallback } from 'react';
import { createLocalStore } from './localStore';

export type SavedKind = 'place' | 'listing' | 'feed' | 'event';
export interface SavedItem { kind: SavedKind; id: string; title: string; meta?: string; href: string }

export const SAVED_LABEL: Record<SavedKind, string> = { place: 'Places', listing: 'Market', feed: 'Feed', event: 'Events' };

const EMPTY: SavedItem[] = [];
const store = createLocalStore<SavedItem[]>('cv-saved-v1', EMPTY);

/** Bookmarks across Discover, Market, Feed and Events. Kept on this device only. */
export function useSaved() {
  const items = store.use();
  const has = useCallback((kind: SavedKind, id: string) => items.some(s => s.kind === kind && s.id === id), [items]);
  /** Returns true when the item is now saved. */
  const toggle = useCallback((item: SavedItem) => {
    const on = store.get().some(s => s.kind === item.kind && s.id === item.id);
    store.set(prev => on ? prev.filter(s => !(s.kind === item.kind && s.id === item.id)) : [item, ...prev]);
    return !on;
  }, []);
  const remove = useCallback((kind: SavedKind, id: string) => store.set(prev => prev.filter(s => !(s.kind === kind && s.id === id))), []);
  return { items, has, toggle, remove };
}
