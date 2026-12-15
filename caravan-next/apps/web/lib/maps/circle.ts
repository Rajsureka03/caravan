/**
 * Circle locations (Dec 15, 2026). Privacy rule: a member is drawn on the map ONLY when their directory row says they
 * share their location with their circle (`share_location === true`) and carries coordinates for it; otherwise nothing
 * about where they are is shown. The setting lives in Settings › Privacy ("Share my location with my circle"); the
 * database (public.location_shares, Dec 15, 2026) stores a rounded spot and returns it only to accepted connections,
 * for 7 days after it was last updated.
 */
import { getSession } from '@/lib/auth';
import { rpc } from '@/lib/sb';
import type { Member } from '@/components/features/PeoplePage';
import { name } from '@/components/features/PeoplePage';
import type { Pin } from './store';

/** The opt-in fields the map reads, joined from circle_locations() onto the directory row. */
export interface SharedLocation { share_location?: boolean | null; share_lat?: number | null; share_lng?: number | null; share_label?: string | null; share_updated_at?: string | null }
export type CircleRow = Member & SharedLocation;

export const sharesLocation = (m: CircleRow) =>
  m.state === 'connected' && m.share_location === true && Number.isFinite(m.share_lat) && Number.isFinite(m.share_lng);

export function circlePins(rows: CircleRow[]): Pin[] {
  return rows.filter(sharesLocation).map(m => ({
    id: `circle-${m.id}`, kind: 'circle', label: name(m), lat: m.share_lat!, lng: m.share_lng!,
    sub: [m.share_label, m.share_updated_at ? `updated ${ago(m.share_updated_at)}` : 'Shared with your circle'].filter(Boolean).join(' · '),
  }));
}

type Shared = { id: string; lat: number; lng: number; label: string | null; updated_at: string };

/** The member's own sharing setting. */
export type MyShare = { on: boolean; lat?: number; lng?: number; label?: string | null; updated_at?: string };
export async function myShare(): Promise<MyShare> {
  const r = await rpc<{ share_location: boolean; lat: number; lng: number; label: string | null; updated_at: string }[]>('my_location_share');
  return r[0] ? { on: true, lat: r[0].lat, lng: r[0].lng, label: r[0].label, updated_at: r[0].updated_at } : { on: false };
}
/** Turn sharing on with a spot (the database rounds it to about a block), or off (the stored spot is deleted). */
export async function setShare(on: boolean, at?: { lat: number; lng: number; label?: string | null }): Promise<MyShare> {
  const r = await rpc<{ share_location: boolean; lat: number | null; lng: number | null; label: string | null; updated_at: string | null }[]>(
    'set_location_share', on && at ? { p_share: true, p_lat: at.lat, p_lng: at.lng, p_label: at.label ?? null } : { p_share: false });
  const x = r[0];
  return x?.share_location ? { on: true, lat: x.lat!, lng: x.lng!, label: x.label, updated_at: x.updated_at! } : { on: false };
}

/** "2 h ago", for when a shared spot was last updated. */
export function ago(iso?: string | null) {
  if (!iso) return '';
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
}

export type CircleLoad = { pins: Pin[]; note: string; connected: number };
export async function loadCircle(): Promise<CircleLoad> {
  if (!getSession()) return { pins: [], connected: 0, note: 'Sign in to see your circle on the map.' };
  const [dir, locs] = await Promise.all([
    rpc<CircleRow[]>('student_directory'),
    rpc<Shared[]>('circle_locations').catch(() => [] as Shared[]),
  ]);
  const at = new Map(locs.map(l => [l.id, l]));
  const rows: CircleRow[] = dir.map(m => {
    const l = at.get(m.id);
    return l ? { ...m, share_location: true, share_lat: l.lat, share_lng: l.lng, share_label: l.label, share_updated_at: l.updated_at } : m;
  });
  const connected = rows.filter(r => r.state === 'connected').length, pins = circlePins(rows);
  const note = !connected ? 'You have no connections yet.'
    : !pins.length ? `None of your ${connected} connection${connected === 1 ? '' : 's'} share${connected === 1 ? 's' : ''} a location.`
    : `${pins.length} of ${connected} connections share a location.`;
  return { pins, connected, note };
}
