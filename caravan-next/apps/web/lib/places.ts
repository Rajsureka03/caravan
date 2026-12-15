'use client';
/**
 * Places near a university or city (Dec 16, 2026, option B).
 *
 * Caravan's database knows which Google places are inside an area (2.5 miles around the area's anchor) and how far each
 * one is, but keeps only Google's place IDs (and coordinates for at most 30 days). Names, addresses and links are
 * fetched live from Google when a place is shown, a page at a time, and never saved.
 */
import { rpc } from '@/lib/sb';
import { lib } from '@/lib/maps/loader';

export type PlaceKind = 'restaurant' | 'bakery' | 'bar';
export interface Area { id: string; label: string; anchor_lat: number; anchor_lng: number; radius_m: number; anchor_updated_at: string; place_count: number }
export interface NearRow { place_id: string; lat: number; lng: number; distance_m: number; total: number }
export interface PlaceCard { id: string; name: string; address?: string; type?: string; mapsUri?: string; lat: number; lng: number; distance_m: number }

export const PAGE_SIZE = 10;
export const KIND_LABEL: Record<PlaceKind, [string, string]> = { restaurant: ['restaurant', 'restaurants'], bakery: ['bakery', 'bakeries'], bar: ['bar', 'bars'] };

/** The area a typed place means ("Georgia Tech", "gatech", "tech square"), or null. */
export async function findArea(q: string): Promise<Area | null> {
  try { return (await rpc<Area[]>('search_area_find', { p_q: q }, false))[0] ?? null; } catch { return null; }
}

/** One page of places in an area, nearest to its anchor first, with the total. */
export async function placesNear(area: string, kind: PlaceKind = 'restaurant', offset = 0, limit = PAGE_SIZE): Promise<{ rows: NearRow[]; total: number }> {
  const rows = await rpc<NearRow[]>('places_near', { p_area: area, p_kind: kind, p_limit: limit, p_offset: offset }, false);
  return { rows, total: rows[0]?.total ?? (offset ? -1 : 0) };
}

type AnyObj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Live details for a page of place IDs, through the page's Google Maps key (Place Details). Returns null when Google's
 * place library isn't available, so the screen can say so; a place Google won't describe is left out.
 */
export async function placeCards(rows: NearRow[]): Promise<PlaceCard[] | null> {
  let Place: AnyObj['Place'];
  try { ({ Place } = await lib<AnyObj>('places')); } catch { return null; }
  if (!Place) return null;
  const got = await Promise.all(rows.map(async (r): Promise<PlaceCard | null> => {
    try {
      const p = new Place({ id: r.place_id });
      await p.fetchFields({ fields: ['displayName', 'formattedAddress', 'primaryTypeDisplayName', 'googleMapsURI'] });
      if (!p.displayName) return null;
      return { id: r.place_id, name: p.displayName, address: p.formattedAddress ?? undefined, type: p.primaryTypeDisplayName ?? undefined,
        mapsUri: p.googleMapsURI ?? undefined, lat: r.lat, lng: r.lng, distance_m: r.distance_m };
    } catch { return null; }
  }));
  return got.filter((x): x is PlaceCard => !!x);
}

/** "1.2 mi", "0.3 mi", "450 ft". */
export function miles(m: number): string {
  const mi = m / 1609.344;
  return mi < 0.1 ? `${Math.max(50, Math.round(m * 3.28084 / 50) * 50)} ft` : `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi`;
}
