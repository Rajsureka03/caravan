/**
 * People matching (Dec 15, 2026 spec "user-location-first people search"). Caravan members and records from LinkedIn
 * providers (lib/linkedin/providers.ts) are normalised into one CandidateMatchProfile and scored by the same rules:
 * location (the MEMBER'S OWN location by default, never their school's), school, major, graduation year, shared interests,
 * and the background the prompt asks for ("from Nigeria", "speaks Hindi", "seniors in CS", "alumni"). Every point comes
 * with a plain-words reason. Missing facts score nothing: they never count against a person. Pure: no network, no React.
 */
import { peopleWant, type PeopleWant } from '@/components/chat/intents';

export type CandidateSource = 'caravan' | 'linkedin_import' | 'linkedin_oauth' | 'compleadly' | 'partner';
export const SOURCE_LABEL: Record<CandidateSource, string> = {
  caravan: 'On Caravan', linkedin_import: 'Your LinkedIn connections', linkedin_oauth: 'LinkedIn', compleadly: 'CompLeadly', partner: 'Partner directory',
};

/** One person who could be a match, wherever they came from. Unknown facts are null, never guessed. */
export interface CandidateMatchProfile {
  key: string; source: CandidateSource; name: string; headline: string | null;
  city: string | null; school: string | null; schoolId: number | null; major: string | null; gradYear: number | null;
  country: string | null; languages: string[]; interests: string[];
  /** student | alum | prospective | professional, when known */ stage: string | null;
  /** Caravan members: their member id and connection state; others: a profile link to open. */
  memberId?: string; state?: 'connected' | 'incoming' | 'pending' | 'none'; requestId?: string | null; avatarUrl?: string | null; verified?: boolean; url?: string | null;
}

/** The member doing the search, as far as their profile says. */
export interface Seeker { city: string | null; school: string | null; schoolId: number | null; major: string | null; gradYear: number | null; country: string | null; languages: string[]; interests: string[] }

/** Where to look. `own`: the member's own location (default); `prompt`: a place they typed; `remote`: anywhere. */
export interface LocationContext { mode: 'own' | 'prompt' | 'remote' | 'unknown'; city: string | null; from: 'prompt' | 'device' | 'profile' | null }

/** What the prompt asks for beyond location: the older people rules plus major, graduation year and stage. */
export interface DesiredBackground extends PeopleWant { major?: string; gradYear?: number; stage?: 'alum' | 'prospective' | 'student' | 'senior' }

const low = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();
const cityKey = (s: string | null | undefined) => low(s).split(',')[0]!.replace(/\b(city|metro|area)\b/g, '').replace(/\s+/g, ' ').trim();
const title = (s: string) => s.replace(/(^|\s)\p{Ll}/gu, c => c.toUpperCase());
export const sameCity = (a: string | null | undefined, b: string | null | undefined) => !!cityKey(a) && cityKey(a) === cityKey(b);

const REMOTE = /\b(remote|remotely|online|virtual|virtually|anywhere|any city|everywhere|video call)\b/i;
/** "in Boston", "near Atlanta", "around New York", "based in San Jose". Not "from …": that's where someone is from. */
const PLACE = /\b(?:in|near|around|based in|living in|who live in|close to)\s+((?:[A-Z][\p{L}.'-]+)(?:\s+[A-Z][\p{L}.'-]+){0,2})/u;
const NOT_PLACES = /^(Computer|Science|Engineering|Business|Math|Mathematics|Physics|Chemistry|Biology|Economics|Data|Design|Hindi|Tamil|English|Spanish|Mandarin|Common|My|The|Same|Caravan)\b/;

/** Where to look: a place typed in the prompt, "remote/online", else the member's own location (device tap, then profile). */
export function resolveLocation(query: string, own: { device: string | null; profile: string | null }, want: PeopleWant = peopleWant(query)): LocationContext {
  if (REMOTE.test(query)) return { mode: 'remote', city: null, from: null };
  const m = query.match(PLACE);
  if (m && !NOT_PLACES.test(m[1]!) && low(m[1]) !== low(want.country)) return { mode: 'prompt', city: m[1]!, from: 'prompt' };
  if (own.device) return { mode: 'own', city: own.device, from: 'device' };
  if (own.profile) return { mode: 'own', city: own.profile, from: 'profile' };
  return { mode: 'unknown', city: null, from: null };
}

/** The background a prompt asks for. */
export function desiredBackground(query: string): DesiredBackground {
  const t = ` ${query.toLowerCase()} `, w: DesiredBackground = peopleWant(query);
  const major = query.match(/\b(?:studying|majoring in|major in|students? in|in the)\s+([A-Za-z][A-Za-z &]{1,40}?)(?:\s+(?:at|in|near|from|who|program|major)\b|$)/i)?.[1]
    ?? query.match(/\b([A-Za-z][A-Za-z ]{1,30}?)\s+(?:majors?|students|grads?)\b/i)?.[1];
  const place = query.match(PLACE)?.[1];
  const isPlace = !!major && !!place && !NOT_PLACES.test(place) && low(place) === low(major);
  if (major && !isPlace && !/^(international|other|the|some|new|fellow|prospective|grad|graduate|indian|chinese|students?)$/i.test(major.trim())) w.major = major.trim();
  const yr = t.match(/\b(?:class of|graduating in|grad(?:uating)? year|'|’)\s?(20\d{2}|\d{2})\b/);
  if (yr) w.gradYear = Number(yr[1]!.length === 2 ? `20${yr[1]}` : yr[1]);
  if (/\b(alumni|alum|alums|graduates|graduated|working professionals?|mentors?)\b/.test(t)) w.stage = 'alum';
  else if (/\b(prospective|admitted|incoming|applying|applicants?|future students?)\b/.test(t)) w.stage = 'prospective';
  else if (/\b(seniors?|upperclassm[ae]n|final year)\b/.test(t)) w.stage = 'senior';
  return w;
}

export const WEIGHTS = { location: 3, background: 3, school: 2, major: 2, gradYear: 1, interest: 1, interestMax: 3, language: 1 } as const;
export interface ScoredCandidate { c: CandidateMatchProfile; score: number; reasons: string[]; meetsAsk: boolean }

/** One candidate against the seeker, the location and what the prompt asked for. */
export function scoreCandidate(c: CandidateMatchProfile, me: Seeker | null, loc: LocationContext, want: DesiredBackground, nowYear = new Date().getFullYear()): ScoredCandidate {
  let score = 0; const reasons: string[] = []; let meetsAsk = true;
  const add = (n: number, why: string) => { score += n; reasons.push(why); };
  // Location: the member's own (or the typed place). Remote: location doesn't matter.
  if (loc.city && loc.mode !== 'remote' && sameCity(c.city, loc.city)) add(WEIGHTS.location, loc.mode === 'prompt' ? `In ${title(cityKey(loc.city))}` : `Near you in ${title(cityKey(loc.city))}`);
  // A place typed in the prompt is asked for: people known to live elsewhere drop out; unknown cities stay, ranked lower.
  else if (loc.mode === 'prompt' && c.city) meetsAsk = false;
  // What the prompt asked for: each asked-for fact must hold, and counts most.
  if (want.country) { if (low(c.country) === low(want.country)) add(WEIGHTS.background, `From ${c.country}`); else meetsAsk = false; }
  if (want.sameCountry) { if (me?.country && low(c.country) === low(me.country)) add(WEIGHTS.background, `Also from ${c.country}`); else meetsAsk = false; }
  if (want.language) { if (c.languages.map(low).includes(low(want.language))) add(WEIGHTS.background, `Speaks ${want.language}`); else meetsAsk = false; }
  if (want.major) { if (c.major && low(c.major).includes(low(want.major))) add(WEIGHTS.background, `Studies ${c.major}`); else meetsAsk = false; }
  if (want.gradYear) { if (c.gradYear === want.gradYear) add(WEIGHTS.background, `Class of ${c.gradYear}`); else meetsAsk = false; }
  if (want.stage) {
    const st = want.stage === 'alum' ? c.stage === 'alum' || c.stage === 'professional' || (c.gradYear != null && c.gradYear < nowYear)
      : want.stage === 'prospective' ? c.stage === 'prospective'
      : want.stage === 'senior' ? c.gradYear === nowYear || c.gradYear === nowYear + 1 : c.stage === 'student';
    if (st) add(WEIGHTS.background, want.stage === 'alum' ? 'Graduated' : want.stage === 'prospective' ? 'Prospective student' : 'Final year'); else meetsAsk = false;
  }
  if (want.hobby) {
    const h = low(want.hobby).replace(/s$/, '');
    const hit = c.interests.find(x => low(x).includes(h));
    if (hit) add(WEIGHTS.background, `Into ${hit}`); else meetsAsk = false;
  }
  if (want.name && !low(c.name).startsWith(low(want.name))) meetsAsk = false;
  // Close matches with the seeker's own profile.
  if (me) {
    if ((me.schoolId && c.schoolId === me.schoolId) || (me.school && c.school && low(c.school) === low(me.school))) add(WEIGHTS.school, `Same school: ${c.school}`);
    else if (want.sameSchool) meetsAsk = false;
    if (!want.major && me.major && c.major && low(c.major) === low(me.major)) add(WEIGHTS.major, `Same major: ${c.major}`);
    else if (want.sameMajor && !(me.major && c.major && low(c.major) === low(me.major))) meetsAsk = false;
    if (!want.gradYear && me.gradYear && c.gradYear && Math.abs(me.gradYear - c.gradYear) <= 1) add(WEIGHTS.gradYear, me.gradYear === c.gradYear ? `Class of ${c.gradYear} too` : `Class of ${c.gradYear}`);
    if (!want.country && !want.sameCountry && me.country && low(c.country) === low(me.country)) add(WEIGHTS.gradYear, `Also from ${c.country}`);
    const mine = new Set(me.interests.map(low));
    const both = c.interests.filter(x => mine.has(low(x))).slice(0, WEIGHTS.interestMax);
    for (const x of both) add(WEIGHTS.interest, `Both into ${x}`);
    const langs = new Set(me.languages.map(low).filter(l => l !== 'english'));
    const l = c.languages.find(x => langs.has(low(x)));
    if (l && !want.language) add(WEIGHTS.language, `Both speak ${l}`);
  }
  return { c, score, reasons, meetsAsk };
}

/** Everyone who meets the prompt, best match first; Caravan members before imported records on a tie. */
export function rankCandidates(cs: CandidateMatchProfile[], me: Seeker | null, loc: LocationContext, want: DesiredBackground): ScoredCandidate[] {
  const seen = new Set<string>();
  return cs
    .filter(c => { const k = `${low(c.name)}|${low(c.school)}`; if (c.source !== 'caravan' && seen.has(k)) return false; seen.add(k); return true; })
    .map(c => scoreCandidate(c, me, loc, want))
    .filter(s => s.meetsAsk)
    .sort((a, b) => b.score - a.score || (a.c.source === 'caravan' ? -1 : 0) - (b.c.source === 'caravan' ? -1 : 0));
}

/* ---------------------------------------------------------------- normalising Caravan members */

export interface DirectoryRow {
  id: string; first_name: string | null; last_name: string | null; segment?: string | null; arrival_status?: string | null; country: string | null;
  home_city?: string | null; current_city: string | null; school: string | null; school_unitid: number | null; degree?: string | null; grad_year: string | null;
  major: string | null; field?: string | null; avatar_url: string | null; bio?: string | null; interests: string[] | null; hobbies?: string[] | null; languages: string[] | null;
  verified: boolean; state: 'connected' | 'incoming' | 'pending' | 'none'; request_id: string | null; hidden: boolean; linkedin_url?: string | null;
}
const year = (s: string | null | undefined) => { const m = (s ?? '').match(/20\d{2}/); return m ? Number(m[0]) : null; };
const stageOf = (segment: string | null | undefined, arrival: string | null | undefined) => {
  const s = low(`${segment ?? ''} ${arrival ?? ''}`);
  return /alum|graduat/.test(s) ? 'alum' : /prospect|applying|admitted|incoming|planning/.test(s) ? 'prospective' : /professional|work/.test(s) ? 'professional' : s ? 'student' : null;
};
export function fromDirectory(r: DirectoryRow): CandidateMatchProfile {
  return {
    key: `caravan:${r.id}`, source: 'caravan', name: [r.first_name, r.last_name].filter(Boolean).join(' ').trim() || 'Caravan member',
    headline: [r.major, r.school].filter(Boolean).join(' · ') || null, city: r.current_city || null, school: r.school, schoolId: r.school_unitid,
    major: r.major || r.field || null, gradYear: year(r.grad_year), country: r.country, languages: r.languages ?? [],
    interests: [...(r.interests ?? []), ...(r.hobbies ?? [])], stage: stageOf(r.segment, r.arrival_status),
    memberId: r.id, state: r.state, requestId: r.request_id, avatarUrl: r.avatar_url, verified: r.verified, url: r.linkedin_url ?? null,
  };
}
