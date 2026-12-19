/**
 * Which flag the Welcome back orb shows next (Dec 18, 2026). Weighted toward the home countries most members come from, with
 * room for everyone: about 75% of draws come from tiers 1–2 (tier 1 counts twice as much as tier 2), the rest from tier 3,
 * and no country comes back while it is among the last RECENT shown. Pure: pass `rand` for repeatable tests.
 */
import { COUNTRIES, type Country } from './countries';

export const POPULAR_SHARE = 0.75;
export const RECENT = 12;
const TIER_WEIGHT = { 1: 2, 2: 1, 3: 1 } as const;

function pickWeighted(pool: readonly Country[], rand: () => number): Country {
  const total = pool.reduce((n, c) => n + TIER_WEIGHT[c.tier], 0);
  let r = rand() * total;
  for (const c of pool) { r -= TIER_WEIGHT[c.tier]; if (r < 0) return c; }
  return pool[pool.length - 1]!;
}

export function createFlagCycle(opts: { rand?: () => number; countries?: readonly Country[]; first?: string } = {}) {
  const rand = opts.rand ?? Math.random, all = opts.countries ?? COUNTRIES;
  const recent: string[] = [];
  const remember = (c: Country) => { recent.push(c.code); if (recent.length > Math.min(RECENT, all.length - 1)) recent.shift(); return c; };
  let pending = opts.first ? all.find(c => c.code === opts.first?.toUpperCase()) : undefined;
  return {
    next(): Country {
      if (pending) { const c = pending; pending = undefined; return remember(c); }
      const fresh = all.filter(c => !recent.includes(c.code));
      const popular = fresh.filter(c => c.tier < 3), rest = fresh.filter(c => c.tier === 3);
      const want = rand() < POPULAR_SHARE ? popular : rest;
      return remember(pickWeighted(want.length ? want : fresh, rand));
    },
    recent: () => [...recent],
  };
}
