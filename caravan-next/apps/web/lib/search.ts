'use client';
/**
 * Client for universal search (Dec 14, 2026): POST /api/search on the same site. The previous search's criteria and the
 * last few questions ride along so follow-ups ("only free ones") keep their filters; nothing else about the member is sent
 * except their sign-in token (people search runs as them) and their school id (for official school pages).
 */
import type { SearchResponse } from '@caravan/search/src/index';
import type { EventHit } from '@caravan/search/src/events';
import { accessToken, getSession } from './auth';

export type { SearchResponse };
export type { EventHit };
export type { PersonHit, PublicProfile, PeopleResult } from '@caravan/search/src/people';
export type { ImmigrationAnswer, GeneralAnswer } from '@caravan/search/src/ai';
export type { Source } from '@caravan/search/src/allowlist';

const BASE = (process.env.NEXT_PUBLIC_SEARCH_URL || '').replace(/\/$/, '');
/** The search service's address ('' when this build has none). */
export const SEARCH_BASE = BASE;

export class SearchError extends Error { constructor(public status: number, public code: string) { super(code); } }

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const h = new Headers(init.headers);
  const t = await accessToken();
  if (t) h.set('authorization', 'Bearer ' + t);
  if (init.body) h.set('content-type', 'application/json');
  const r = await fetch(BASE + path, { ...init, headers: h });
  const j = await r.json().catch(() => ({})) as { error?: string };
  if (!r.ok) throw new SearchError(r.status, j.error ?? 'error');
  return j as T;
}

export function universalSearch(q: string, prev: SearchResponse | null, history: string[], opts: { more?: boolean; signal?: AbortSignal } = {}) {
  const schoolId = getSession()?.profile?.school_unitid ?? undefined;
  return call<SearchResponse>('/api/search', {
    method: 'POST', signal: opts.signal,
    body: JSON.stringify({ q, context: prev?.criteria ?? null, history: history.slice(-3), schoolId, tzOffset: -new Date().getTimezoneOffset(), ...(opts.more ? { more: true } : {}) }),
  });
}

/**
 * The same search, with the written answer arriving as it's produced (Dec 16, 2026): POST /api/search/stream sends
 * `text` events (the answer so far) and one `done` with the same result as universalSearch. If streaming isn't there
 * (an older search service, or a proxy that buffers it), this quietly uses the plain request instead.
 */
export async function universalSearchStream(q: string, prev: SearchResponse | null, history: string[], opts: { signal?: AbortSignal; onText?: (soFar: string) => void } = {}): Promise<SearchResponse> {
  const schoolId = getSession()?.profile?.school_unitid ?? undefined;
  const h = new Headers({ 'content-type': 'application/json', accept: 'text/event-stream' });
  const t = await accessToken();
  if (t) h.set('authorization', 'Bearer ' + t);
  const body = JSON.stringify({ q, context: prev?.criteria ?? null, history: history.slice(-3), schoolId, tzOffset: -new Date().getTimezoneOffset() });
  const r = await fetch(BASE + '/api/search/stream', { method: 'POST', headers: h, body, signal: opts.signal });
  if (r.status === 404 || !r.body || !(r.headers.get('content-type') || '').includes('text/event-stream')) {
    if (r.ok || r.status === 404) return universalSearch(q, prev, history, { signal: opts.signal });
    const j = await r.json().catch(() => ({})) as { error?: string };
    throw new SearchError(r.status, j.error ?? 'error');
  }
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let i: number;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      const ev = /^event: (.+)$/m.exec(block)?.[1], raw = /^data: (.*)$/m.exec(block)?.[1];
      if (!ev || raw === undefined) continue;
      let data: unknown; try { data = JSON.parse(raw); } catch { continue; }
      if (ev === 'text') opts.onText?.(String((data as { t?: unknown }).t ?? ''));
      else if (ev === 'done') { reader.cancel().catch(() => {}); return data as SearchResponse; }
      else if (ev === 'error') { const d = data as { status?: number; error?: string }; throw new SearchError(d.status ?? 500, d.error ?? 'error'); }
    }
  }
  throw new SearchError(502, 'stream_ended');
}

export function listEvents(q = '', free = false, signal?: AbortSignal) {
  const p = new URLSearchParams();
  if (q) p.set('q', q);
  if (free) p.set('free', '1');
  const sid = getSession()?.profile?.school_unitid; if (sid) p.set('school', String(sid));
  p.set('tz', String(-new Date().getTimezoneOffset()));
  return call<{ exact: EventHit[]; total: number; checkedAt: string; filters: string[] }>('/api/events?' + p.toString(), { signal });
}
