'use client';
/**
 * Dec 19, 2026: Caravan team posts written by the feed curator (Supabase public.curated_posts).
 * Members read published posts through curated_published (anon allowed). The Caravan owner (server check market_is_owner)
 * also reads the drafts (curated_drafts) and publishes or rejects them (curated_review). Every permission is enforced by
 * the database; nothing here widens access.
 *
 * Local preview only: NEXT_PUBLIC_CURATED_FIXTURE=<url of a JSON file> loads {owner, rows} from that file instead of
 * Supabase, and Publish / Reject change only that in-memory copy. It is never set in a deployed build.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { rpc, sbReady } from './sb';
import { isHub, type HubId } from './hubs';

export interface CuratedRow {
  id: string; category: string; city_scope: string[]; title: string; body: string;
  image_url: string | null; image_alt: string | null; image_credit: string | null; image_credit_url: string | null;
  source_url: string | null; source_name: string | null; post_type?: 'source' | 'evergreen'; disclaimer: string | null; status?: string; reviewed_at?: string | null; created_at?: string;
}
interface Snap { published: CuratedRow[]; drafts: CuratedRow[]; owner: boolean; loaded: boolean }

const FIXTURE = process.env.NEXT_PUBLIC_CURATED_FIXTURE || '';
let snap: Snap = { published: [], drafts: [], owner: false, loaded: false };
let loading: Promise<void> | null = null, at = 0;
const subs = new Set<() => void>();
const set = (s: Partial<Snap>) => { snap = { ...snap, ...s }; subs.forEach(f => f()); };

export const CATEGORY_LABEL: Record<string, string> = { visa_work: 'Visa & work', arrival: 'Arrival', housing: 'Housing', money: 'Money', campus_life: 'Campus life', events: 'Events', safety: 'Safety' };
/** The hubs a row belongs to; "all" means every hub. */
export const rowHubs = (r: CuratedRow): HubId[] | 'all' => (r.city_scope || ['all']).includes('all') ? 'all' : r.city_scope.filter(isHub);
/** Commons descriptions sometimes carry "Description: … Source: …" boilerplate; keep the description only. */
export const cleanAlt = (a: string | null) => (String(a || '').replace(/^Description:\s*/i, '').split(/\s+Source:\s/)[0] ?? '').replace(/\ben:/g, '').slice(0, 160);

async function load(force = false) {
  if (loading || (!force && snap.loaded && Date.now() - at < 10 * 60e3)) return loading ?? undefined;
  loading = (async () => {
    try {
      if (FIXTURE) {
        const j = await (await fetch(FIXTURE)).json() as { owner: boolean; rows: CuratedRow[] };
        set({ owner: !!j.owner, published: j.rows.filter(r => r.status === 'published'), drafts: j.owner ? j.rows.filter(r => r.status === 'draft') : [] });
      } else if (sbReady) {
        const published = await rpc<CuratedRow[]>('curated_published', { p_city: null }, false).catch(() => [] as CuratedRow[]);
        let owner = false, drafts: CuratedRow[] = [];
        try { owner = (await rpc<boolean>('market_is_owner')) === true; } catch { owner = false; }   // signed out → not the owner
        if (owner) drafts = (await rpc<CuratedRow[]>('curated_drafts').catch(() => [] as CuratedRow[])).filter(r => r.status === 'draft');
        set({ published: published || [], owner, drafts });
      }
    } finally { at = Date.now(); set({ loaded: true }); loading = null; }
  })();
  return loading;
}

/** Publish or reject one draft. Throws when the database refuses (not the owner, or the row is gone). */
export async function reviewCurated(id: string, status: 'published' | 'rejected') {
  const row = snap.drafts.find(r => r.id === id); if (!row) return;
  if (!FIXTURE) { const ok = await rpc<boolean>('curated_review', { p_id: id, p_status: status }); if (ok !== true) throw new Error('not saved'); }
  const drafts = snap.drafts.filter(r => r.id !== id);
  set(status === 'published' ? { drafts, published: [{ ...row, status, reviewed_at: new Date().toISOString() }, ...snap.published] } : { drafts });
}

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const empty: Snap = { published: [], drafts: [], owner: false, loaded: false };
export function useCurated(): Snap {
  const s = useSyncExternalStore(subscribe, () => snap, () => empty);
  useEffect(() => { void load(); }, []);
  return s;
}
