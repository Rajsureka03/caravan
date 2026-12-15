'use client';
/**
 * The /chat workspace (Dec 15, 2026, Raj's spec): which view fills the main area. Ask is the chat; People, Events,
 * Discover, Market and Feed are the full sections; Archive replaces the workspace with past chats, searches and member
 * chats. Only the active view is mounted, so switching unmounts the previous section and its results and selection.
 * Leaving a view also hides the map and clears its pins (clearMapForView). Leaving Ask starts a fresh chat; the one
 * you left is already saved in the Archive (lib/archive.ts) and can be reopened from there.
 */
import { useSyncExternalStore } from 'react';
import { clearMapForView } from './maps/drawer';

export type View = 'ask' | 'people' | 'events' | 'discover' | 'market' | 'feed' | 'archive';
export const VIEWS: { id: View; label: string }[] = [
  { id: 'ask', label: 'Ask' }, { id: 'people', label: 'People' }, { id: 'events', label: 'Events' }, { id: 'discover', label: 'Discover' },
  { id: 'market', label: 'Market' }, { id: 'feed', label: 'Feed' }, { id: 'archive', label: 'Archive' },
];

type State = { view: View; /** A question to ask once the chat is showing (Search again in the Archive). */ pending: string | null };
let state: State = { view: 'ask', pending: null };
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach(f => f()); };
/** Called when Ask is left: wired by AskSection to start a fresh conversation (avoids a module cycle). */
let onLeaveAsk: (() => void) | null = null;
export function whenLeavingAsk(f: () => void) { onLeaveAsk = f; }

export const workspace = {
  get: () => state,
  sub: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  /** Switch views: clears the map and, when leaving Ask, the chat (it stays in the Archive). Same view: no change. */
  setView(view: View, opts: { keepChat?: boolean } = {}) {
    if (view === state.view) return;
    clearMapForView();
    if (state.view === 'ask' && !opts.keepChat) onLeaveAsk?.();
    set({ view });
  },
  /** Back to Ask and ask `q` there. */
  askAgain(q: string) { if (state.view !== 'ask') { clearMapForView(); set({ view: 'ask', pending: q }); } else set({ pending: q }); },
  takePending() { const q = state.pending; if (q) set({ pending: null }); return q; },
  reset() { state = { view: 'ask', pending: null }; subs.forEach(f => f()); },
};
export const useWorkspace = () => useSyncExternalStore(workspace.sub, workspace.get, workspace.get);
