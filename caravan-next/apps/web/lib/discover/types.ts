import type { ArrivalStage } from '@/lib/profile/types';

/**
 * Discover (Dec 16, 2026): events and groups shaped for an API later. Empty `countries` / `interests` / `stages` mean
 * "open to everyone", so the general fallback still has something to show.
 */
export type EventKind = 'orientation' | 'cultural' | 'housing-mixer' | 'workshop' | 'social';
export const EVENT_KIND_LABEL: Record<EventKind, string> = {
  orientation: 'Orientation', cultural: 'Cultural', 'housing-mixer': 'Housing mixer', workshop: 'Workshop', social: 'Meetup',
};

export interface EventItem {
  id: string; title: string; kind: EventKind;
  /** Metro the event is in ("new york"), or null for online. */
  city: string | null;
  where: string; when: string /* ISO */; going: number;
  stages: ArrivalStage[]; countries: string[]; interests: string[];
  sample: boolean;
}

export interface SocialGroup {
  id: string; name: string; blurb: string; members: number;
  city: string | null; countries: string[]; interests: string[]; stages: ArrivalStage[];
  sample: boolean;
}

/** What Discover can read from a profile, plus which fields were missing (for the "complete your profile" nudge). */
export interface Signals {
  stage: ArrivalStage | null; country: string | null; homeCity: string | null; metro: string | null; school: string | null;
  major: string | null; interests: string[]; budgetMax: number | null;
  missing: ('arrival stage' | 'home country' | 'campus city' | 'interests')[];
}

export interface Ranked<T> { item: T; reason: string | null; score: number }
