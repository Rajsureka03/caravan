import type { CaravanEvent, FeedItem, Interest, Lens, MatchCandidate, OnboardingInput, Pod, Source, Topic, ViewerContext, Visibility, FieldVisibility, Metro, Campus } from '@caravan/shared';

/** Everything the routes need from the data layer. Two implementations: Supabase (prod) and Mock (local/tests). */
export interface Catalog { topics: Topic[]; lenses: Lens[]; interests: Interest[]; sources: Source[]; metros: Metro[]; campuses: Campus[] }

export interface EventQuery {
  center: { lat: number; lng: number }; radiusKm: number | null; metroId: string;
  from: Date; to: Date; topics: string[] | null; lenses: string[] | null; limit: number;
}
export interface FeedQuery {
  metroId: string; topics: string[] | null; lenses: string[] | null; sourceIds: string[];
  sinceDays: number; evergreenOnly: boolean; limit: number;
}

export interface PrivacySettings {
  fieldVisibility: FieldVisibility;
  discoverable: boolean;
  homePrecision: 'exact' | 'neighborhood' | 'campus' | 'metro';
  lenses: { lensId: string; visibility: Visibility; useForFeed: boolean; useForMatching: boolean }[];
  interests: { interestId: string; visibility: Visibility }[];
}

export interface Store {
  catalog(): Promise<Catalog>;
  viewer(): Promise<ViewerContext | null>;           // null = signed out
  events(q: EventQuery): Promise<CaravanEvent[]>;
  feed(q: FeedQuery): Promise<FeedItem[]>;
  displayNames(ids: string[]): Promise<Record<string, string>>;
  matchCandidates(limit: number): Promise<MatchCandidate[]>;
  openPods(metroId: string): Promise<Pod[]>;
  onboard(input: OnboardingInput): Promise<void>;
  getPrivacy(): Promise<PrivacySettings>;
  setPrivacy(p: Partial<PrivacySettings>): Promise<void>;
  setSource(sourceId: string, enabled: boolean): Promise<void>;
  interact(itemType: 'feed' | 'event', itemId: string, kind: 'save' | 'hide' | 'rsvp' | 'click' | 'view' | 'report'): Promise<void>;
}

export class HttpError extends Error { constructor(public status: number, public code: string) { super(code); } }
