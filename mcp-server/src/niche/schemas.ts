// Niche content agent (Pass 282, Dec 10, 2026, Raj): normalized shapes. Everything here is already privacy-reduced:
// labels are generalized, coordinates coarsened, text redacted. Raw Caravan rows never leave normalize.ts.
export type Source = 'place' | 'event' | 'thread';
export type Granularity = 'city' | 'neighborhood' | 'place';

export type Area = { city?: string; neighborhood?: string };

export type LocationVisit = {
  id: string;
  source: 'checkin' | 'saved_place' | 'review' | 'signal';
  place_label: string | null;      // the place's public name, kept only when granularity is 'place' and the member allows it
  category: string;                // e.g. 'restaurant', 'cafe', 'park', 'campus', 'venue'
  tags: string[];                  // cuisine / activity words, lower-case
  area: Area;                      // city always; neighborhood only at 'neighborhood' or 'place' granularity
  coarse: { lat: number; lng: number } | null;   // rounded to 0.01° (about 1 km), or null at 'city' granularity
  dwell_min: number | null;
  visits: number;                  // recurrence count for this place in the window
  first_seen: string; last_seen: string;
  sensitive: boolean;              // health, religious, legal, government, home: excluded from themes and drafts
};

export type EventLogItem = {
  id: string;
  source: 'registration' | 'rsvp' | 'post' | 'signal';
  title: string;                   // the public event title, redacted
  type: string;                    // 'social' | 'cultural' | 'career' | 'study' | 'sports' | 'music' | 'food' | 'other'
  tags: string[];
  status: 'attended' | 'going' | 'registered' | 'interested' | 'skipped';
  role: 'attendee' | 'organizer' | 'contributor';
  starts_at: string;               // kept for recency only; never shown or quoted
  area: Area;
};

export type SocialThreadItem = {
  id: string;
  source: 'thread' | 'reply' | 'feed_post' | 'class_post' | 'thread_save';
  platform: 'caravan';
  topic_tags: string[];
  summary: string;                 // redacted, at most 280 characters, never sent to the model verbatim for other people's text
  stance: 'question' | 'advice' | 'experience' | 'opinion' | 'saved';
  engagement: { votes: number; replies: number };
  authored: boolean;               // the member wrote it (vs saved someone else's)
  redactions: string[];            // what was removed: 'email' | 'phone' | 'url' | 'handle' | 'address' | 'number'
  created_at: string;
};

export type ThemeStrength = 'strong' | 'likely' | 'emerging';
export type NicheTheme = {
  key: string; label: string; kind: 'food' | 'culture' | 'activity' | 'career' | 'study' | 'place' | 'community' | 'tag';
  by_source: Record<Source, number>;   // weighted, decayed evidence per source
  sources: Source[];                   // sources with real evidence (>= 0.8)
  score: number; confidence: number; strength: ThemeStrength;
  evidence: string[];                  // generalized: "4 check-ins around Midtown", "2 events", "a thread you started"
  areas: string[];                     // where it shows up, at the member's granularity
  last_seen: string;
  pinned?: boolean;
};

export type NicheSettings = {
  sources: { places: boolean; events: boolean; threads: boolean };
  granularity: Granularity;
  paused: boolean;
  pinned: string[]; hidden: string[]; renamed: Record<string, string>;
  allow_sensitive_topics: boolean;     // e.g. visa / work authorization; off by default
};
export const DEFAULT_NICHE_SETTINGS: NicheSettings = { sources: { places: true, events: true, threads: true }, granularity: 'neighborhood', paused: false,
  pinned: [], hidden: [], renamed: {}, allow_sensitive_topics: false };

export type UserNicheProfile = {
  themes: NicheTheme[];                // sorted by score; hidden removed, pinned first
  pairs: { a: string; b: string; together: number }[];   // themes that show up in the same items or the same area
  contexts: string[];                  // "Atlanta", "Midtown", "grad student"
  tone: { voice: 'warm' | 'practical' | 'playful'; length: 'short' | 'medium' };
  counts: Record<Source, number>;      // items used per source after filtering
  dropped: { noise: number; sensitive: number; off_topic: number; source_off: number };
  settings: NicheSettings;
  generated_at: string;
};

export type ContentFormat = 'post' | 'guide' | 'essay';
export type Angle = { id: string; theme: string; theme2?: string; format: ContentFormat; hook: string; audience: string; why: string };
export type Draft = { angle: Angle; title: string; body: string; why: string; checks: { ok: boolean; issues: string[] }; generator: 'model' | 'template' };

// Raw Caravan rows (only the member's own, read under row-level security). Column names match the live tables.
export type RawSources = {
  feed_posts: { id: string; caption?: string | null; body?: string | null; tags?: string[] | null; categories?: string[] | null; kind?: string | null; activity?: string | null;
    place_name?: string | null; neighborhood?: string | null; city?: string | null; lat_r?: number | null; lng_r?: number | null; event_key?: string | null; event_title?: string | null; created_at: string }[];
  saved_places: { id: string; name?: string | null; kind?: string | null; address?: string | null; lat?: number | null; lon?: number | null; created_at: string }[];
  place_reviews: { id: string; place_name?: string | null; kind?: string | null; tags?: string[] | null; body?: string | null; rating?: number | null; address?: string | null; created_at: string }[];
  event_registrations: { event_key: string; title?: string | null; starts_at?: string | null; platform?: string | null; source?: string | null; external_registration_status?: string | null; created_at: string }[];
  threads: { id: string; title?: string | null; body?: string | null; tags?: string[] | null; kind?: string | null; folder?: string | null; created_at: string; votes?: number; replies?: number }[];
  thread_replies: { id: string; body?: string | null; thread_tags?: string[] | null; thread_title?: string | null; created_at: string; votes?: number }[];
  thread_saves: { thread_id: string; title?: string | null; tags?: string[] | null; created_at: string }[];
  class_posts: { id: string; title?: string | null; body?: string | null; course?: string | null; kind?: string | null; created_at: string }[];
  signals: { kind: string; entity_type: string; entity_id: string; features: { tags?: string[]; cat?: string; city?: string; title?: string; format?: string }; created_at: string }[];
  profile?: { city?: string | null; neighborhood?: string | null; degree?: string | null };
};
