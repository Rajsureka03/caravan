'use client';
import Link from 'next/link';
import { GraduationCap, LocateFixed, MapPin, RotateCcw } from 'lucide-react';
import { campusLabel } from '@/lib/campuses';
import { locateCampus, resetToProfile, type CampusScope } from '@/lib/campusScope';

/**
 * Which campus the Feed / Marketplace shows, where that came from (Location or Profile), and the one action that changes it:
 * "Use my location" (asks the browser only on this tap) or "Reset to profile campus". (Dec 15, 2026)
 */
export function CampusScopePill({ scope }: { scope: CampusScope }) {
  const { campus, source, busy, notice, profileCampus, profileName } = scope;
  const fallback = profileCampus ? campusLabel(profileCampus) : profileName || 'all campuses';
  const Icon = source === 'geolocation' ? MapPin : GraduationCap;
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="glass-pill inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm text-ink">
          <Icon size={16} aria-hidden className="text-ink-soft" />
          <span className="font-medium">{campus ? campusLabel(campus) : 'All campuses'}</span>
          <span className="text-ink-faint">· {source === 'geolocation' ? 'Location' : source === 'profile' ? 'Profile' : profileName ? 'Everyone' : 'No campus on profile'}</span>
        </p>
        {source === 'geolocation' || (source === 'all' && profileCampus) ? (
          <button type="button" onClick={resetToProfile} className="btn-tonal h-11 gap-1.5 px-4 text-sm">
            <RotateCcw size={15} aria-hidden />{profileCampus ? `Reset to ${campusLabel(profileCampus)}` : 'Reset to profile campus'}
          </button>
        ) : (
          <button type="button" onClick={() => locateCampus(fallback)} disabled={busy} aria-busy={busy} className="btn-tonal h-11 gap-1.5 px-4 text-sm">
            <LocateFixed size={15} aria-hidden />{busy ? 'Finding you…' : 'Use my location'}
          </button>
        )}
        {!profileName && source !== 'geolocation' && <Link href="/settings?tab=profile" className="text-sm font-medium text-brand hover:underline">Add your university</Link>}
      </div>
      <p role="status" aria-live="polite" className={`text-[13px] text-ink-soft ${notice ? '' : 'sr-only'}`}>{notice}</p>
    </div>
  );
}
