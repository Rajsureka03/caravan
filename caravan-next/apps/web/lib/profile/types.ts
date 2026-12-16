/**
 * Student profile (Dec 16, 2026). Shaped like a Supabase `profiles` row (snake_case columns, jsonb for the grouped
 * fields) so the device-local store in ./store.ts can be swapped for `sb.from('profiles')` without touching components.
 *
 *   create table profiles (
 *     id uuid primary key references auth.users, handle text unique, full_name text, avatar_url text, bio text,
 *     university jsonb, academics jsonb, roots jsonb, languages text[], status_vibe jsonb, interests text[],
 *     clubs_and_chapters jsonb, socials jsonb, privacy jsonb, stats jsonb
 *   );
 */
export type DegreeLevel = 'Undergrad' | 'Masters' | 'PhD' | 'Exchange';

export interface StatusVibe { emoji: string; label: string }
export interface ClubOrChapter { id: string; name: string; role?: string }

export interface ProfilePrivacy {
  show_home_city: boolean;
  edu_only_visibility: boolean;
  allow_direct_messages: boolean;
}

/** Where the student is in the move: before landing, first weeks, or settled in. Drives Discover's picks. */
export type ArrivalStage = 'pre-arrival' | 'just-arrived' | 'settled';
export const ARRIVAL_LABEL: Record<ArrivalStage, string> = { 'pre-arrival': 'Pre-arrival', 'just-arrived': 'Just arrived', settled: 'Settled in' };

export interface StudentProfile {
  id: string;
  handle: string;
  full_name: string;
  avatar_url: string | null;
  /** Up to BIO_MAX characters. */
  bio: string;
  university: { name: string; campus_city: string; verified_edu: boolean };
  academics: { major: string; degree_level: DegreeLevel; grad_year: string };
  roots: { home_country: string; home_city: string; flag_emoji: string };
  languages: string[];
  status_vibe: StatusVibe;
  /** Up to INTERESTS_MAX. */
  interests: string[];
  clubs_and_chapters: ClubOrChapter[];
  socials: { instagram?: string; linkedin?: string; whatsapp_or_wechat?: string };
  privacy: ProfilePrivacy;
  stats: { connections: number; events_attended: number; saved_jobs: number };
  /** Optional (Dec 16, 2026): older stored profiles load without them, and Discover falls back to general picks. */
  arrival?: { stage: ArrivalStage; move_in?: string /* YYYY-MM */ };
  budget?: { monthly_max?: number /* USD */ };
}

export const BIO_MAX = 120;
export const INTERESTS_MAX = 6;
