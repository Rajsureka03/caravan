import type { CaravanEvent, FeedItem, OnboardingInput, ViewerContext } from '@caravan/shared';
import { haversineKm } from '@caravan/shared';
import { MOCK, mockCandidates, mockViewer } from '@caravan/shared/mock';
import type { Catalog, EventQuery, FeedQuery, PrivacySettings, Store } from './store';

/**
 * In-memory store over the seed data. Mirrors the SQL semantics closely enough for local UI work and route tests:
 * audience rules, metro scoping, topic/lens overlap, radius. `memberId` picks which sample member is "signed in"
 * (header x-mock-member, e.g. ...0003 for Lucía, a pre-arrival student).
 */
export class MockStore implements Store {
  private v: ViewerContext | null;
  private privacy: PrivacySettings;
  constructor(memberId: string | null, private now = Date.now()) {
    this.v = memberId === null ? null : mockViewer(memberId || undefined);
    this.privacy = {
      fieldVisibility: { home_country: 'public', home_region: 'connections', program: 'campus', languages: 'public', bio: 'public', campus_id: 'public', arrival_term: 'public', pronouns: 'public' },
      discoverable: true, homePrecision: 'neighborhood',
      lenses: (this.v?.lenses ?? []).map(l => ({ lensId: l.lensId, visibility: l.visibility, useForFeed: l.useForFeed, useForMatching: l.useForMatching })),
      interests: (this.v?.interests ?? []).map(i => ({ interestId: i.interestId, visibility: i.visibility })),
    };
  }
  async catalog(): Promise<Catalog> {
    return { topics: MOCK.topics, lenses: MOCK.lenses, interests: MOCK.interests, sources: MOCK.sources, metros: MOCK.metros, campuses: MOCK.campuses };
  }
  async viewer() { return this.v; }
  private canSee(audience: string, campusId?: string | null) {
    return audience === 'public' || (audience === 'campus' && !!this.v?.verifiedCampus && campusId === this.v.campusId);
  }
  async events(q: EventQuery): Promise<CaravanEvent[]> {
    return MOCK.events(this.now).filter(e => this.canSee(e.audience, e.campusId) && e.metroId === q.metroId
      && Date.parse(e.startsAt) >= q.from.getTime() && Date.parse(e.startsAt) <= q.to.getTime()
      && (q.radiusKm == null || !e.point || haversineKm(q.center, e.point) <= q.radiusKm)
      && (!q.topics || e.topics.some(t => q.topics!.includes(t))) && (!q.lenses || e.lensIds.some(l => q.lenses!.includes(l))))
      .slice(0, q.limit);
  }
  async feed(q: FeedQuery): Promise<FeedItem[]> {
    const since = this.now - q.sinceDays * 86_400_000;
    return MOCK.feed(this.now).filter(f => (f.audience === 'public' || this.canSee(f.audience, f.campusId) || (f.audience === 'connections' && f.authorId === 'aaaaaaaa-0000-4000-8000-000000000001' && this.v?.id === 'aaaaaaaa-0000-4000-8000-000000000006'))
      && (!f.metroId || f.metroId === q.metroId) && (!f.sourceId || q.sourceIds.includes(f.sourceId))
      && (q.evergreenOnly ? f.evergreen : f.evergreen || Date.parse(f.publishedAt) >= since)
      && (!q.topics || f.topics.some(t => q.topics!.includes(t))) && (!q.lenses || f.lensIds.some(l => q.lenses!.includes(l))))
      .slice(0, q.limit);
  }
  async displayNames(ids: string[]) {
    return Object.fromEntries(MOCK.members.filter(m => ids.includes(m.id)).map(m => [m.id, m.displayName]));
  }
  async matchCandidates() { return this.v ? mockCandidates(this.v) : []; }
  async openPods(metroId: string) { return MOCK.pods.filter(p => p.metroId === metroId && p.open); }
  async onboard(input: OnboardingInput) {
    if (!this.v) return;
    this.v = { ...this.v, lifeStage: input.lifeStage, metroId: input.metroId, campusId: input.campusId ?? null,
      interests: input.interests.map(i => ({ interestId: i, level: 2, visibility: 'public' })),
      lenses: (input.lenses ?? []).map(l => ({ lensId: l, visibility: 'private', useForFeed: true, useForMatching: false, weight: 1 })) };
  }
  async getPrivacy() { return this.privacy; }
  async setPrivacy(p: Partial<PrivacySettings>) { this.privacy = { ...this.privacy, ...p }; }
  async setSource(sourceId: string, enabled: boolean) {
    if (!this.v) return;
    this.v.sourceIds = enabled ? [...new Set([...this.v.sourceIds, sourceId])] : this.v.sourceIds.filter(s => s !== sourceId);
  }
  async interact(_t: 'feed' | 'event', itemId: string, kind: string) { if (this.v && kind === 'hide') this.v.hiddenItemIds.push(itemId); }
}
