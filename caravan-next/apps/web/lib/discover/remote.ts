'use client';
import { useEffect, useState } from 'react';
import { useSession } from '@/lib/auth';
import { rpc, select, SbError } from '@/lib/sb';

/** A Supabase function or table that isn't installed yet (or Supabase is off): fall back to the Sample data. */
const notInstalled = (e: unknown) => e instanceof SbError && (e.code === 'off' || e.status === 404 || /PGRST202|could not find the function|schema cache/i.test(e.code));
import type { ArrivalStage } from '@/lib/profile/types';
import { metroOf } from './personalize';
import { SAMPLE_GROUPS, sampleEvents } from './seed';
import type { EventItem, EventKind, Signals, SocialGroup } from './types';

/**
 * Discover's Supabase side (Dec 16, 2026). Two reads, both optional:
 *  - the signed-in member's own `profiles` row (own-row RLS), whose answers win over this device's profile;
 *  - `discover_catalog()` (supabase/migrations/20261216_options_discover.sql) for events and groups.
 * Anything missing (signed out, column or function not installed yet, empty table) falls back to the device profile and
 * the Sample events, so the page never breaks while the SQL is still to be run.
 */
export interface AccountRow {
  country?: string | null; home_city?: string | null; current_city?: string | null; school?: string | null; major?: string | null;
  interests?: string[] | null; arrival_status?: string | null; segment?: string | null; budget_range?: string | null; move_in_month?: string | null;
}

const BASE = 'country,home_city,current_city,school,major,interests,arrival_status,segment';

export function stageOf(status?: string | null, segment?: string | null): ArrivalStage | null {
  const v = (status || segment || '').toLowerCase();
  if (/^(incoming|prospective|admitted|applying|pre-arrival)$/.test(v)) return 'pre-arrival';
  if (/^(arrived|just-arrived|new|first-year)$/.test(v)) return 'just-arrived';
  if (/^(current|enrolled|alumni|settled)$/.test(v)) return 'settled';
  return null;
}

/** Upper bound of the saved budget band, in USD a month. */
export const BUDGET_MAX: Record<string, number> = { 'under-1000': 1000, '1000-1500': 1500, '1500-2000': 2000, '2000-plus': 3000 };

/** The account's answers first, the device profile for anything the account leaves blank. */
export function mergeSignals(local: Signals, row: AccountRow | null): Signals {
  if (!row) return local;
  const t = (v?: string | null) => (v ?? '').trim() || null;
  const stage = stageOf(row.arrival_status, row.segment) ?? local.stage;
  const country = t(row.country) ?? local.country;
  const metro = metroOf(t(row.current_city)) ?? local.metro;
  const interests = row.interests?.length ? row.interests : local.interests;
  const missing: Signals['missing'] = [];
  if (!stage) missing.push('arrival stage');
  if (!country) missing.push('home country');
  if (!metro) missing.push('campus city');
  if (!interests.length) missing.push('interests');
  return {
    stage, country, metro, interests, missing,
    homeCity: t(row.home_city) ?? local.homeCity, school: t(row.school) ?? local.school, major: t(row.major) ?? local.major,
    budgetMax: (row.budget_range ? BUDGET_MAX[row.budget_range] : undefined) ?? local.budgetMax,
  };
}

/** Reads the member's own row. Tries the two new columns first and drops them if the migration isn't applied yet. */
export async function fetchAccountRow(uid: string): Promise<AccountRow | null> {
  const get = (cols: string) => select<AccountRow[]>(`profiles?id=eq.${uid}&select=${cols}`, true).then(r => r[0] ?? null);
  try { return await get(`${BASE},budget_range,move_in_month`); }
  catch (e) { if (e instanceof SbError && e.status === 400) return get(BASE); throw e; }
}

export function useAccountRow(): { row: AccountRow | null; signedIn: boolean } {
  const session = useSession(), uid = session?.user.id ?? null;
  const [row, setRow] = useState<AccountRow | null>(null);
  useEffect(() => {
    let live = true; setRow(null);
    if (uid) fetchAccountRow(uid).then(r => { if (live) setRow(r); }, () => { /* device profile stays in charge */ });
    return () => { live = false; };
  }, [uid]);
  return { row, signedIn: !!uid };
}

interface CatalogRow {
  events: { id: string; title: string; kind: EventKind; metro: string | null; place: string; starts_at: string; going: number; stages: ArrivalStage[]; countries: string[]; interests: string[]; sample: boolean }[];
  groups: { id: string; name: string; blurb: string; members: number; metro: string | null; countries: string[]; interests: string[]; stages: ArrivalStage[]; sample: boolean }[];
}
export interface DiscoverData { events: EventItem[]; groups: SocialGroup[]; live: boolean }

export const sampleData = (): DiscoverData => ({ events: sampleEvents(), groups: SAMPLE_GROUPS, live: false });

export function fromCatalog(c: CatalogRow | null): DiscoverData | null {
  if (!c || !Array.isArray(c.events) || (!c.events.length && !c.groups?.length)) return null;
  return {
    live: true,
    events: c.events.map(e => ({ id: e.id, title: e.title, kind: e.kind, city: e.metro, where: e.place, when: e.starts_at, going: e.going, stages: e.stages, countries: e.countries, interests: e.interests, sample: e.sample })),
    groups: (c.groups ?? []).map(g => ({ id: g.id, name: g.name, blurb: g.blurb, members: g.members, city: g.metro, countries: g.countries, interests: g.interests, stages: g.stages, sample: g.sample })),
  };
}

let cached: Promise<DiscoverData> | null = null;
/** Catalog once per visit; Sample data when the function isn't installed, returns nothing, or the network fails. */
export function loadDiscover(call: () => Promise<CatalogRow> = () => rpc<CatalogRow>('discover_catalog', {}, false)): Promise<DiscoverData> {
  return cached ??= call().then(c => fromCatalog(c) ?? sampleData(), e => { if (!notInstalled(e)) cached = null; return sampleData(); });
}

export function useDiscoverData(): DiscoverData {
  const [d, setD] = useState<DiscoverData>(sampleData);
  useEffect(() => { let live = true; loadDiscover().then(x => { if (live && x.live) setD(x); }); return () => { live = false; }; }, []);
  return d;
}
