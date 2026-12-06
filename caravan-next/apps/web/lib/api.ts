import type { CaravanEvent, FeedItem, Interest, Lens, ListResponse, MatchResult, Metro, Campus, OnboardingInput, Pod, Source, Topic, Visibility, FieldVisibility } from '@caravan/shared';

const BASE = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '') || '/api';
/** NEXT_PUBLIC_API_URL=inline: the Worker runs in the browser over seed data (static preview builds; state lasts for the visit). */
const INLINE = BASE === 'inline';
let inline: Promise<{ fetch: (r: Request) => Promise<Response>; as: (id: string) => void }> | null = null;
function inlineApi() {
  return (inline ??= Promise.all([import('@caravan/worker/src/index'), import('@caravan/worker/src/mockStore')]).then(([w, m]) => {
    const saved = (() => { try { return sessionStorage.getItem('cv-preview-as') ?? ''; } catch { return ''; } })();
    let store = new m.MockStore(saved);
    return { fetch: (r: Request) => w.handle(r, { MOCK: '1' }, undefined, store), as: (id: string) => { store = new m.MockStore(id); try { sessionStorage.setItem('cv-preview-as', id); } catch { /* private mode */ } } };
  }));
}
/** Preview only: switch which sample member is signed in. */
export const previewAs = async (id: string) => { if (INLINE) (await inlineApi()).as(id); };
export const isPreview = INLINE;

export interface Catalog { topics: Topic[]; lenses: Lens[]; interests: Interest[]; sources: Source[]; metros: Metro[]; campuses: Campus[] }
export interface Privacy {
  fieldVisibility: FieldVisibility; discoverable: boolean; homePrecision: 'exact' | 'neighborhood' | 'campus' | 'metro';
  lenses: { lensId: string; visibility: Visibility; useForFeed: boolean; useForMatching: boolean }[];
  interests: { interestId: string; visibility: Visibility }[];
}
export interface Matches { matches: MatchResult[]; pods: { existing: Pod[]; proposed: { interestId: string; label: string; memberIds: string[] }[] } }

export class ApiError extends Error { constructor(public status: number, public code: string) { super(code); } }

/** Supabase access token, when signed in (set by your auth layer; mock mode doesn't need one). */
let token: string | null = null;
export const setToken = (t: string | null) => { token = t; };

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const h = new Headers(init.headers);
  if (token) h.set('authorization', 'Bearer ' + token);
  if (init.body) h.set('content-type', 'application/json');
  const r = INLINE ? await (await inlineApi()).fetch(new Request('http://inline' + path, { ...init, headers: h }))
                   : await fetch(BASE + path, { ...init, headers: h });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, (j as { error?: string }).error ?? 'error');
  return j as T;
}

export const api = {
  catalog: () => call<Catalog>('/v1/catalog'),
  events: (qs: string) => call<ListResponse<CaravanEvent>>('/v1/events' + (qs ? '?' + qs : '')),
  feed: (qs: string) => call<ListResponse<FeedItem>>('/v1/feed' + (qs ? '?' + qs : '')),
  matches: () => call<Matches>('/v1/matches'),
  onboard: (b: OnboardingInput) => call<{ ok: true }>('/v1/onboarding', { method: 'POST', body: JSON.stringify(b) }),
  privacy: () => call<Privacy>('/v1/me/privacy'),
  setPrivacy: (b: Partial<Privacy>) => call<Privacy>('/v1/me/privacy', { method: 'PATCH', body: JSON.stringify(b) }),
  sources: () => call<{ sources: (Source & { enabled: boolean })[] }>('/v1/sources'),
  setSource: (id: string, enabled: boolean) => call<{ ok: true }>('/v1/sources/' + encodeURIComponent(id), { method: 'POST', body: JSON.stringify({ enabled }) }),
  interact: (itemType: 'feed' | 'event', itemId: string, kind: 'save' | 'hide' | 'rsvp' | 'report') =>
    call<{ ok: true }>('/v1/interactions', { method: 'POST', body: JSON.stringify({ itemType, itemId, kind }) }),
};
