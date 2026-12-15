'use client';
/**
 * Sign-in for /next with the same Caravan accounts as the main site (Supabase Auth, Dec 14, 2026). Plain REST calls, no SDK.
 * The session lives in this browser's localStorage only; the access token goes to our own /api/search (people search runs
 * as the member) and to Supabase. Passwords go straight to Supabase and are never stored.
 */
import { useSyncExternalStore } from 'react';

const URL_ = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON || '';
const KEY = 'caravan-next.session';
export const authReady = !!(URL_ && ANON);

export interface Profile {
  first_name: string | null; school: string | null; school_unitid: number | null; show_in_community: boolean | null;
  country: string | null; languages: string[] | null; major: string | null; current_city: string | null;
}
export interface Session { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email?: string }; profile?: Profile | null }

let cur: Session | null = null, loaded = false;
const subs = new Set<() => void>();
function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s?.access_token && s?.refresh_token && s?.user?.id) cur = s; } catch { /* ignore */ }
}
function save(s: Session | null) {
  cur = s;
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* private mode */ }
  subs.forEach(f => f());
}
export function getSession() { load(); return cur; }
export function useSession(): Session | null {
  return useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, getSession, () => null);
}

export class AuthError extends Error { constructor(public code: string) { super(code); } }

async function tokenCall(grant: 'password' | 'refresh_token', body: Record<string, string>) {
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: ANON, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})) as Record<string, any>;
  if (!r.ok) {
    const m = String(j.error_code || j.error || j.msg || '');
    throw new AuthError(/invalid_credentials|invalid_grant|Invalid login/i.test(m + j.msg) ? 'invalid' : /not_confirmed|Email not confirmed/i.test(m + j.msg) ? 'unconfirmed' : r.status === 429 ? 'busy' : 'failed');
  }
  return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at ?? Math.floor(Date.now() / 1000) + (j.expires_in ?? 3600), user: { id: j.user?.id, email: j.user?.email } } as Session;
}

async function loadProfile(s: Session): Promise<Profile | null> {
  const r = await fetch(`${URL_}/rest/v1/profiles?id=eq.${encodeURIComponent(s.user.id)}&select=first_name,school,school_unitid,show_in_community,country,languages,major,current_city`,
    { headers: { apikey: ANON, authorization: 'Bearer ' + s.access_token } });
  if (!r.ok) return null;
  const rows = await r.json() as Profile[];
  return rows[0] ?? null;
}

export async function signIn(email: string, password: string) {
  if (!authReady) throw new AuthError('off');
  const s = await tokenCall('password', { email: email.trim(), password });
  s.profile = await loadProfile(s).catch(() => null);
  save(s);
  return s;
}

export async function signOut() {
  const s = getSession(); save(null);
  if (s) await fetch(`${URL_}/auth/v1/logout`, { method: 'POST', headers: { apikey: ANON, authorization: 'Bearer ' + s.access_token } }).catch(() => {});
}

let refreshing: Promise<Session | null> | null = null;
/** A valid access token, refreshed a minute before it expires; null when signed out or the refresh fails. */
export async function accessToken(): Promise<string | null> {
  const s = getSession(); if (!s) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  refreshing ??= tokenCall('refresh_token', { refresh_token: s.refresh_token })
    .then(n => { n.profile = s.profile; save(n); return n; })
    .catch(e => { if (e instanceof AuthError && e.code === 'invalid') save(null); return null; })
    .finally(() => { refreshing = null; });
  return (await refreshing)?.access_token ?? null;
}

/** Reloads the member's own profile row (own-row access only). */
export async function refreshProfile() {
  const t = await accessToken(), s = getSession(); if (!t || !s) return null;
  const p = await loadProfile({ ...s, access_token: t }).catch(() => null);
  save({ ...getSession()!, profile: p });
  return p;
}

/** The member's "Show me to other members" switch on their own profile (profiles.show_in_community; own-row update only). */
export async function setDiscoverable(on: boolean) {
  const t = await accessToken(), s = getSession(); if (!t || !s) throw new AuthError('signed_out');
  const r = await fetch(`${URL_}/rest/v1/profiles?id=eq.${encodeURIComponent(s.user.id)}`, {
    method: 'PATCH', headers: { apikey: ANON, authorization: 'Bearer ' + t, 'content-type': 'application/json', prefer: 'return=minimal' }, body: JSON.stringify({ show_in_community: on }),
  });
  if (!r.ok) throw new AuthError('failed');
  save({ ...getSession()!, profile: { ...(getSession()!.profile ?? ({} as Profile)), show_in_community: on } });
}
