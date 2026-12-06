import type { LifeStage, ViewerContext } from '@caravan/shared';
import { LIFE_STAGES } from '@caravan/shared';
import type { Catalog, Store } from './store';
import { HttpError } from './store';

/** Signed-in member, or a guest built from ?metro=&campus=&stage= so signed-out browsing still ranks sensibly. */
export async function viewerOrGuest(store: Store, url: URL, cat: Catalog): Promise<ViewerContext> {
  const v = await store.viewer();
  if (v) return v;
  const campus = cat.campuses.find(c => c.id === url.searchParams.get('campus'));
  const metro = cat.metros.find(m => m.id === (campus?.metroId ?? url.searchParams.get('metro'))) ?? cat.metros[0];
  if (!metro) throw new HttpError(503, 'no_metros');
  const st = url.searchParams.get('stage');
  const stage: LifeStage = (LIFE_STAGES as readonly string[]).includes(st ?? '') ? (st as LifeStage) : 'pre_arrival';
  return {
    id: null, lifeStage: stage, metroId: metro.id, campusId: campus?.id ?? null, verifiedCampus: false, languages: [],
    point: campus?.center ?? metro.center ?? null,
    prefs: { topics: [], mutedTopics: [], radiusKm: 10, feedSort: 'relevance', podSizePref: 4, introStyle: 'event_anchored' },
    lenses: [], interests: [],
    sourceIds: cat.sources.filter(s => s.isDefault && (!s.metroId || s.metroId === metro.id) && (!s.campusId || s.campusId === campus?.id)).map(s => s.id),
    hiddenItemIds: [],
  };
}

export async function requireViewer(store: Store): Promise<ViewerContext> {
  const v = await store.viewer();
  if (!v || !v.id) throw new HttpError(401, 'sign_in_required');
  return v;
}

export const labels = (cat: Catalog) => ({
  topicLabels: Object.fromEntries(cat.topics.map(t => [t.id, t.label])),
  lensLabels: Object.fromEntries(cat.lenses.map(l => [l.id, l.label])),
  sourceTrust: Object.fromEntries(cat.sources.map(s => [s.id, s.trust])),
  sourceNames: Object.fromEntries(cat.sources.map(s => [s.id, s.name])),
});
