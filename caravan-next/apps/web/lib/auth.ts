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
/** `shared`: the session is the main Caravan app's (same site, same account), read from and written back to its storage. */
export interface Session { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email?: string }; profile?: Profile | null; shared?: boolean; meta?: UserMeta }
/** The member's Supabase Auth user_metadata (auth.users.raw_user_meta_data), as far as Caravan reads it. */
export interface UserMeta {
  full_name?: string; first_name?: string; last_name?: string | null; university?: string; school?: string | null; academic_year?: string; graduation_year?: string;
  home_country?: string; country?: string; [k: string]: unknown;
}

/**
 * One sign-in for both apps (Dec 15, 2026): the main Caravan app keeps its Supabase session under MAIN_KEY on this same
 * site. When /next has no session of its own it uses that one, and writes refreshed tokens back there so the two apps
 * stay on one token chain (a stale copy would sign the other app out on its next refresh).
 */
const MAIN_KEY = 'sb-javznbuiujiywzavssiw-auth-token';
function readMain(): Session | null {
  try {
    const raw = JSON.parse(localStorage.getItem(MAIN_KEY) || 'null');
    const j = raw?.currentSession ?? raw;   // older supabase-js kept it under currentSession
    if (!j?.access_token || !j?.refresh_token || !j?.user?.id) return null;
    return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at ?? Math.floor(Date.now() / 1000) + 60, user: { id: j.user.id, email: j.user.email }, shared: true };
  } catch { return null; }
}
function writeMain(s: Session) {
  try {
    const raw = JSON.parse(localStorage.getItem(MAIN_KEY) || 'null') ?? {};
    const old = raw.currentSession ? raw.currentSession : raw;
    const next = { ...old, access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at, expires_in: Math.max(0, s.expires_at - Math.floor(Date.now() / 1000)) };
    localStorage.setItem(MAIN_KEY, JSON.stringify(raw.currentSession ? { ...raw, currentSession: next, expiresAt: s.expires_at } : next));
  } catch { /* private mode */ }
}

let cur: Session | null = null, loaded = false;
const subs = new Set<() => void>();
function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s?.access_token && s?.refresh_token && s?.user?.id) cur = s; } catch { /* ignore */ }
  if (!cur) cur = readMain();
  // Signing in or out of the main app in another tab: follow it while /next has no session of its own.
  window.addEventListener('storage', e => {
    if (e.key !== MAIN_KEY || (cur && !cur.shared)) return;
    const m = readMain();
    if (m?.refresh_token === cur?.refresh_token) return;
    const prev = cur;
    cur = m ? { ...m, profile: m.user.id === cur?.user.id ? cur?.profile : undefined } : null; left(prev, cur); subs.forEach(f => f());
  });
}

/** Fired on window when a member's session ends (signed out, expired, or another member signs in on this browser). */
export const SIGNED_OUT_EVENT = 'caravan:signed-out';
/**
 * Dec 17, 2026: what belongs to the member who was signed in and must not be left for the next person on this browser:
 * the Ask Caravan conversations, a question waiting to be handed over, the "where I am now" city, and the member's
 * on-device activity (caravan_v3_state). Device preferences (splash, theme, campus scope, rail) stay. Modules holding
 * copies in memory listen for SIGNED_OUT_EVENT and empty them.
 */
const MEMBER_KEYS = { local: ['caravan_v3_state'], session: ['caravan_community_chat_v1', 'caravan_ask_handoff_v1', 'caravan-next.where-now'] };
function left(prev: Session | null, next: Session | null) {
  if (!prev || (next && next.user.id === prev.user.id) || typeof window === 'undefined') return;
  try { MEMBER_KEYS.local.forEach(k => localStorage.removeItem(k)); MEMBER_KEYS.session.forEach(k => { sessionStorage.removeItem(k); localStorage.removeItem(k); }); } catch { /* blocked */ }
  window.dispatchEvent(new CustomEvent(SIGNED_OUT_EVENT));
}
function save(s: Session | null) {
  const wasShared = cur?.shared, prev = cur;
  cur = s;
  try {
    if (s?.shared) { const { profile: _p, ...rest } = s; void _p; writeMain(rest as Session); }
    else if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else { localStorage.removeItem(KEY); if (wasShared) localStorage.removeItem(MAIN_KEY); }
  } catch { /* private mode */ }
  left(prev, s);
  subs.forEach(f => f());
}
export function getSession() { load(); return cur; }
export function useSession(): Session | null {
  return useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, getSession, () => null);
}

export class AuthError extends Error { constructor(public code: string) { super(code); } }

/** What Supabase Auth (GoTrue) sends back, as far as Caravan reads it: a token grant, a sign-up, an error, or a user. */
interface AuthUser { id: string; email?: string; identities?: unknown[]; user_metadata?: UserMeta }
interface AuthJson extends Partial<AuthUser> {
  access_token?: string; refresh_token?: string; expires_at?: number; expires_in?: number; user?: AuthUser;
  error_code?: string; error?: string; msg?: string; code?: string | number; error_description?: string; message?: string;
}

async function tokenCall(grant: 'password' | 'refresh_token', body: Record<string, string>) {
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: ANON, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})) as AuthJson;
  if (!r.ok) {
    const m = String(j.error_code || j.error || j.msg || '');
    throw new AuthError(/invalid_credentials|invalid_grant|Invalid login|refresh_token_(already_used|not_found)|Invalid Refresh Token/i.test(m + j.msg) ? 'invalid' : /not_confirmed|Email not confirmed/i.test(m + j.msg) ? 'unconfirmed' : r.status === 429 ? 'busy' : 'failed');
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
  void fillCityFromSignUp(s);
  return s;
}

/* ---- Sign-up, Google, confirm-email links and password reset (Dec 14, 2026: /next/signup and /next/signin).
   Same Supabase accounts and the same sign-up details the main app sends, so the database trigger (handle_new_user)
   fills the member's profile the same way. Nothing here is stored except the session, as above. ---- */

/** The main Caravan app: password resets finish there (it has the "set a new password" screen). */
export const MAIN_APP = 'https://caravan.rajsureka03.workers.dev';

export interface SignUpInput {
  email: string; password: string; firstName: string; lastName: string; city: string;
  /** Not asked at sign-up since Dec 17, 2026 (Settings › Profile); kept optional for older callers. */
  country?: string; school?: { unitid: number; name: string } | null;
}
const authHeaders = { apikey: ANON, 'content-type': 'application/json' };
const sayCode = (j: AuthJson, status: number) => {
  const m = `${j.error_code || ''} ${j.code || ''} ${j.msg || ''} ${j.error_description || ''} ${j.message || ''}`;
  return /already|exists|registered/i.test(m) ? 'exists' : /weak_password|password/i.test(m) ? 'weak' : /invalid.*email|email_address_invalid/i.test(m) ? 'bad_email'
    : /signup_disabled/i.test(m) ? 'closed' : status === 429 || /rate/i.test(m) ? 'busy' : 'failed';
};

/** Creates the account. 'confirm' = Supabase sent a confirmation link (the member opens it, then is signed in here). */
export async function signUp(i: SignUpInput, back: string): Promise<'signed_in' | 'confirm'> {
  if (!authReady) throw new AuthError('off');
  const first = i.firstName.trim().slice(0, 100), last = i.lastName.trim().slice(0, 100);
  const r = await fetch(`${URL_}/auth/v1/signup?redirect_to=${encodeURIComponent(back)}`, {
    method: 'POST', headers: authHeaders,
    body: JSON.stringify({ email: i.email.trim(), password: i.password, data: {
      first_name: first, last_name: last || null, full_name: [first, last].filter(Boolean).join(' '), country: i.country || null,
      school: i.school?.name ?? null, school_unitid: i.school ? String(i.school.unitid) : null, current_city: i.city.trim().slice(0, 100) || null, caravan_new: true,
    } }),
  });
  const j = await r.json().catch(() => ({})) as AuthJson;
  if (!r.ok) throw new AuthError(sayCode(j, r.status));
  const user = j.user ?? j;
  if (Array.isArray(user?.identities) && user.identities.length === 0) throw new AuthError('exists');   // Supabase hides existing emails this way
  if (!j.access_token) return 'confirm';
  await adopt(j);
  return 'signed_in';
}

/** Sends the password-reset email; the link opens the main app's "set a new password" screen. */
export async function sendReset(email: string) {
  if (!authReady) throw new AuthError('off');
  const r = await fetch(`${URL_}/auth/v1/recover?redirect_to=${encodeURIComponent(MAIN_APP + '/')}`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ email: email.trim() }) });
  if (!r.ok) throw new AuthError(sayCode(await r.json().catch(() => ({})), r.status));
}

/** Google's account picker answer (an ID token) exchanged for a Caravan session; `nonce` is the unhashed one. */
export async function signInWithGoogle(idToken: string, nonce: string) {
  if (!authReady) throw new AuthError('off');
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=id_token`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ provider: 'google', id_token: idToken, nonce }) });
  const j = await r.json().catch(() => ({})) as AuthJson;
  if (!r.ok) throw new AuthError(sayCode(j, r.status));
  return adopt(j);
}

/** The address Supabase sends Facebook sign-in through; it comes back to `back` with the session in the URL. */
export const providerUrl = (provider: 'facebook', back: string) => `${URL_}/auth/v1/authorize?provider=${provider}&redirect_to=${encodeURIComponent(back)}`;

/**
 * Back from a confirmation email or a Facebook sign-in: Supabase puts the session (or an error) in the address.
 * Signs the member in, then removes the tokens from the address bar. null = nothing to finish.
 */
export async function finishFromUrl(): Promise<{ ok: true; type: string } | { ok: false; message: string } | null> {
  if (typeof window === 'undefined') return null;
  const h = new URLSearchParams(location.hash.replace(/^#/, '')), q = new URLSearchParams(location.search);
  const err = h.get('error_description') || q.get('error_description');
  const clean = () => history.replaceState(null, '', location.pathname + location.search.replace(/([?&])(error|error_code|error_description)=[^&]*/g, '$1').replace(/[?&]+$/, ''));
  if (err) { clean(); return { ok: false, message: err.replace(/\+/g, ' ') }; }
  const at = h.get('access_token'), rt = h.get('refresh_token');
  if (!at || !rt) return null;
  clean();
  try {
    const r = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: ANON, authorization: 'Bearer ' + at } });
    if (!r.ok) throw new Error('user');
    const user = await r.json();
    await adopt({ access_token: at, refresh_token: rt, expires_at: Number(h.get('expires_at')) || undefined, expires_in: Number(h.get('expires_in')) || 3600, user });
    return { ok: true, type: h.get('type') || 'signin' };
  } catch { return { ok: false, message: 'That link has expired or was already used.' }; }
}

async function adopt(j: AuthJson) {
  const s: Session = { access_token: j.access_token as string, refresh_token: j.refresh_token as string, expires_at: j.expires_at ?? Math.floor(Date.now() / 1000) + (j.expires_in ?? 3600), user: { id: j.user?.id as string, email: j.user?.email } };
  s.profile = await loadProfile(s).catch(() => null);
  save(s);
  void fillCityFromSignUp(s, j.user?.user_metadata);
  return s;
}

/** The sign-up trigger doesn't copy the US city, so the first sign-in puts it on the member's own profile (own-row update). */
async function fillCityFromSignUp(s: Session, meta?: UserMeta) {
  try {
    const city = meta?.current_city ?? (await (await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: ANON, authorization: 'Bearer ' + s.access_token } })).json())?.user_metadata?.current_city;
    if (!city || !s.profile || s.profile.current_city) return;
    const r = await fetch(`${URL_}/rest/v1/profiles?id=eq.${encodeURIComponent(s.user.id)}`, {
      method: 'PATCH', headers: { apikey: ANON, authorization: 'Bearer ' + s.access_token, 'content-type': 'application/json', prefer: 'return=minimal' }, body: JSON.stringify({ current_city: String(city).slice(0, 100) }),
    });
    if (r.ok && getSession()?.user.id === s.user.id) save({ ...getSession()!, profile: { ...s.profile, current_city: String(city) } });
  } catch { /* the member can add it later */ }
}

/**
 * Signs out on this device at once (the UI updates immediately), then ends the session on Supabase.
 * Resolves `{ server: false }` when Supabase couldn't be reached or refused, so the page can say so.
 */
export async function signOut(): Promise<{ server: boolean }> {
  const s = getSession(); save(null);
  if (!s) return { server: true };
  try {
    const r = await fetch(`${URL_}/auth/v1/logout`, { method: 'POST', headers: { apikey: ANON, authorization: 'Bearer ' + s.access_token } });
    return { server: r.ok || r.status === 401 || r.status === 403 }; // an already-ended session is still signed out
  } catch { return { server: false }; }
}

let refreshing: Promise<Session | null> | null = null;
/** A valid access token, refreshed a minute before it expires; null when signed out or the refresh fails. */
export async function accessToken(): Promise<string | null> {
  let s = getSession(); if (!s) return null;
  // Shared with the main app: it may have refreshed since; use its newer tokens rather than our older copy.
  if (s.shared) { const m = readMain(); if (m && m.user.id === s.user.id && m.refresh_token !== s.refresh_token) { cur = s = { ...m, profile: s.profile, meta: s.meta }; } }
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  const was = s;
  refreshing ??= tokenCall('refresh_token', { refresh_token: was.refresh_token })
    .then(n => { n.profile = was.profile; n.meta = was.meta; if (was.shared) n.shared = true; save(n); return n; })
    .catch(e => {
      // Dec 15, 2026: a shared session whose refresh lost a race with the main app (it rotated the token first) is not signed
      // out: the main app's newer tokens are adopted, whatever the error. Only a dead token chain signs the member out.
      const m = was.shared ? readMain() : null;
      if (m && m.user.id === was.user.id && m.refresh_token !== was.refresh_token) { const n = { ...m, profile: was.profile, meta: was.meta }; save(n); return n; }
      if (e instanceof AuthError && e.code === 'invalid') save(null);
      return null;
    })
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

/** Name, School and Country of origin on the member's own profiles row (Dec 17, 2026, Raj): Settings › Profile writes
 *  them here as well as to user_metadata, so the real record (what other members and the main app read) is the source.
 *  A changed school clears school_unitid, which named the old one. Returns false when the member has no profiles row. */
export async function saveProfileIdentity(i: { first_name: string; last_name: string | null; school: string | null; country: string | null; schoolChanged: boolean }) {
  const t = await accessToken(), s = getSession(); if (!t || !s) throw new AuthError('signed_out');
  const body: Record<string, string | null> = { first_name: i.first_name.slice(0, 100), last_name: i.last_name?.slice(0, 100) || null, school: i.school?.slice(0, 200) || null, country: i.country?.slice(0, 100) || null };
  if (i.schoolChanged) body.school_unitid = null;
  const r = await fetch(`${URL_}/rest/v1/profiles?id=eq.${encodeURIComponent(s.user.id)}`, {
    method: 'PATCH', headers: { apikey: ANON, authorization: 'Bearer ' + t, 'content-type': 'application/json', prefer: 'return=representation' }, body: JSON.stringify(body),
  });
  if (!r.ok) throw new AuthError(r.status === 401 ? 'signed_out' : r.status === 429 ? 'busy' : 'failed');
  const rows = await r.json().catch(() => []) as unknown[];
  const cur = getSession();
  if (cur?.user.id === s.user.id && cur.profile) save({ ...cur, profile: { ...cur.profile, first_name: body.first_name ?? null, school: body.school ?? null, country: body.country ?? null, ...(i.schoolChanged ? { school_unitid: null } : {}) } });
  return Array.isArray(rows) && rows.length > 0;
}

/* ---- Profile settings (Dec 15, 2026): the member's own auth user_metadata. Same calls as supabase.auth.getUser() /
   supabase.auth.updateUser({ data }) in supabase-js (GET / PUT /auth/v1/user); this app talks to Supabase without the SDK. ---- */

/** Reads the signed-in member's user_metadata from Supabase Auth and keeps it on the session (null = signed out). */
export async function getUserMeta(): Promise<UserMeta | null> {
  const t = await accessToken(), s = getSession(); if (!t || !s) return null;
  const r = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: ANON, authorization: 'Bearer ' + t } });
  if (!r.ok) throw new AuthError(r.status === 401 ? 'signed_out' : 'failed');
  const meta = ((await r.json()) as { user_metadata?: UserMeta }).user_metadata ?? {};
  if (getSession()?.user.id === s.user.id) save({ ...getSession()!, meta });
  return meta;
}

/** Merges `data` into the member's user_metadata (Supabase keeps the other keys) and updates the session at once. */
/** When the signed-in member's account was created (ISO time from Supabase Auth), or null if it can't be read. Kept per
 *  member on this device after the first read, since it never changes (Dec 18, 2026: the Welcome back orb for new members). */
export async function accountCreatedAt(): Promise<string | null> {
  const s = getSession(); if (!s) return null;
  const KEY_J = 'caravan-next.joined';
  try { const m = JSON.parse(localStorage.getItem(KEY_J) || '{}') as Record<string, string>; if (m[s.user.id]) return m[s.user.id]!; } catch { /* blocked */ }
  try {
    const t = await accessToken(); if (!t) return null;
    const r = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: ANON, authorization: 'Bearer ' + t } });
    if (!r.ok) return null;
    const at = ((await r.json()) as { id?: string; created_at?: string }).created_at;
    if (!at || getSession()?.user.id !== s.user.id) return at ?? null;
    try { const m = JSON.parse(localStorage.getItem(KEY_J) || '{}') as Record<string, string>; m[s.user.id] = at; localStorage.setItem(KEY_J, JSON.stringify(m)); } catch { /* blocked */ }
    return at;
  } catch { return null; }
}

export async function updateUserMeta(data: Partial<UserMeta>): Promise<UserMeta> {
  const t = await accessToken(), s = getSession(); if (!t || !s) throw new AuthError('signed_out');
  const r = await fetch(`${URL_}/auth/v1/user`, { method: 'PUT', headers: { apikey: ANON, authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: JSON.stringify({ data }) });
  const j = await r.json().catch(() => ({})) as AuthJson;
  if (!r.ok) throw new AuthError(r.status === 401 ? 'signed_out' : r.status === 429 ? 'busy' : 'failed');
  const meta = (j.user_metadata ?? j.user?.user_metadata ?? { ...(getSession()?.meta ?? {}), ...data }) as UserMeta;
  if (getSession()?.user.id === s.user.id) save({ ...getSession()!, meta });
  return meta;
}

/** The name to greet the member by: the first word of their saved full name, else their profile's first name. */
export function firstName(s: Session | null): string | null {
  // Supabase user_metadata first (first_name, else the first word of full_name or name), then the profiles row.
  const str = (v: unknown) => typeof v === 'string' ? v.trim() : '';
  const word = (v: unknown) => str(v).split(/\s+/)[0] || '';
  return str(s?.meta?.first_name) || word(s?.meta?.full_name) || word(s?.meta?.name) || str(s?.profile?.first_name) || null;
}
