/**
 * Circle locations (Dec 15, 2026). Privacy rule: a member is drawn on the map ONLY when their directory row says they
 * share their location with their circle (`share_location === true`) and carries coordinates for it; otherwise nothing
 * about where they are is shown. Caravan's directory has no such setting yet, so today the map says nobody shares.
 * Only accepted connections count as the circle.
 */
import { getSession } from '@/lib/auth';
import { rpc } from '@/lib/sb';
import type { Member } from '@/components/features/PeoplePage';
import { name } from '@/components/features/PeoplePage';
import type { Pin } from './store';

/** The opt-in fields the map reads; absent today (a profile setting would add them). */
export interface SharedLocation { share_location?: boolean | null; share_lat?: number | null; share_lng?: number | null; share_label?: string | null; share_updated_at?: string | null }
export type CircleRow = Member & SharedLocation;

export const sharesLocation = (m: CircleRow) =>
  m.state === 'connected' && m.share_location === true && Number.isFinite(m.share_lat) && Number.isFinite(m.share_lng);

export function circlePins(rows: CircleRow[]): Pin[] {
  return rows.filter(sharesLocation).map(m => ({
    id: `circle-${m.id}`, kind: 'circle', label: name(m), lat: m.share_lat!, lng: m.share_lng!,
    sub: [m.share_label, 'Shared with your circle'].filter(Boolean).join(' · '),
  }));
}

export type CircleLoad = { pins: Pin[]; note: string; connected: number };
export async function loadCircle(): Promise<CircleLoad> {
  if (!getSession()) return { pins: [], connected: 0, note: 'Sign in to see your circle on the map.' };
  const rows = await rpc<CircleRow[]>('student_directory');
  const connected = rows.filter(r => r.state === 'connected').length, pins = circlePins(rows);
  const note = !connected ? 'You have no connections yet.'
    : !pins.length ? `None of your ${connected} connection${connected === 1 ? '' : 's'} share${connected === 1 ? 's' : ''} a location.`
    : `${pins.length} of ${connected} connections share a location.`;
  return { pins, connected, note };
}
