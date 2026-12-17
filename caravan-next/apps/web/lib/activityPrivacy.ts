'use client';
/**
 * Who sees a member's connection plans (Dec 17, 2026, Raj): event sign-ups and job applications. One scope for both,
 * kept on the member's own public.user_prefs row (supabase-migrations/20261217_plan_share_scope.sql):
 *   connection_plan_share_scope  'friends_only' (default) | 'broader_connections' (your connections and theirs)
 *   has_seen_plan_share_prompt   true once the one-time pop-up was shown and saved (chosen or closed)
 * The pop-up opens after the member's first event sign-up or first job application while that flag is false. Settings ›
 * Privacy is the only place to change the scope afterwards. The database applies the scope for everyone else and shows
 * nothing before the member has seen the pop-up; this file only reads and writes the member's own row (RLS: own row).
 */
import { useEffect, useSyncExternalStore } from 'react';
import { getSession, SIGNED_OUT_EVENT } from './auth';
import { select, upsert } from './sb';

export type PlanScope = 'friends_only' | 'broader_connections';
export const PLAN_SCOPES: { k: PlanScope; label: string; desc: string }[] = [
  { k: 'friends_only', label: 'Friends only', desc: 'Only people you’re connected with.' },
  { k: 'broader_connections', label: 'Broader connections', desc: 'Your connections and the people they’re connected with.' },
];
export const scopeLabel = (s: PlanScope) => PLAN_SCOPES.find(x => x.k === s)!.label;

export interface PlanShare { scope: PlanScope; seen: boolean }
/** loading: not read yet. unavailable: the setting isn't installed or couldn't be read, so the app never asks. */
export type PlanShareState = { status: 'loading' } | { status: 'unavailable' } | ({ status: 'ready' } & PlanShare);

let state: PlanShareState = { status: 'loading' }, owner: string | null = null, inflight: Promise<void> | null = null;
const subs = new Set<() => void>();
const set = (s: PlanShareState) => { state = s; subs.forEach(f => f()); };
if (typeof window !== 'undefined') window.addEventListener(SIGNED_OUT_EVENT, () => { owner = null; inflight = null; set({ status: 'loading' }); });

type Row = { connection_plan_share_scope: PlanScope; has_seen_plan_share_prompt: boolean };
const isScope = (v: unknown): v is PlanScope => v === 'friends_only' || v === 'broader_connections';

/** Reads the signed-in member's own row once per member (again with `force`). No row yet = default, not seen. */
export function loadPlanShare(force = false): Promise<void> {
  const s = getSession(); if (!s) return Promise.resolve();
  if (owner === s.user.id && !force && (inflight || state.status !== 'loading')) return inflight ?? Promise.resolve();
  const me = owner = s.user.id;
  inflight = select<Row[]>(`user_prefs?user_id=eq.${encodeURIComponent(me)}&select=connection_plan_share_scope,has_seen_plan_share_prompt`, true)
    .then(rows => {
      if (owner !== me) return;
      const r = rows[0];
      set({ status: 'ready', scope: isScope(r?.connection_plan_share_scope) ? r!.connection_plan_share_scope : 'friends_only', seen: !!r?.has_seen_plan_share_prompt });
    }, () => { if (owner === me) set({ status: 'unavailable' }); })
    .finally(() => { inflight = null; });
  return inflight;
}

/** Saves the scope on the member's own row and marks the pop-up as seen (so it never opens by itself again). */
export async function savePlanShare(scope: PlanScope) {
  const s = getSession(); if (!s) throw new Error('signed_out');
  await upsert('user_prefs', { user_id: s.user.id, connection_plan_share_scope: scope, has_seen_plan_share_prompt: true, updated_at: new Date().toISOString() }, 'user_id');
  set({ status: 'ready', scope, seen: true });
}

/** The current state, outside React. */
export const getPlanShare = () => state;

/** True when the one-time pop-up should open after a first sign-up or application. */
export const promptDue = (st: PlanShareState) => st.status === 'ready' && !st.seen;

export function usePlanShare(signedIn: boolean): PlanShareState {
  const s = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => state);
  useEffect(() => { if (signedIn) void loadPlanShare(); }, [signedIn]);
  return s;
}

/** Test helper. */
export function _resetPlanShare() { owner = null; inflight = null; state = { status: 'loading' }; }
