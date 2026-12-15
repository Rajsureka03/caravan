/**
 * People for universal search (Dec 14, 2026).
 *
 * Caravan members come from the live database's `student_directory()`, called with the member's own sign-in token. That
 * function already applies each person's "show me to other members" switch, only answers signed-in members, and shows a
 * last name in full only to connections. Nothing here widens that.
 *
 * Matching only reads what people wrote on their own profile: school, major, country, languages, city, interests, what
 * they're open to and "ask me about". A name is compared only when the searcher typed that name. Country and language
 * filters are never guessed from a name, photo or location.
 */
import type { Criteria } from './criteria';

export interface DirectoryRow {
  id: string; first_name: string | null; last_name: string | null; segment: string | null; arrival_status: string | null;
  country: string | null; home_city: string | null; current_city: string | null; school: string | null; school_unitid: number | null;
  degree: string | null; grad_year: string | null; major: string | null; field: string | null; avatar_url: string | null; bio: string | null;
  ask_me_about: string[] | null; open_to: string[] | null; interests: string[] | null; hobbies: string[] | null; orgs: string[] | null;
  languages: string[] | null; contact_handle: string | null; verified: boolean; state: string; request_id: string | null; request_note: string | null; hidden: boolean;
}

export interface PersonHit {
  kind: 'member';
  id: string; name: string; school: string | null; major: string | null; gradYear: string | null; country: string | null;
  city: string | null; languages: string[]; askMeAbout: string[]; openTo: string[]; verified: boolean; avatarUrl: string | null;
  connection: 'connected' | 'incoming' | 'pending' | 'none';
  /** What matched, in plain words ("Studies Computer Science", "Speaks Hindi"). Only profile facts. */
  matched: string[]; why?: string;
}
export interface PublicProfile {
  kind: 'public';
  name: string; title: string | null; department: string | null; organization: string; url: string; sourceHost: string;
}
export interface PeopleResult {
  signedIn: boolean; exact: PersonHit[]; related: PersonHit[]; publicProfiles: PublicProfile[]; note?: string;
}

const norm = (s: string | null | undefined) => (s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const has = (list: string[] | null | undefined, v: string) => (list || []).some(x => norm(x) === norm(v));

function fields(p: DirectoryRow) {
  return {
    study: norm([p.major, p.field, p.degree].join(' ')),
    about: norm([...(p.interests || []), ...(p.hobbies || []), ...(p.orgs || []), ...(p.ask_me_about || []), ...(p.open_to || []), p.bio, p.school, p.current_city, p.home_city].join(' ')),
    name: norm([p.first_name, p.last_name].join(' ')),
  };
}

const OPEN_TO: Record<string, string> = { roommate: 'roommate', roommates: 'roommate', mentor: 'mentor', mentors: 'mentor', coffee: 'coffee', study: 'study_partner', guide: 'local_guide', arrival: 'arrival' };

/** Applies the criteria to directory rows. Rows the member hid are skipped. */
export function searchPeople(rows: DirectoryRow[], c: Criteria, limits = { exact: 12, related: 6 }): Omit<PeopleResult, 'signedIn' | 'publicProfiles'> {
  const h = c.hard;
  const exact: PersonHit[] = [], related: { p: PersonHit; rank: number }[] = [];
  for (const p of rows) {
    if (p.hidden) continue;
    const f = fields(p), matched: string[] = [];
    let hardOk = true, placeOk = true;
    if (h.school) { const ok = p.school_unitid === h.school.unitid || norm(p.school) === norm(h.school.name); if (ok) matched.push(`At ${h.school.short}`); else placeOk = false; }
    else if (h.city) { const ok = norm(p.current_city).startsWith(norm(h.city.split(',')[0])); if (ok) matched.push(`In ${h.city.split(',')[0]}`); else placeOk = false; }
    if (h.country) { if (norm(p.country) === norm(h.country)) matched.push(`From ${p.country} (on their profile)`); else hardOk = false; }
    if (h.language) { if (has(p.languages, h.language)) matched.push(`Speaks ${h.language}`); else hardOk = false; }
    if (h.major) { if (f.study.includes(norm(h.major)) || norm(h.major).split(' ').every(w => f.study.includes(w))) matched.push(`Studies ${p.major || h.major}`); else hardOk = false; }
    if (!hardOk) continue;
    let hits = 0;
    for (const t of c.terms) {
      const want = OPEN_TO[t];
      if (want && (p.open_to || []).some(o => norm(o).includes(want))) { hits++; matched.push(`Open to ${want.replace('_', ' ')}`); continue; }
      if (f.about.includes(t) || f.study.includes(t)) { hits++; continue; }
      if (t.length >= 3 && f.name.split(' ').includes(t)) { hits++; matched.push('Name matches'); }
    }
    const hit: PersonHit = {
      kind: 'member', id: p.id, name: [p.first_name, p.last_name].filter(Boolean).join(' ').trim() || 'Caravan member', school: p.school, major: p.major,
      gradYear: p.grad_year, country: p.country, city: p.current_city, languages: (p.languages || []).slice(0, 4), askMeAbout: (p.ask_me_about || []).slice(0, 3),
      openTo: (p.open_to || []).slice(0, 3), verified: !!p.verified, avatarUrl: p.avatar_url,
      connection: (['connected', 'incoming', 'pending'].includes(p.state) ? p.state : 'none') as PersonHit['connection'], matched: [...new Set(matched)].slice(0, 3),
    };
    const topicAll = !c.terms.length || hits === c.terms.length;
    if (placeOk && topicAll) exact.push(hit);
    else if (placeOk && hits > 0) related.push({ p: { ...hit, why: `Matches ${hits} of ${c.terms.length} search words` }, rank: hits });
    else if (!placeOk && topicAll && h.school) related.push({ p: { ...hit, why: `Not at ${h.school.short}` }, rank: 0.5 });
  }
  related.sort((a, b) => b.rank - a.rank);
  return { exact: exact.slice(0, limits.exact), related: related.slice(0, limits.related).map(r => r.p) };
}

/** Calls the live directory with the member's own token. 401 → not signed in (the function returns nothing without a user). */
export async function loadDirectory(env: { SUPABASE_URL: string; SUPABASE_ANON: string }, token: string | null, fetcher: typeof fetch = fetch): Promise<DirectoryRow[] | null> {
  if (!token) return null;
  const r = await fetcher(`${env.SUPABASE_URL}/rest/v1/rpc/student_directory`, {
    method: 'POST', headers: { apikey: env.SUPABASE_ANON, authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: '{}',
  });
  if (r.status === 401 || r.status === 403) return null;
  if (!r.ok) throw new Error('directory_' + r.status);
  return (await r.json()) as DirectoryRow[];
}
