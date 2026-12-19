'use client';
import { createLocalStore } from '@/lib/localStore';
import { SEED_PROFILES } from './seed';
import { BIO_MAX, INTERESTS_MAX, type ProfilePrivacy, type StudentProfile } from './types';

/**
 * Device-local profile store (localStorage). Same shape as a Supabase `profiles` row, so `profileRepo` is the one place to
 * swap for `sb.from('profiles').select/update` when auth is wired.
 */
const owner = createLocalStore<StudentProfile>('caravan_profile_v1', SEED_PROFILES[0]!);
const waves = createLocalStore<Record<string, boolean>>('caravan_profile_waves_v1', {});
const mode = createLocalStore<'owner' | 'visitor'>('caravan_profile_mode_v1', 'owner');
// null = follow the app's look (html[data-look]); a member's pick is kept. Dec 19, 2026.
const theme = createLocalStore<'dark' | 'light' | null>('caravan_profile_theme_v1', null);

/** Keeps stored data inside the schema's limits, whatever an older version saved. */
export function clean(p: StudentProfile): StudentProfile {
  return { ...p, bio: (p.bio ?? '').slice(0, BIO_MAX), interests: (p.interests ?? []).slice(0, INTERESTS_MAX), languages: p.languages ?? [] };
}

export const profileRepo = {
  getOwner: () => clean(owner.get()),
  saveOwner: (p: StudentProfile) => owner.set(clean(p)),
  setPrivacy: (patch: Partial<ProfilePrivacy>) => owner.set(p => ({ ...p, privacy: { ...p.privacy, ...patch } })),
  toggleWave: (id: string) => waves.set(w => ({ ...w, [id]: !w[id] })),
  setMode: (m: 'owner' | 'visitor') => mode.set(m),
  setTheme: (t: 'dark' | 'light') => theme.set(t),
  /** Visitor targets: everyone except the owner. */
  others: () => SEED_PROFILES.slice(1),
};

export const useOwnerProfile = () => clean(owner.use());
export const useWaves = () => waves.use();
export const useProfileMode = () => mode.use();
const appLook = (): 'dark' | 'light' => (typeof document !== 'undefined' && document.documentElement.dataset.look === 'dark' ? 'dark' : 'light');
export const useProfileTheme = (): 'dark' | 'light' => theme.use() ?? appLook();
