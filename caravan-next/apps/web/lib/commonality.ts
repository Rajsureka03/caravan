/**
 * What two members have in common, from what each wrote on their own profile (never guessed from a name or photo).
 * Used by Ask Caravan's people answer: the question's filters first, then the most things in common.
 */
import type { PeopleWant } from '@/components/chat/intents';

export interface Facts {
  id?: string; country: string | null; school: string | null; school_unitid: number | null; major: string | null; field?: string | null;
  languages: string[] | null; interests: string[] | null; hobbies?: string[] | null; open_to?: string[] | null; ask_me_about?: string[] | null;
  home_city?: string | null; current_city?: string | null;
}

const low = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();
const list = (a: (string | null | undefined)[] | null | undefined) => (a ?? []).map(low).filter(Boolean);
const title = (s: string) => s.replace(/(^|\s)\p{Ll}/gu, c => c.toUpperCase());

/** Plain-words reasons, strongest first: "From India", "Georgia Tech", "Computer Science", "Speaks Hindi", "Hiking". */
export function shared(me: Facts | null, m: Facts): string[] {
  if (!me) return [];
  const out: string[] = [];
  if (me.country && low(me.country) === low(m.country)) out.push(`From ${m.country}`);
  if (me.school_unitid && me.school_unitid === m.school_unitid) out.push(m.school ?? 'Same school');
  if (me.major && low(me.major) === low(m.major)) out.push(m.major!);
  else if (me.field && low(me.field) === low(m.field)) out.push(m.field!);
  const langs = list(me.languages).filter(l => l !== 'english');
  for (const l of list(m.languages)) if (langs.includes(l)) out.push(`Speaks ${title(l)}`);
  const mine = new Set([...list(me.interests), ...list(me.hobbies)]);
  for (const h of new Set([...list(m.interests), ...list(m.hobbies)])) if (mine.has(h)) out.push(title(h));
  return out;
}

/** True when the member meets everything the question asked for. */
export function meets(me: Facts | null, m: Facts, w: PeopleWant): boolean {
  if (w.country && low(m.country) !== low(w.country)) return false;
  if (w.sameCountry && (!me?.country || low(m.country) !== low(me.country))) return false;
  if (w.sameSchool && (!me?.school_unitid || m.school_unitid !== me.school_unitid)) return false;
  if (w.sameMajor && (!me?.major || low(m.major) !== low(me.major))) return false;
  if (w.language && !list(m.languages).includes(low(w.language))) return false;
  if (w.openTo && !list(m.open_to).includes(w.openTo)) return false;
  if (w.hobby) {
    const h = low(w.hobby).replace(/s$/, '');
    if (![...list(m.interests), ...list(m.hobbies), ...list(m.ask_me_about)].some(x => x.includes(h))) return false;
  }
  return true;
}

/** The question's matches, most in common first. A name filter (connect with Priya) matches first names. */
export function rankPeople<T extends Facts & { first_name?: string | null }>(rows: T[], me: Facts | null, w: PeopleWant) {
  return rows
    .filter(m => meets(me, m, w) && (!w.name || low(m.first_name).startsWith(low(w.name))))
    .map(m => ({ m, common: shared(me, m) }))
    .sort((a, b) => b.common.length - a.common.length);
}

/** What the question needs from the member's own profile that isn't there yet. */
export function missingForWant(me: Facts | null, w: PeopleWant): string | null {
  if (w.sameCountry && !me?.country) return 'home country';
  if (w.sameSchool && !me?.school_unitid) return 'school';
  if (w.sameMajor && !me?.major) return 'major';
  return null;
}
