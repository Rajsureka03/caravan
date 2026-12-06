/**
 * Mock data for local development, generated from supabase/seed.sql
 * (`EXPORT_MOCK=1 npm run db:test` rewrites mock-data.json). Event and post times are offsets from "now".
 * SAMPLE DATA: illustrative people, events and posts.
 */
import raw from './mock-data.json';
import type { CaravanEvent, Campus, FeedItem, Interest, Lens, MatchCandidate, Metro, Pod, Source, Topic, UserInterest, UserLens, ViewerContext, Preferences, LifeStage, LatLng } from './types';
import { haversineKm } from './filters';

type RawMember = {
  id: string; displayName: string; lifeStage: LifeStage; campusId: string | null; metroId: string; homeCountry: string | null; program: string | null;
  languages: string[]; bio: string | null; point: LatLng | null; verifiedCampus: boolean; trust: number;
  interests: { id: string; level: 1 | 2 | 3; visibility: UserInterest['visibility'] }[] | null; lenses: UserLens[] | null; prefs: Omit<Preferences, 'maxTransitMin'> | null;
};
const H = 3_600_000;

export const MOCK = {
  metros: raw.metros as Metro[],
  campuses: raw.campuses as Campus[],
  topics: raw.topics as Topic[],
  lenses: raw.lenses as unknown as Lens[],
  interests: raw.interests as Interest[],
  sources: raw.sources as Source[],
  pods: raw.pods as Pod[],
  members: raw.members as unknown as RawMember[],
  events(now = Date.now()): CaravanEvent[] {
    return (raw.events as any[]).map(({ startsInH, durationH, ...e }) => ({
      ...e, startsAt: new Date(now + startsInH * H).toISOString(), endsAt: durationH == null ? null : new Date(now + (startsInH + durationH) * H).toISOString(),
    })) as CaravanEvent[];
  },
  feed(now = Date.now()): FeedItem[] {
    return (raw.feed as any[]).map(({ ageH, ...f }) => ({ ...f, publishedAt: new Date(now - ageH * H).toISOString() })) as FeedItem[];
  },
};

export function mockViewer(memberId = MOCK.members[0]!.id): ViewerContext {
  const m = MOCK.members.find(x => x.id === memberId) ?? MOCK.members[0]!;
  const campus = MOCK.campuses.find(c => c.id === m.campusId), metro = MOCK.metros.find(x => x.id === m.metroId)!;
  return {
    id: m.id, lifeStage: m.lifeStage, metroId: m.metroId, campusId: m.campusId, verifiedCampus: m.verifiedCampus, languages: m.languages,
    point: m.point ?? campus?.center ?? metro.center,
    prefs: { topics: [], mutedTopics: [], radiusKm: 8, feedSort: 'relevance', podSizePref: 4, introStyle: 'event_anchored', ...(m.prefs ?? {}) },
    lenses: m.lenses ?? [], interests: (m.interests ?? []).map(i => ({ interestId: i.id, level: i.level, visibility: i.visibility })),
    sourceIds: MOCK.sources.filter(s => s.isDefault && (!s.metroId || s.metroId === m.metroId)).map(s => s.id), hiddenItemIds: [],
  };
}

/** What cv.match_candidates() would return for this viewer (respecting visibility + use_for_matching). */
export function mockCandidates(v: ViewerContext): MatchCandidate[] {
  return MOCK.members.filter(m => m.id !== v.id && m.metroId === v.metroId).map(m => ({
    userId: m.id, displayName: m.displayName, lifeStage: m.lifeStage, campusId: m.campusId, sameCampus: !!m.campusId && m.campusId === v.campusId,
    languages: m.languages,
    interests: (m.interests ?? []).filter(i => i.visibility === 'public' || (i.visibility === 'campus' && m.campusId === v.campusId && v.verifiedCampus && m.verifiedCampus)).map(i => ({ id: i.id, level: i.level })),
    lenses: (m.lenses ?? []).filter(l => l.useForMatching && l.visibility === 'public').map(l => l.lensId),
    distanceKm: m.point && v.point ? Math.round(haversineKm(m.point, v.point)) : null, trust: m.trust, mutualEvents: 0,
  }));
}
