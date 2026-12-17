'use client';
/**
 * Activity sharing (Dec 17, 2026): whether a member's connections may see the events they registered for and the jobs
 * they applied to. Stored on the member's own profiles row (share_event_activity, share_job_activity,
 * activity_privacy_set_at; supabase-migrations/20261217_job_connections.sql). Both start OFF. Until the member makes the
 * required choice (`chosen` false) nothing is shared and the Events and Jobs boards ask them once, without blocking.
 * The database enforces the rule for other members; this store only drives the member's own switches and prompt.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { getSession, saveActivityPrivacy, SIGNED_OUT_EVENT } from './auth';
import { select } from './sb';

export interface ActivityPrivacy { events: boolean; jobs: boolean; chosen: boolean }
/** loading: not fetched yet. unavailable: the setting isn't installed (or couldn't be read), so the app never asks. */
export type PrivacyState = { status: 'loading' } | { status: 'unavailable' } | ({ status: 'ready' } & ActivityPrivacy);

let state: PrivacyState = { status: 'loading' }, owner: string | null = null, inflight: Promise<void> | null = null;
const subs = new Set<() => void>();
const set = (s: PrivacyState) => { state = s; subs.forEach(f => f()); };
if (typeof window !== 'undefined') window.addEventListener(SIGNED_OUT_EVENT, () => { owner = null; inflight = null; set({ status: 'loading' }); });

type Row = { share_event_activity: boolean; share_job_activity: boolean; activity_privacy_set_at: string | null };

/** Reads the signed-in member's choice once per member (again when `force`). */
export function loadActivityPrivacy(force = false): Promise<void> {
  const s = getSession(); if (!s) return Promise.resolve();
  if (owner === s.user.id && !force && (inflight || state.status !== 'loading')) return inflight ?? Promise.resolve();
  owner = s.user.id;
  const me = s.user.id;
  inflight = select<Row[]>(`profiles?id=eq.${encodeURIComponent(me)}&select=share_event_activity,share_job_activity,activity_privacy_set_at`, true)
    .then(rows => {
      if (owner !== me) return;
      const r = rows[0];
      set(r ? { status: 'ready', events: !!r.share_event_activity, jobs: !!r.share_job_activity, chosen: !!r.activity_privacy_set_at } : { status: 'unavailable' });
    }, () => { if (owner === me) set({ status: 'unavailable' }); })
    .finally(() => { inflight = null; });
  return inflight;
}

/** Saves the member's choice (both switches at once) and marks the required choice as made. */
export async function chooseActivityPrivacy(p: { events: boolean; jobs: boolean }) {
  await saveActivityPrivacy(p);
  set({ status: 'ready', events: p.events, jobs: p.jobs, chosen: true });
}

/** The signed-in member's sharing choice. Signed out → loading forever (nothing to ask). */
export function useActivityPrivacy(signedIn: boolean): PrivacyState {
  const s = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => state);
  useEffect(() => { if (signedIn) void loadActivityPrivacy(); }, [signedIn]);
  return s;
}

/** Test helper. */
export function _resetActivityPrivacy() { owner = null; inflight = null; state = { status: 'loading' }; }
