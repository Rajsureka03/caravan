'use client';
/**
 * The /chat workspace (Dec 15, 2026). One search box and no tabs: whatever is typed is routed (lib/router.ts) to one
 * view: the Primary Hub (physical items, only when searched for), People, Events, Market, Your history, Discover or Ask.
 * setIntent is for links inside views ("All events") and old /chat#section addresses, not for tabs.
 * Only the active view is mounted. Changing view hides and clears the map (clearMapForView); leaving Ask starts a fresh chat.
 */
import { useSyncExternalStore } from 'react';
import { clearMapForView } from './maps/drawer';
import { routeQuery, type PrimaryIntent, type Route } from './router';
import { getSession } from './auth';

type State = {
  query: string; route: Route; intent: PrimaryIntent; /** true when the member picked the intent with a pill */ overridden: boolean;
  /** A question for Ask to answer once it is showing. */ pending: string | null; /** Bumps on every submit, so views re-read the query. */ seq: number;
};
const HOME: State = { query: '', route: routeQuery(''), intent: 'physical_hub', overridden: false, pending: null, seq: 0 };
let state: State = HOME;
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach(f => f()); };
/** Called when Ask is left: wired by AskSection to start a fresh conversation (avoids a module cycle). */
let onLeaveAsk: (() => void) | null = null;
export function whenLeavingAsk(f: () => void) { onLeaveAsk = f; }

function leave(next: PrimaryIntent, keepChat = false) {
  if (next === state.intent) return;
  clearMapForView();
  if (state.intent === 'ask' && !keepChat) onLeaveAsk?.();
}

export const workspace = {
  get: () => state,
  sub: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  /** A prompt from the bar: route it, keep the exact text, show the matching view. */
  submit(raw: string) {
    const query = raw.trim(); if (!query) { workspace.home(); return; }
    const route = routeQuery(query, { signedIn: !!getSession() });
    leave(route.primaryIntent);
    set({ query, route, intent: route.primaryIntent, overridden: false, pending: route.primaryIntent === 'ask' ? query : null, seq: state.seq + 1 });
  },
  /** An intent pill: the same query, answered by another view. */
  setIntent(intent: PrimaryIntent, opts: { keepChat?: boolean } = {}) {
    if (intent === state.intent) return;
    leave(intent, opts.keepChat);
    set({ intent, overridden: intent !== state.route.primaryIntent, pending: intent === 'ask' && state.query && !opts.keepChat ? state.query : null, seq: state.seq + 1 });
  },
  /** Back to the Primary Hub with every item showing. */
  home() { leave('physical_hub'); set({ ...HOME, seq: state.seq + 1 }); },
  /** Re-ask an earlier prompt (My history › Search again). */
  askAgain(q: string) { workspace.submit(q); },
  takePending() { const q = state.pending; if (q) set({ pending: null }); return q; },
  reset() { state = HOME; subs.forEach(f => f()); },
};
export const useWorkspace = () => useSyncExternalStore(workspace.sub, workspace.get, workspace.get);
