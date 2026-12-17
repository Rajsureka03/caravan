'use client';
import { useEffect, useMemo } from 'react';
import { getUserMeta, refreshProfile, useSession, type Session } from '@/lib/auth';
import type { StudentProfile } from './types';

/**
 * The signed-in member's own Account profile (Dec 17, 2026, Raj). Name, School and Country of origin come from their real
 * record: the public.profiles row first, then Supabase Auth user_metadata (Settings › Profile writes both). Everything
 * else on the card (bio, interests, socials) is what they added on this device, kept under their own user id, never the
 * Sample persona. An unset School or Country is left empty, and the card asks them to add it in Settings.
 */
export interface Identity { name: string; school: string; country: string }

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function identityOf(s: Session): Identity {
  const m = s.meta ?? {}, p = s.profile;
  return {
    name: str(m.full_name) || [str(m.first_name), str(m.last_name)].filter(Boolean).join(' ') || str(p?.first_name),
    school: str(p?.school) || str(m.university) || str(m.school),
    country: str(p?.country) || str(m.home_country) || str(m.country),
  };
}

/** The flag for a country name ("India" → 🇮🇳), from the browser's own region names; '' when it isn't one. */
let names: Map<string, string> | null = null;
export function flagOf(country: string): string {
  if (!country || typeof Intl === 'undefined' || !('DisplayNames' in Intl)) return '';
  if (!names) {
    names = new Map();
    const dn = new Intl.DisplayNames(['en'], { type: 'region' });
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const c = String.fromCharCode(a, b);
      try { const n = dn.of(c); if (n && n !== c) names.set(n.toLowerCase(), c); } catch { /* not a region */ }
    }
  }
  const code = names.get(country.toLowerCase());
  return code ? String.fromCodePoint(...[...code].map(ch => 0x1f1e6 + ch.charCodeAt(0) - 65)) : '';
}

/** A member's card before they've added anything on this device. */
export function blankProfile(id: string, email?: string): StudentProfile {
  return {
    id, handle: (email?.split('@')[0] ?? 'you').replace(/[^a-z0-9._]/gi, '').slice(0, 30) || 'you', full_name: '', avatar_url: null, bio: '',
    university: { name: '', campus_city: '', verified_edu: false },
    academics: { major: '', degree_level: 'Undergrad', grad_year: '' },
    roots: { home_country: '', home_city: '', flag_emoji: '' },
    languages: [], status_vibe: { emoji: '👋', label: 'New here' }, interests: [], clubs_and_chapters: [], socials: {},
    privacy: { show_home_city: false, edu_only_visibility: false, allow_direct_messages: true },
    stats: { connections: 0, events_attended: 0, saved_jobs: 0 },
  };
}

export function withIdentity(base: StudentProfile, id: Identity): StudentProfile {
  return {
    ...base,
    full_name: id.name || base.full_name || 'Your name',
    university: { ...base.university, name: id.school, verified_edu: id.school ? base.university.verified_edu : false },
    roots: { ...base.roots, home_country: id.country, flag_emoji: flagOf(id.country) },
  };
}

/** Signed in: the member's real profile (and it loads their row / metadata once if the session doesn't have it yet).
 *  Signed out: null, and Account keeps the labelled Sample preview. */
export function useAccountProfile(owner: StudentProfile): StudentProfile | null {
  const s = useSession();
  useEffect(() => {
    if (!s) return;
    if (!s.meta) void getUserMeta().catch(() => null);
    if (s.profile === undefined) void refreshProfile();
  }, [s?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    if (!s) return null;
    const base = owner.id === s.user.id ? owner : blankProfile(s.user.id, s.user.email);
    return withIdentity(base, identityOf(s));
  }, [s, owner]);
}
