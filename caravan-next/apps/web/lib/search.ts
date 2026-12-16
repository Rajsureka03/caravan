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

export function listEvents(q = '', free = false, signal?: AbortSignal) {
  const p = new URLSearchParams();
  if (q) p.set('q', q);
  if (free) p.set('free', '1');
  const sid = getSession()?.profile?.school_unitid; if (sid) p.set('school', String(sid));
  p.set('tz', String(-new Date().getTimezoneOffset()));
  return call<{ exact: EventHit[]; total: number; checkedAt: string; filters: string[] }>('/api/events?' + p.toString(), { signal });
}
