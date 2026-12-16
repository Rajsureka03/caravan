import type { SampleStudent } from '@/lib/samples/social';
import { ARRIVAL_LABEL, type StudentProfile } from '@/lib/profile/types';
import type { EventItem, Ranked, Signals, SocialGroup } from './types';

/** Boroughs and college towns roll up to the metro events are listed under. */
const METRO: Record<string, string> = {
  brooklyn: 'new york', queens: 'new york', manhattan: 'new york', bronx: 'new york', 'new york city': 'new york', nyc: 'new york',
  cambridge: 'boston', somerville: 'boston', berkeley: 'san francisco', oakland: 'san francisco', decatur: 'atlanta',
};
export function metroOf(city: string | null | undefined): string | null {
  const c = (city ?? '').split(',')[0]!.trim().toLowerCase();
  return c ? METRO[c] ?? c : null;
}

/** Reads what Discover needs from a profile. Every field is optional; `missing` lists what would improve the picks. */
export function signalsFrom(p: StudentProfile | null | undefined): Signals {
  const stage = p?.arrival?.stage ?? null, country = p?.roots?.home_country?.trim() || null;
  const metro = metroOf(p?.university?.campus_city), interests = p?.interests ?? [];
  const missing: Signals['missing'] = [];
  if (!stage) missing.push('arrival stage');
  if (!country) missing.push('home country');
  if (!metro) missing.push('campus city');
  if (!interests.length) missing.push('interests');
  return {
    stage, country, metro, interests, missing,
    homeCity: p?.roots?.home_city?.trim() || null, school: p?.university?.name?.trim() || null,
    major: p?.academics?.major?.trim() || null, budgetMax: p?.budget?.monthly_max ?? null,
  };
}

const lc = (s: string) => s.toLowerCase();
const has = (xs: string[], v: string | null) => !!v && xs.some(x => lc(x) === lc(v));
const sharedInterest = (xs: string[], mine: string[]) => xs.find(x => has(mine, x)) ?? null;

/**
 * Events: stage first (what matters this month), then home country, interests and city. Online events count as local.
 * Events in another city are dropped once we know the student's city. Ties go to the sooner event.
 */
export function rankEvents(events: EventItem[], s: Signals, now = Date.now()): Ranked<EventItem>[] {
  return events
    .filter(e => +new Date(e.when) > now && (!s.metro || e.city === null || e.city === s.metro))
    .map(e => {
      const stage = !!s.stage && e.stages.includes(s.stage), country = has(e.countries, s.country), interest = sharedInterest(e.interests, s.interests);
      const local = !!s.metro && e.city === s.metro;
      const score = (stage ? 4 : 0) + (country ? 3 : 0) + (interest ? 2 : 0) + (local ? 1 : 0);
      const reason = stage ? ARRIVAL_LABEL[s.stage!] : country ? `From ${s.country}` : interest ? interest : local ? 'Near campus' : null;
      return { item: e, reason, score };
    })
    .sort((a, b) => b.score - a.score || +new Date(a.item.when) - +new Date(b.item.when));
}

/** Arrival-stage events only (orientation, workshops, housing mixers timed to where the student is in the move). */
export const stageEvents = (events: EventItem[], s: Signals, now = Date.now()) =>
  s.stage ? rankEvents(events.filter(e => e.stages.includes(s.stage!)), s, now) : [];

/** Groups: home country, city, stage and interests; without signals, the biggest open groups. */
export function rankGroups(groups: SocialGroup[], s: Signals): Ranked<SocialGroup>[] {
  return groups
    .filter(g => !s.metro || g.city === null || g.city === s.metro)
    .map(g => {
      const country = has(g.countries, s.country), stage = !!s.stage && g.stages.includes(s.stage), interest = sharedInterest(g.interests, s.interests);
      const local = !!s.metro && g.city === s.metro;
      const score = (country ? 3 : 0) + (stage ? 2 : 0) + (interest ? 2 : 0) + (local ? 1 : 0);
      const reason = country ? `From ${s.country}` : stage ? ARRIVAL_LABEL[s.stage!] : interest ? interest : local ? 'Near campus' : null;
      return { item: g, reason, score };
    })
    .sort((a, b) => b.score - a.score || b.item.members - a.item.members);
}

/**
 * Ambassadors: current students and alumni who made the same move (same country or home city), ideally to the same city
 * or school. Incoming and prospective students haven't walked the path yet, so they're left out.
 */
export function rankAmbassadors(people: SampleStudent[], s: Signals): Ranked<SampleStudent>[] {
  return people
    .filter(p => p.cohort === 'current' || p.cohort === 'alumni')
    .map(p => {
      const country = has([p.country], s.country), home = has([p.from], s.homeCity), local = !!s.metro && metroOf(p.city) === s.metro;
      const school = !!s.school && lc(p.school) === lc(s.school);
      const score = (country ? 3 : 0) + (home ? 2 : 0) + (school ? 2 : 0) + (local ? 1 : 0);
      const reason = home ? `Also from ${p.from}` : country ? `Also from ${p.country}` : school ? `Also at ${p.school}` : local ? `Also in ${p.city}` : null;
      return { item: p, reason, score };
    })
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
}
