import type { Facets, FeedSort, LatLng, LifeStage, Topic } from './types';
import { LIFE_STAGES } from './types';

const SORTS: FeedSort[] = ['relevance', 'nearby', 'recent', 'trusted'];
const ID = /^[a-z0-9_:-]{2,48}$/;

export const emptyFacets = (): Facets => ({ topics: [], lenses: [], stages: [], kinds: [], sort: 'relevance' });

const list = (v: string | null | undefined, max = 12) =>
  [...new Set(String(v ?? '').split(',').map(s => s.trim().toLowerCase()).filter(s => ID.test(s)))].slice(0, max);

/** URLSearchParams -> Facets. Shared by the Next.js pages (URL is the source of truth) and the Worker. */
export function parseFacets(sp: URLSearchParams): Facets {
  const f = emptyFacets();
  f.topics = list(sp.get('topics'));
  f.lenses = list(sp.get('lenses'));
  f.stages = list(sp.get('stages')).filter((s): s is LifeStage => (LIFE_STAGES as readonly string[]).includes(s));
  f.kinds = list(sp.get('kinds'));
  const sort = sp.get('sort'); if (sort && (SORTS as string[]).includes(sort)) f.sort = sort as FeedSort;
  const r = Number(sp.get('radius')); if (Number.isFinite(r) && r > 0) f.radiusKm = Math.min(200, Math.max(0.5, r));
  const near = sp.get('near'); if (near === 'me' || near === 'campus' || near === 'metro') f.near = near;
  const t = Number(sp.get('transit')); if (Number.isFinite(t) && t > 0) f.maxTransitMin = Math.min(180, t);
  if (sp.get('free') === '1') f.freeOnly = true;
  const from = sp.get('from'), to = sp.get('to');
  if (from && !Number.isNaN(Date.parse(from))) f.from = new Date(from).toISOString();
  if (to && !Number.isNaN(Date.parse(to))) f.to = new Date(to).toISOString();
  const q = sp.get('q'); if (q) f.q = q.slice(0, 80);
  return f;
}

export function serializeFacets(f: Partial<Facets>): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.topics?.length) sp.set('topics', f.topics.join(','));
  if (f.lenses?.length) sp.set('lenses', f.lenses.join(','));
  if (f.stages?.length) sp.set('stages', f.stages.join(','));
  if (f.kinds?.length) sp.set('kinds', f.kinds.join(','));
  if (f.sort && f.sort !== 'relevance') sp.set('sort', f.sort);
  if (f.radiusKm) sp.set('radius', String(f.radiusKm));
  if (f.near) sp.set('near', f.near);
  if (f.maxTransitMin) sp.set('transit', String(f.maxTransitMin));
  if (f.freeOnly) sp.set('free', '1');
  if (f.from) sp.set('from', f.from);
  if (f.to) sp.set('to', f.to);
  if (f.q) sp.set('q', f.q);
  return sp;
}

/** Toggle one value inside a list facet, returning new facets (for chip clicks). */
export function toggleFacet<K extends 'topics' | 'lenses' | 'stages' | 'kinds'>(f: Facets, key: K, value: Facets[K][number]): Facets {
  const cur = f[key] as string[];
  const next = cur.includes(value as string) ? cur.filter(v => v !== value) : [...cur, value as string];
  return { ...f, [key]: next };
}

/** Topic + all its descendants ("immigration" matches h1b, opt, stem_opt...). */
export function expandTopics(ids: string[], catalog: Topic[]): string[] {
  const kids = new Map<string, string[]>();
  for (const t of catalog) if (t.parentId) kids.set(t.parentId, [...(kids.get(t.parentId) ?? []), t.id]);
  const out = new Set<string>(); const stack = [...ids];
  while (stack.length) { const id = stack.pop()!; if (out.has(id)) continue; out.add(id); stack.push(...(kids.get(id) ?? [])); }
  return [...out];
}

/** One step up the tree for each topic that has a parent ("h1b" -> "immigration"). Used by the cold-start ladder. */
export function broadenTopics(ids: string[], catalog: Topic[]): string[] {
  const parent = new Map(catalog.map(t => [t.id, t.parentId ?? null]));
  return [...new Set(ids.map(id => parent.get(id) ?? id))];
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371, rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
