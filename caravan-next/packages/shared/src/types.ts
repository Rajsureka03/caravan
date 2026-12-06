/** Caravan v3 domain types. Mirrors supabase/migrations/*_cv_core.sql (schema `cv`). */

export type UUID = string;
export type ISODate = string;

export const LIFE_STAGES = ['pre_arrival', 'current_student', 'early_career'] as const;
export type LifeStage = (typeof LIFE_STAGES)[number];

export const VISIBILITIES = ['public', 'campus', 'connections', 'private'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export type LocationPrecision = 'exact' | 'neighborhood' | 'campus' | 'metro';
export type EventKind = 'campus' | 'neighborhood' | 'cultural' | 'city_integration' | 'career' | 'sports' | 'social';
export type FeedKind = 'post' | 'thread' | 'curated' | 'resource' | 'event_promo' | 'listing';
export type SourceKind = 'campus_calendar' | 'community_org' | 'ambassador' | 'rss' | 'newsletter' | 'official_gov' | 'partner';
export type LensKind = 'holiday_calendar' | 'housing_norms' | 'family_context' | 'regional_hub' | 'language' | 'food_practice' | 'community';
export type InterestCategory = 'hobby' | 'sport' | 'study_habit' | 'work_habit' | 'food' | 'arts' | 'tech' | 'faith_service' | 'outdoors';
export type FeedSort = 'relevance' | 'nearby' | 'recent' | 'trusted';
export type IntroStyle = 'event_anchored' | 'pod' | 'one_to_one' | 'none';

export interface LatLng { lat: number; lng: number }

// ---------------------------------------------------------------- catalogs
export interface Metro { id: string; name: string; region: string; country: string; center: LatLng; radiusKm: number }
export interface Campus { id: string; name: string; metroId: string; center: LatLng; emailDomain?: string }
export interface Topic { id: string; label: string; parentId?: string | null; stages: LifeStage[]; sensitive?: boolean }
export interface Lens {
  id: string; kind: LensKind; label: string; description?: string | null;
  /** 1-12; a holiday-calendar lens boosts related content during these months */
  activeMonths: number[]; relatedTopics: string[];
}
export interface Interest { id: string; label: string; category: InterestCategory }

// ---------------------------------------------------------------- the member
/** Which profile fields others may see. Missing keys are treated as 'private'. */
export type ProfileField = 'pronouns' | 'home_country' | 'home_region' | 'program' | 'arrival_term' | 'languages' | 'bio' | 'campus_id';
export type FieldVisibility = Partial<Record<ProfileField, Visibility>>;

export interface Profile {
  id: UUID;
  displayName: string;
  pronouns?: string | null;
  lifeStage: LifeStage;
  campusId?: string | null;
  metroId?: string | null;
  homeCountry?: string | null;   // ISO-3166 alpha-2
  homeRegion?: string | null;
  program?: string | null;
  arrivalTerm?: string | null;   // "Fall 2026"
  languages: string[];           // BCP-47
  bio?: string | null;
  /** the member's own location at the precision they chose; never exposed to others */
  homePoint?: LatLng | null;
  homePrecision: LocationPrecision;
  fieldVisibility: FieldVisibility;
  discoverable: boolean;
  verifiedCampus: boolean;
  trustScore: number;
}

export interface Preferences {
  topics: string[];
  mutedTopics: string[];
  radiusKm: number;
  maxTransitMin?: number | null;
  feedSort: FeedSort;
  podSizePref: number;
  introStyle: IntroStyle;
}

export interface UserLens {
  lensId: string;
  visibility: Visibility;
  /** quietly boosts my feed and events; nobody else sees it */
  useForFeed: boolean;
  /** opt-in: shared lenses can raise match scores (only if the other person opted in too) */
  useForMatching: boolean;
  weight: number;  // 0..2
}

export interface UserInterest { interestId: string; level: 1 | 2 | 3; visibility: Visibility }

/** Everything the ranking/matching code needs about the viewer. Built once per request. */
export interface ViewerContext {
  id: UUID | null;
  lifeStage: LifeStage;
  metroId: string;
  campusId?: string | null;
  point?: LatLng | null;       // home point, else campus center, else metro center
  verifiedCampus: boolean;
  languages: string[];
  prefs: Preferences;
  lenses: UserLens[];
  interests: UserInterest[];
  /** sources the viewer opted into (+ defaults they didn't opt out of) */
  sourceIds: string[];
  hiddenItemIds: string[];
  savedTopicAffinity?: Record<string, number>;   // learned from saves/RSVPs, 0..1
}

/** What other people see of a member: the output of cv.profile_card(). */
export interface ProfileCard {
  id: UUID; displayName: string; lifeStage: LifeStage; metroId?: string | null; verifiedCampus: boolean;
  pronouns?: string; homeCountry?: string; homeRegion?: string; program?: string; arrivalTerm?: string;
  languages?: string[]; bio?: string; campusId?: string;
  interests: { id: string; level: number }[];
  lenses: string[];
  distanceBucket?: 'under_2km' | 'under_5km' | 'under_15km' | 'same_metro';
}

// ---------------------------------------------------------------- content
export interface CaravanEvent {
  id: UUID;
  title: string;
  description?: string | null;
  kind: EventKind;
  startsAt: ISODate;
  endsAt?: ISODate | null;
  metroId: string;
  campusId?: string | null;
  venueName?: string | null;
  point?: LatLng | null;
  precision: LocationPrecision;
  transitMinutesFromCampus?: number | null;
  costUsd: number;
  topics: string[];
  lensIds: string[];
  stages: LifeStage[];
  sourceId?: UUID | null;
  hostId?: UUID | null;
  url?: string | null;
  audience: 'public' | 'campus';
  rsvpCount: number;
}

export interface FeedItem {
  id: UUID;
  kind: FeedKind;
  title: string;
  body?: string | null;
  url?: string | null;
  mediaUrl?: string | null;
  authorId?: UUID | null;
  authorName?: string | null;
  sourceId?: UUID | null;
  sourceName?: string | null;
  eventId?: UUID | null;
  metroId?: string | null;
  campusId?: string | null;
  point?: LatLng | null;
  topics: string[];
  lensIds: string[];
  stages: LifeStage[];
  audience: 'public' | 'campus' | 'connections';
  evergreen: boolean;
  trust: number;
  saves: number;
  replies: number;
  publishedAt: ISODate;
}

export interface Source {
  id: UUID; kind: SourceKind; name: string; url?: string | null; metroId?: string | null; campusId?: string | null;
  topics: string[]; lensIds: string[]; trust: number; isDefault: boolean;
}

export interface Pod {
  id: UUID; name: string; anchorInterest?: string | null; anchorEventId?: UUID | null;
  metroId: string; campusId?: string | null; maxSize: number; memberCount: number; open: boolean;
}

/** Row returned by cv.match_candidates() */
export interface MatchCandidate {
  userId: UUID; displayName: string; lifeStage: LifeStage; campusId?: string | null; sameCampus: boolean;
  languages: string[]; interests: { id: string; level: number }[]; lenses: string[];
  distanceKm?: number | null; trust: number; mutualEvents: number;
}

// ---------------------------------------------------------------- filters + API envelopes
/** Composable facets. Every facet is optional; an empty filter = "for you". */
export interface Facets {
  topics: string[];          // OR within topics; child topics included via broadenTopics()
  lenses: string[];          // OR within lenses
  stages: LifeStage[];       // OR
  kinds: string[];           // event kinds or feed kinds depending on the view
  sort: FeedSort;
  radiusKm?: number;         // overrides prefs.radiusKm
  near?: 'me' | 'campus' | 'metro';
  maxTransitMin?: number;
  freeOnly?: boolean;
  from?: ISODate;            // events
  to?: ISODate;
  q?: string;
}

/** One step the cold-start ladder took to find enough results; shown to the user ("Widened to 15 km"). */
export type Relaxation =
  | { kind: 'radius'; fromKm: number; toKm: number }
  | { kind: 'metro'; metroId: string }
  | { kind: 'lenses_soft'; lenses: string[] }          // lens filter became a boost instead of a requirement
  | { kind: 'topics_broadened'; from: string[]; to: string[] }  // h1b -> immigration
  | { kind: 'time_extended'; toDays: number }
  | { kind: 'evergreen' };                              // padded with evergreen explainers

export interface Ranked<T> { item: T; score: number; reasons: string[]; distanceKm?: number | null }

export interface ListResponse<T> {
  items: Ranked<T>[];
  relaxations: Relaxation[];
  nextCursor?: string | null;
  facetsApplied: Facets;
}

export interface MatchResult {
  candidate: MatchCandidate;
  score: number;
  shared: { interests: string[]; languages: string[]; lenses: string[] };
  reasons: string[];
  suggestedIntro: 'event' | 'pod' | 'one_to_one';
  anchorEventId?: UUID;
}

export interface OnboardingInput {
  lifeStage: LifeStage;
  /** campus id, or a metro id for people not tied to a campus */
  campusId?: string | null;
  metroId: string;
  interests: string[];        // 3+ picks
  /** optional; everything chosen here starts private + use_for_feed only */
  lenses?: string[];
  arrivalTerm?: string | null;
}
