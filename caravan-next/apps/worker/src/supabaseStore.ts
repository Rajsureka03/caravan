import type { CaravanEvent, FeedItem, MatchCandidate, OnboardingInput, Pod, ViewerContext } from '@caravan/shared';
import { HttpError, type Catalog, type EventQuery, type FeedQuery, type PrivacySettings, type Store } from './store';

export interface SupabaseEnv { SUPABASE_URL: string; SUPABASE_ANON_KEY: string }

/** Catalogs change rarely: memoized per isolate for 5 minutes. */
let CATALOG: { at: number; data: Catalog } | null = null;

const pgList = (xs: string[]) => '{' + xs.map(x => '"' + x.replace(/["\\]/g, '') + '"').join(',') + '}';

/**
 * PostgREST client that forwards the member's JWT, so every query runs under their RLS policies.
 * The Worker never uses the service-role key for member-facing reads.
 */
export class SupabaseStore implements Store {
  constructor(private env: SupabaseEnv, private jwt: string | null) {}

  private async rest<T>(path: string, init: RequestInit & { profile?: 'read' | 'write' } = {}): Promise<T> {
    const h = new Headers(init.headers);
    h.set('apikey', this.env.SUPABASE_ANON_KEY);
    h.set('authorization', 'Bearer ' + (this.jwt ?? this.env.SUPABASE_ANON_KEY));
    h.set(init.method && init.method !== 'GET' ? 'content-profile' : 'accept-profile', 'cv');
    if (init.body) h.set('content-type', 'application/json');
    const r = await fetch(`${this.env.SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: h });
    if (!r.ok) {
      const body = await r.text().catch(() => '');
      if (r.status === 401 || r.status === 403 || /42501/.test(body)) throw new HttpError(r.status === 401 ? 401 : 403, 'forbidden');
      throw new HttpError(502, 'upstream_' + r.status);
    }
    return (r.status === 204 ? null : await r.json()) as T;
  }
  private rpc<T>(fn: string, args: unknown = {}) { return this.rest<T>(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) }); }

  async catalog(): Promise<Catalog> {
    if (CATALOG && Date.now() - CATALOG.at < 300_000) return CATALOG.data;
    const [topics, lenses, interests, sources, metros, campuses] = await Promise.all([
      this.rest<any[]>('topics?select=id,label,parentId:parent_id,stages,sensitive'),
      this.rest<any[]>('lenses?select=id,kind,label,description,activeMonths:active_months,relatedTopics:related_topics'),
      this.rest<any[]>('interests?select=id,label,category'),
      this.rest<any[]>('sources?select=id,kind,name,url,metroId:metro_id,campusId:campus_id,topics,lensIds:lens_ids,trust,isDefault:is_default'),
      this.rest<any[]>('metros_v?select=id,name,region,country,radiusKm:radius_km,lat,lng'),
      this.rest<any[]>('campuses_v?select=id,name,metroId:metro_id,emailDomain:email_domain,lat,lng'),
    ]);
    const pt = ({ lat, lng, ...r }: any) => ({ ...r, center: { lat, lng } });
    const data = { topics, lenses, interests, sources, metros: metros.map(pt), campuses: campuses.map(pt) } as Catalog;
    CATALOG = { at: Date.now(), data };
    return data;
  }

  async viewer(): Promise<ViewerContext | null> {
    if (!this.jwt) return null;
    const c = await this.rpc<ViewerContext | null>('my_context');
    if (!c || !c.id) throw new HttpError(409, 'needs_onboarding');
    return c;
  }

  async events(q: EventQuery): Promise<CaravanEvent[]> {
    const rows = await this.rpc<any[]>('events_near', {
      lat: q.center.lat, lng: q.center.lng, radius_m: q.radiusKm == null ? null : q.radiusKm * 1000, metro: q.metroId,
      from_ts: q.from.toISOString(), to_ts: q.to.toISOString(), want_topics: q.topics, want_lenses: q.lenses, lim: q.limit,
    });
    return rows.map(r => ({
      id: r.id, title: r.title, description: r.description, kind: r.kind, startsAt: r.starts_at, endsAt: r.ends_at, metroId: r.metro_id,
      campusId: r.campus_id, venueName: r.venue_name, point: r.lat == null ? null : { lat: r.lat, lng: r.lng }, precision: r.precision,
      transitMinutesFromCampus: r.transit_minutes_from_campus, costUsd: Number(r.cost_usd), topics: r.topics, lensIds: r.lens_ids,
      stages: r.stages, sourceId: r.source_id, hostId: r.host_id, url: r.url, audience: r.audience, rsvpCount: r.rsvp_count,
    }));
  }

  async feed(q: FeedQuery): Promise<FeedItem[]> {
    const p = new URLSearchParams({ select: '*', order: 'published_at.desc', limit: String(q.limit) });
    // PostgREST: one top-level `and=(...)` holding every compound condition
    const and: string[] = [`or(metro_id.eq.${q.metroId},metro_id.is.null)`];   // this metro, or place-independent items
    // peer posts always; source items only from the member's own/default sources
    and.push(q.sourceIds.length ? `or(source_id.is.null,source_id.in.(${q.sourceIds.join(',')}))` : 'source_id.is.null');
    if (q.evergreenOnly) and.push('evergreen.is.true');
    else and.push(`or(evergreen.is.true,published_at.gte.${new Date(Date.now() - q.sinceDays * 86_400_000).toISOString()})`);
    p.set('and', `(${and.join(',')})`);
    if (q.topics?.length) p.set('topics', 'ov.' + pgList(q.topics));
    if (q.lenses?.length) p.set('lens_ids', 'ov.' + pgList(q.lenses));
    const rows = await this.rest<any[]>('feed_v?' + p.toString());
    return rows.map(r => ({
      id: r.id, kind: r.kind, title: r.title, body: r.body, url: r.url, mediaUrl: r.media_url, authorId: r.author_id, sourceId: r.source_id,
      eventId: r.event_id, metroId: r.metro_id, campusId: r.campus_id, point: r.lat == null ? null : { lat: r.lat, lng: r.lng },
      topics: r.topics, lensIds: r.lens_ids, stages: r.stages, audience: r.audience, evergreen: r.evergreen, trust: r.trust,
      saves: r.saves, replies: r.replies, publishedAt: r.published_at,
    }));
  }

  async displayNames(ids: string[]) {
    if (!ids.length) return {};
    const rows = await this.rpc<{ id: string; display_name: string }[]>('display_names', { ids });
    return Object.fromEntries(rows.map(r => [r.id, r.display_name]));
  }

  async matchCandidates(limit: number): Promise<MatchCandidate[]> {
    const rows = await this.rpc<any[]>('match_candidates', { lim: limit });
    return rows.map(r => ({
      userId: r.user_id, displayName: r.display_name, lifeStage: r.life_stage, campusId: r.campus_id, sameCampus: !!r.same_campus,
      languages: r.languages ?? [], interests: r.interests ?? [], lenses: r.lenses ?? [], distanceKm: r.distance_km, trust: r.trust, mutualEvents: r.mutual_events,
    }));
  }

  async openPods(metroId: string): Promise<Pod[]> {
    const rows = await this.rest<any[]>(`pods?select=id,name,anchor_interest,anchor_event,metro_id,campus_id,max_size,open,pod_members(count)&metro_id=eq.${encodeURIComponent(metroId)}&open=is.true&limit=50`);
    return rows.map(r => ({ id: r.id, name: r.name, anchorInterest: r.anchor_interest, anchorEventId: r.anchor_event, metroId: r.metro_id, campusId: r.campus_id,
      maxSize: r.max_size, open: r.open, memberCount: r.pod_members?.[0]?.count ?? 0 }));
  }

  async onboard(input: OnboardingInput) { await this.rpc('complete_onboarding', { input }); }

  async getPrivacy(): Promise<PrivacySettings> {
    const [prof, lenses, interests] = await Promise.all([
      this.rest<any[]>('profiles?select=field_visibility,discoverable,home_precision'),
      this.rest<any[]>('user_lenses?select=lensId:lens_id,visibility,useForFeed:use_for_feed,useForMatching:use_for_matching'),
      this.rest<any[]>('user_interests?select=interestId:interest_id,visibility'),
    ]);
    const p = prof[0]; if (!p) throw new HttpError(409, 'needs_onboarding');
    return { fieldVisibility: p.field_visibility, discoverable: p.discoverable, homePrecision: p.home_precision, lenses, interests };
  }

  async setPrivacy(s: Partial<PrivacySettings>) {
    const me = (await this.viewer())!.id!;
    const patch: Record<string, unknown> = {};
    if (s.fieldVisibility) patch.field_visibility = s.fieldVisibility;
    if (s.discoverable != null) patch.discoverable = s.discoverable;
    if (s.homePrecision) patch.home_precision = s.homePrecision;
    const jobs: Promise<unknown>[] = [];
    if (Object.keys(patch).length) jobs.push(this.rest(`profiles?id=eq.${me}`, { method: 'PATCH', body: JSON.stringify(patch) }));
    for (const l of s.lenses ?? []) jobs.push(this.rest('user_lenses?on_conflict=user_id,lens_id', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({ user_id: me, lens_id: l.lensId, visibility: l.visibility, use_for_feed: l.useForFeed, use_for_matching: l.useForMatching }) }));
    for (const i of s.interests ?? []) jobs.push(this.rest(`user_interests?user_id=eq.${me}&interest_id=eq.${encodeURIComponent(i.interestId)}`, { method: 'PATCH', body: JSON.stringify({ visibility: i.visibility }) }));
    await Promise.all(jobs);
  }

  async setSource(sourceId: string, enabled: boolean) {
    const me = (await this.viewer())!.id!;
    await this.rest('user_sources?on_conflict=user_id,source_id', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({ user_id: me, source_id: sourceId, enabled }) });
  }

  async interact(itemType: 'feed' | 'event', itemId: string, kind: string) {
    const me = (await this.viewer())!.id!;
    await this.rest('feed_interactions?on_conflict=user_id,item_type,item_id,kind', { method: 'POST', headers: { prefer: 'resolution=ignore-duplicates' },
      body: JSON.stringify({ user_id: me, item_type: itemType, item_id: itemId, kind }) });
  }
}
