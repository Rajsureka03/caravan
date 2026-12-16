'use client';
/**
 * Caravan's live Supabase, called as the signed-in member (Dec 14, 2026 feature migration). Plain REST, no SDK, the same
 * project and the same RPCs the main Caravan app uses, so listings, posts, connection requests, messages and event
 * registrations made here are the member's real ones. Every permission is enforced by the database (row-level security and
 * security-definer functions); nothing here widens access. Errors keep the database's own exception text as `code`
 * (not_signed_in, too_many_today, no_links …) so screens can say what went wrong in plain words.
 */
import { accessToken, authReady } from './auth';

const URL_ = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON || '';
export const sbReady = authReady;

export class SbError extends Error {
  constructor(public status: number, public code: string) { super(code === 'off' ? 'not switched on in this preview' : code === 'not_signed_in' ? 'sign in again' : code); }
}

async function headers(json = true, needAuth = false) {
  const h: Record<string, string> = { apikey: ANON };
  const t = await accessToken();
  if (t) h.authorization = 'Bearer ' + t;
  else if (needAuth) throw new SbError(401, 'not_signed_in');
  if (json) h['content-type'] = 'application/json';
  return h;
}

async function read<T>(r: Response): Promise<T> {
  const text = await r.text();
  const j = text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null;
  if (!r.ok) {
    const m = String((j && (j.message || j.error_description || j.error || j.msg)) || r.statusText || 'failed');
    throw new SbError(r.status, r.status === 401 ? 'not_signed_in' : m);
  }
  return j as T;
}

/** GET a table or view through PostgREST. `path` is e.g. "market_listings?status=eq.live&select=…". */
export async function select<T>(path: string, needAuth = false): Promise<T> {
  if (!sbReady) throw new SbError(503, 'off');
  return read<T>(await fetch(`${URL_}/rest/v1/${path}`, { headers: await headers(false, needAuth) }));
}

/** Calls a database function as the member. */
export async function rpc<T>(name: string, args: Record<string, unknown> = {}, needAuth = true): Promise<T> {
  if (!sbReady) throw new SbError(503, 'off');
  return read<T>(await fetch(`${URL_}/rest/v1/rpc/${name}`, { method: 'POST', headers: await headers(true, needAuth), body: JSON.stringify(args) }));
}

/** Insert (or upsert, ignoring duplicates) rows the member owns, e.g. their own event registrations. */
export async function insert(table: string, row: Record<string, unknown>, onConflict?: string) {
  if (!sbReady) throw new SbError(503, 'off');
  const h = await headers(true, true);
  h.prefer = 'return=minimal' + (onConflict ? ',resolution=ignore-duplicates' : '');
  await read(await fetch(`${URL_}/rest/v1/${table}${onConflict ? `?on_conflict=${onConflict}` : ''}`, { method: 'POST', headers: h, body: JSON.stringify(row) }));
}

/** Insert or replace a row the member owns (PostgREST upsert on `onConflict`), e.g. a saved Ask conversation. */
export async function upsert(table: string, row: Record<string, unknown>, onConflict: string) {
  if (!sbReady) throw new SbError(503, 'off');
  const h = await headers(true, true); h.prefer = 'return=minimal,resolution=merge-duplicates';
  await read(await fetch(`${URL_}/rest/v1/${table}?on_conflict=${onConflict}`, { method: 'POST', headers: h, body: JSON.stringify(row) }));
}

/** Updates rows the member owns (RLS: own row only), e.g. `profiles?id=eq.<their id>`. */
export async function update(path: string, patch: Record<string, unknown>) {
  if (!sbReady) throw new SbError(503, 'off');
  const h = await headers(true, true); h.prefer = 'return=minimal';
  await read(await fetch(`${URL_}/rest/v1/${path}`, { method: 'PATCH', headers: h, body: JSON.stringify(patch) }));
}

export async function remove(path: string) {
  if (!sbReady) throw new SbError(503, 'off');
  const h = await headers(false, true); h.prefer = 'return=minimal';
  await read(await fetch(`${URL_}/rest/v1/${path}`, { method: 'DELETE', headers: h }));
}

/** Uploads into the member's own folder of a public bucket (storage policy: first folder = their user id). */
export async function upload(bucket: 'market-media' | 'feed-media', path: string, blob: Blob) {
  if (!sbReady) throw new SbError(503, 'off');
  const h = await headers(false, true);
  h['content-type'] = blob.type || 'image/jpeg'; h['x-upsert'] = 'false';
  await read(await fetch(`${URL_}/storage/v1/object/${bucket}/${path}`, { method: 'POST', headers: h, body: blob }));
  return `${URL_}/storage/v1/object/public/${bucket}/${path}`;
}

/**
 * Private photos for Messages (Dec 16, 2026): bucket dm-photos, images only, 2 MB. 1:1 photos go under
 * <me>/<them>/…, group photos under g/<group>/<me>/… (storage policies check the folders). Returns the path, not a URL.
 */
export async function uploadPrivate(bucket: 'dm-photos', path: string, blob: Blob) {
  if (!sbReady) throw new SbError(503, 'off');
  const h = await headers(false, true);
  h['content-type'] = blob.type || 'image/jpeg'; h['x-upsert'] = 'false';
  await read(await fetch(`${URL_}/storage/v1/object/${bucket}/${path}`, { method: 'POST', headers: h, body: blob }));
  return path;
}

const signed = new Map<string, { url: string; until: number }>();
/** A short-lived link to a private photo the member is allowed to see (cached until 5 minutes before it expires). */
export async function signedUrl(bucket: 'dm-photos', path: string, seconds = 3600) {
  const k = bucket + '/' + path, hit = signed.get(k);
  if (hit && hit.until > Date.now()) return hit.url;
  if (!sbReady) throw new SbError(503, 'off');
  const j = await read<{ signedURL?: string }>(await fetch(`${URL_}/storage/v1/object/sign/${bucket}/${path}`, { method: 'POST', headers: await headers(true, true), body: JSON.stringify({ expiresIn: seconds }) }));
  if (!j?.signedURL) throw new SbError(404, 'not_found');
  const url = `${URL_}/storage/v1${j.signedURL.startsWith('/') ? '' : '/'}${j.signedURL}`;
  signed.set(k, { url, until: Date.now() + (seconds - 300) * 1000 });
  return url;
}

/** True when a database function isn't there yet (PostgREST 404 / PGRST202), e.g. before a migration is applied. */
export const missingFn = (e: unknown) => e instanceof SbError && e.status === 404;

/** Shrinks a photo to at most `max` px on its long side as JPEG before upload (phones send 12 MP originals). */
export async function shrinkPhoto(file: File, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(b => res(b ?? file), 'image/jpeg', 0.86));
}

/** "3h ago", "2d ago", or a date. */
export function ago(iso: string) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (!Number.isFinite(s)) return '';
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Plain-words messages for the database's exceptions. */
export function sayError(e: unknown, fallback = 'That didn’t work. Try again.') {
  const c = e instanceof SbError ? e.code : String((e as Error)?.message || '');
  if (/not_signed_in|JWT/i.test(c)) return 'Sign in again to do that.';
  if (/too_many/i.test(c)) return 'You’ve done that a lot today. Try again tomorrow.';
  if (/no_links/i.test(c)) return 'Links can’t be posted here.';
  if (/blocked/i.test(c)) return 'You can’t message this person.';
  if (/not_friends/i.test(c)) return 'You can message people once you’re connected.';
  if (/too_long/i.test(c)) return 'That’s too long. Shorten it and try again.';
  if (/bad_attachment|row-level security|Unauthorized|403/i.test(c)) return 'That photo couldn’t be sent. Photos go to your connections and groups you’re in.';
  if (/too_few/i.test(c)) return 'Pick at least two people for a group.';
  if (/too_many_members/i.test(c)) return 'Groups can have up to 32 people.';
  if (/not_member/i.test(c)) return 'You’re no longer in this group.';
  if (/bad_name/i.test(c)) return 'Give the group a name (up to 60 characters).';
  if (/photo_required|need_photo/i.test(c)) return 'Add at least one photo.';
  if (/off/.test(c)) return 'This isn’t switched on in this preview.';
  return fallback;
}
