/**
 * Query understanding for universal search (Dec 14, 2026): which categories a query asks for (several at once is fine),
 * which constraints are hard filters, and how a follow-up ("only free ones", "what about next weekend?") reuses the
 * previous criteria. Deterministic on purpose: the same words always give the same filters, costs nothing, and never
 * guesses anything about a person.
 *
 * Privacy rule: nationality, language, religion and culture are only ever matched against what a member wrote on their
 * own profile (country, languages). Nothing here looks at names, photos or locations to decide who someone is.
 */

export const CATEGORIES = ['people', 'events', 'immigration', 'general'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface School { unitid: number; name: string; short: string; city: string; state: string; domain: string | null }

export interface Hard {
  free?: true;
  online?: boolean;
  /** ISO instants, inclusive window. */
  from?: string; to?: string; when?: string;
  school?: School;
  /** "Atlanta, GA": a pipeline city key. */
  city?: string;
  /** English country name, as members write it on their profile ("India"). */
  country?: string;
  language?: string;
  major?: string;
}

export interface Criteria {
  /** The query as typed (the last one, for follow-ups). */
  text: string;
  categories: Category[];
  /** Topic words left after filters are taken out. */
  terms: string[];
  hard: Hard;
}

/* ------------------------------------------------------------------ vocabulary */

const IMMIGRATION = /\b(visas?|f-?1|j-?1|m-?1|h-?1b|h1-?b|opt|cpt|stem opt|green card|i-?20|i-?94|i-?983|i-?765|ds-?2019|ds-?160|sevis|sevp|ead|uscis|cap[- ]gap|grace period|change of status|unemployment days|reinstatement|travel signature|re-?entry|work authori[sz]ation|work permit|dso|social security number|ssn|itin|immigration|status (?:expire|violation)|out of status|day[- ]?1 cpt|o-?1|l-?1|tn visa|asylum|naturali[sz]ation|citizenship)\b/i;
const EVENTS = /\b(events?|happening|things to do|what'?s on|meetups?|part(?:y|ies)|festivals?|concerts?|shows?|workshops?|career fairs?|job fairs?|hackathons?|mixers?|socials?|celebrations?|celebrate|gatherings?|game nights?|open mic|networking nights?|watch party|potlucks?|diwali|holi|navratri|garba|eid|iftar|ramadan|lunar new year|chinese new year|mid-?autumn|nowruz|day of the dead|dia de los muertos|carnival|hanukkah|christmas|kwanzaa|thanksgiving|pride|tonight|this weekend|next weekend)\b/i;
const PEOPLE = /\b(people|students?|members?|classmates?|roommates?|room-?mates?|friends?|someone|anyone|who (?:is|are|speaks?)|mentors?|alumni|grads?|peers?|connect with|meet (?:other|new|some)|buddies|buddy|community members|speakers? of|professors?|faculty|researchers?|advisors?|lab members)\b/i;
const QUESTION = /^(how|what|where|when|why|which|can|could|should|do|does|is|are|will|would|am i|tell me|explain|help)\b|\?\s*$/i;
const PUBLIC_ROLE = /\b(professors?|faculty|researchers?|lab|labs|advisors?|principal investigator|pi)\b/i;

/** Demonym or country word → the country name members pick on their profile. Kept short and explicit. */
const COUNTRY: Record<string, string> = {
  indian: 'India', india: 'India', chinese: 'China', china: 'China', korean: 'South Korea', korea: 'South Korea', japanese: 'Japan', japan: 'Japan',
  vietnamese: 'Vietnam', vietnam: 'Vietnam', filipino: 'Philippines', filipina: 'Philippines', philippines: 'Philippines', thai: 'Thailand', thailand: 'Thailand',
  indonesian: 'Indonesia', indonesia: 'Indonesia', malaysian: 'Malaysia', malaysia: 'Malaysia', singaporean: 'Singapore', singapore: 'Singapore',
  pakistani: 'Pakistan', pakistan: 'Pakistan', bangladeshi: 'Bangladesh', bangladesh: 'Bangladesh', nepali: 'Nepal', nepalese: 'Nepal', nepal: 'Nepal',
  'sri lankan': 'Sri Lanka', 'sri lanka': 'Sri Lanka', taiwanese: 'Taiwan', taiwan: 'Taiwan', iranian: 'Iran', iran: 'Iran', turkish: 'Turkey', turkey: 'Turkey',
  saudi: 'Saudi Arabia', 'saudi arabia': 'Saudi Arabia', egyptian: 'Egypt', egypt: 'Egypt', nigerian: 'Nigeria', nigeria: 'Nigeria', ghanaian: 'Ghana', ghana: 'Ghana',
  kenyan: 'Kenya', kenya: 'Kenya', ethiopian: 'Ethiopia', ethiopia: 'Ethiopia', 'south african': 'South Africa', 'south africa': 'South Africa',
  mexican: 'Mexico', mexico: 'Mexico', brazilian: 'Brazil', brazil: 'Brazil', colombian: 'Colombia', colombia: 'Colombia', peruvian: 'Peru', peru: 'Peru',
  chilean: 'Chile', chile: 'Chile', argentinian: 'Argentina', argentine: 'Argentina', argentina: 'Argentina', venezuelan: 'Venezuela', venezuela: 'Venezuela',
  canadian: 'Canada', canada: 'Canada', british: 'United Kingdom', uk: 'United Kingdom', french: 'France', france: 'France', german: 'Germany', germany: 'Germany',
  italian: 'Italy', italy: 'Italy', spanish: 'Spain', spain: 'Spain', russian: 'Russia', russia: 'Russia', ukrainian: 'Ukraine', ukraine: 'Ukraine',
  polish: 'Poland', poland: 'Poland', greek: 'Greece', greece: 'Greece', israeli: 'Israel', israel: 'Israel', lebanese: 'Lebanon', lebanon: 'Lebanon',
  jordanian: 'Jordan', jordan: 'Jordan', australian: 'Australia', australia: 'Australia', jamaican: 'Jamaica', jamaica: 'Jamaica', haitian: 'Haiti', haiti: 'Haiti',
};
/** Language words members write on their profile. */
const LANGUAGE: Record<string, string> = {
  hindi: 'Hindi', tamil: 'Tamil', telugu: 'Telugu', bengali: 'Bengali', bangla: 'Bengali', marathi: 'Marathi', gujarati: 'Gujarati', punjabi: 'Punjabi', urdu: 'Urdu',
  kannada: 'Kannada', malayalam: 'Malayalam', mandarin: 'Mandarin', cantonese: 'Cantonese', chinese: 'Chinese', korean: 'Korean', japanese: 'Japanese', vietnamese: 'Vietnamese',
  tagalog: 'Tagalog', thai: 'Thai', indonesian: 'Indonesian', arabic: 'Arabic', farsi: 'Persian', persian: 'Persian', turkish: 'Turkish', hebrew: 'Hebrew',
  swahili: 'Swahili', amharic: 'Amharic', yoruba: 'Yoruba', igbo: 'Igbo', hausa: 'Hausa', spanish: 'Spanish', portuguese: 'Portuguese', french: 'French',
  german: 'German', italian: 'Italian', russian: 'Russian', ukrainian: 'Ukrainian', polish: 'Polish', greek: 'Greek', nepali: 'Nepali', english: 'English',
};
const MAJORS: [RegExp, string][] = [
  [/\b(cs|comp ?sci|computer science)\b/i, 'Computer Science'], [/\b(ece|electrical(?: and computer)? engineering|ee)\b/i, 'Electrical Engineering'],
  [/\b(mechanical engineering|meche|mech e)\b/i, 'Mechanical Engineering'], [/\b(civil engineering)\b/i, 'Civil Engineering'],
  [/\b(chemical engineering|chbe|chem e)\b/i, 'Chemical Engineering'], [/\b(industrial engineering|ise|isye)\b/i, 'Industrial Engineering'],
  [/\b(aerospace(?: engineering)?|aero)\b/i, 'Aerospace Engineering'], [/\b(biomedical engineering|bme)\b/i, 'Biomedical Engineering'],
  [/\b(data science)\b/i, 'Data Science'], [/\b(mba|business administration)\b/i, 'Business'], [/\b(economics|econ)\b/i, 'Economics'],
  [/\b(mathematics|math)\b/i, 'Mathematics'], [/\b(physics)\b/i, 'Physics'], [/\b(chemistry)\b/i, 'Chemistry'], [/\b(biology|bio)\b/i, 'Biology'],
  [/\b(public health)\b/i, 'Public Health'], [/\b(architecture)\b/i, 'Architecture'], [/\b(finance)\b/i, 'Finance'], [/\b(law|jd|llm)\b/i, 'Law'],
  [/\b(nursing)\b/i, 'Nursing'], [/\b(psychology|psych)\b/i, 'Psychology'], [/\b(design|hci)\b/i, 'Design'],
];

const STOP = new Set(('a an and are around as at be been best by can could do does find for from get give go going got has have help how i in into is it its ' +
  'just like looking me meet my near nearby need of on one ones only or other our out over please recommend show some something that the their them there these ' +
  'they things this those to up us want was we what whats when where which who will with would you your any anything all also about after before during ' +
  'events event happening people students student members member list find me tell more new other others less some next weekend weekends week today tonight ' +
  'tomorrow month free online virtual person inperson campus near around around here there college university school speak speaks speaking speakers ' +
  'major majors studying study studies grads grad alumni classmates someone anyone friends friend connect see happening upcoming coming soon soonest ' +
  'players player fans fan lovers lover enthusiasts folks like likes love into interested ' +
  'cheap no cost costs paid price prices fee fees what\'s whats let lets ok okay instead too again just answer question questions').split(' '));

/* ------------------------------------------------------------------ helpers */

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, "'");
const words = (s: string) => norm(s).replace(/[^a-z0-9'\- ]+/g, ' ').split(/\s+/).filter(Boolean);

function findPhrase(q: string, dict: Record<string, string>): { key: string; value: string } | null {
  const n = ' ' + norm(q).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  let best: { key: string; value: string } | null = null;
  for (const [k, v] of Object.entries(dict)) if (n.includes(' ' + k + ' ') && (!best || k.length > best.key.length)) best = { key: k, value: v };
  return best;
}

/* ------------------------------------------------------------------ dates (member's local time) */

const DAY = 86_400_000;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** `off` = minutes east of UTC (-new Date().getTimezoneOffset()). Works in a shifted clock where getUTC* reads local time. */
export function dateWindow(q: string, now: Date, off: number): { from: string; to: string; when: string } | null {
  const n = norm(q), L = new Date(now.getTime() + off * 60_000);
  const sod = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const back = (d: Date) => new Date(d.getTime() - off * 60_000).toISOString();
  const today = sod(L), dow = L.getUTCDay();
  const win = (a: Date, b: Date, when: string) => ({ from: back(a.getTime() < L.getTime() ? L : a), to: back(b), when });
  const endOf = (d: Date) => new Date(d.getTime() + DAY - 1);
  if (/\b(today|tonight|this evening)\b/.test(n)) return win(L, endOf(today), /tonight|evening/.test(n) ? 'Tonight' : 'Today');
  if (/\btomorrow\b/.test(n)) { const t = new Date(today.getTime() + DAY); return win(t, endOf(t), 'Tomorrow'); }
  const satOffset = (6 - dow + 7) % 7;   // days until Saturday (0 when today is Saturday)
  if (/\bnext weekend\b/.test(n)) {
    const sat = new Date(today.getTime() + (dow === 0 ? 6 : satOffset + 7) * DAY);
    return win(new Date(sat.getTime() - 7 * 3_600_000), endOf(new Date(sat.getTime() + DAY)), 'Next weekend');
  }
  if (/\b(this weekend|the weekend|weekend)\b/.test(n)) {
    if (dow === 0) return win(L, endOf(today), 'This weekend');
    const sat = new Date(today.getTime() + satOffset * DAY);
    return win(new Date(sat.getTime() - 7 * 3_600_000), endOf(new Date(sat.getTime() + DAY)), 'This weekend');   // from Friday 5 pm
  }
  if (/\bnext week\b/.test(n)) {
    const mon = new Date(today.getTime() + (((8 - dow) % 7) || 7) * DAY);
    return win(mon, endOf(new Date(mon.getTime() + 6 * DAY)), 'Next week');
  }
  if (/\bthis week\b/.test(n)) return win(L, endOf(new Date(today.getTime() + ((7 - dow) % 7) * DAY)), 'This week');
  if (/\bthis month\b/.test(n)) return win(L, new Date(Date.UTC(L.getUTCFullYear(), L.getUTCMonth() + 1, 1) - 1), 'This month');
  const wd = WEEKDAYS.findIndex(d => new RegExp(`\\b(on |this |next )?${d}s?\\b`).test(n));
  if (wd >= 0) {
    let ahead = (wd - dow + 7) % 7;
    if (ahead === 0 && new RegExp(`\\bnext ${WEEKDAYS[wd]}\\b`).test(n)) ahead = 7;
    const d = new Date(today.getTime() + ahead * DAY);
    return win(d, endOf(d), WEEKDAYS[wd]![0]!.toUpperCase() + WEEKDAYS[wd]!.slice(1));
  }
  return null;
}

/* ------------------------------------------------------------------ schools and cities */

/** IPEDS rows: [unitid, name, aliases, city, state, lat, lon, size, level, web]. */
export type SchoolRow = [number, string, string, string, string, number, number, number, number, string];

const SHORT: Record<number, string> = { 139755: 'Georgia Tech', 110662: 'UCLA', 170976: 'University of Michigan', 166683: 'MIT', 243744: 'Stanford', 110635: 'UC Berkeley', 190415: 'Cornell', 139658: 'Emory', 139940: 'Georgia State' };

export function toSchool(r: SchoolRow, eduDomain: (w: string) => string | null): School {
  const alias = r[2].split(/\s{2,}|,/)[0]?.trim();
  return { unitid: r[0], name: r[1], short: SHORT[r[0]] ?? (alias && alias.length <= 24 ? alias : r[1]), city: r[3], state: r[4], domain: eduDomain(r[9]) };
}

const GENERIC = new Set(['university', 'college', 'state', 'of', 'the', 'community', 'institute', 'technology', 'school', 'at', 'in', 'and', 'campus', 'main', 'u', 'univ', 'students', 'student']);
/**
 * Everyday words that can't make a phrase a school name on their own (Dec 16, 2026: "When can I apply for the STEM OPT
 * extension?" matched "Starr King School for the Ministry" through "for the").
 */
const SCHOOL_STOP = new Set(['for', 'the', 'a', 'an', 'to', 'of', 'and', 'or', 'in', 'on', 'at', 'with', 'from', 'by', 'as', 'is', 'are', 'was', 'be',
  'i', 'me', 'my', 'we', 'our', 'you', 'your', 'it', 'its', 'can', 'could', 'should', 'would', 'will', 'do', 'does', 'did', 'how', 'what',
  'when', 'where', 'which', 'who', 'why', 'if', 'about', 'apply', 'get', 'need', 'any', 'this', 'that', 'there', 'after', 'before']);
const squash = (s: string) => ' ' + norm(s).replace(/-/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';

/**
 * Finds a school named in the query. IPEDS keeps nicknames run together in one string ("Georgia Tech GT Georgia Tech"), so
 * the query's own word runs are looked up in each school's name and nickname string instead:
 *  - 2+ word runs with at least one specific word ("georgia tech", "georgia state", "ann arbor" is skipped: it's a city);
 *  - one word typed in capitals as an acronym ("GT", "MIT", "UCLA") found among the nicknames;
 *  - one specific word that is the whole first part of a "<Word> University/College" name ("Emory", "Stanford").
 * Longest run wins, then the bigger school. City names never count as schools.
 */
export function findSchool(q: string, rows: SchoolRow[], cityNames: string[] = []): SchoolRow | null {
  // City names are blanked first, so "New York" can't become "York University".
  let base = ' ' + norm(q).replace(/-/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  for (const c of cityNames) { const k = norm(c).replace(/[^a-z0-9 ]+/g, ' ').trim(); if (k) base = base.split(' ' + k + ' ').join(' | '); }
  const toks = base.split(/\s+/).filter(Boolean);
  const caps = new Set((q.match(/\b[A-Z]{2,5}\b/g) || []).map(s => s.toLowerCase()));
  const cities = new Set(cityNames.map(c => norm(c).trim()));
  const grams: string[] = [];
  for (let i = 0; i < toks.length; i++) for (let k = 4; k >= 1; k--) {
    const g = toks.slice(i, i + k); if (g.length < k || g.includes('|')) continue;
    const s = g.join(' ');
    if (cities.has(s) || g.every(t => GENERIC.has(t) || SCHOOL_STOP.has(t))) continue;
    if (k === 1 && !caps.has(s) && (s.length < 4 || GENERIC.has(s))) continue;
    grams.push(s);
  }
  let best: SchoolRow | null = null, bestLen = 0;
  for (const r of rows) {
    const name = squash(r[1].split('-')[0]!), alias = squash(r[2]), full = squash(r[1]);
    // The web address as a nickname ("gatech" for gatech.edu, "umich", "utexas"), only when it isn't a word of the name.
    const stem = (String(r[9] ?? '').toLowerCase().match(/^(?:https?:\/\/)?(?:www\.)?(?:[a-z0-9-]+\.)*?([a-z0-9-]{3,20})\.edu\b/) ?? [])[1];
    const site = stem && !full.includes(' ' + stem + ' ') ? stem : null;
    for (const g of grams) {
      const one = !g.includes(' ');
      const hit = one
        ? (caps.has(g) && alias.includes(' ' + g + ' ')) || name === ' ' + g + ' university ' || name === ' ' + g + ' college ' || g === site
        : full.includes(' ' + g + ' ') || alias.includes(' ' + g + ' ');
      if (!hit) continue;
      const len = g.length + (one ? 0 : 100);
      if (len > bestLen || (len === bestLen && best && r[7] > best[7])) { best = r; bestLen = len; }
    }
  }
  return best;
}

export function findCity(q: string, cityKeys: string[]): string | null {
  const n = ' ' + norm(q).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  let best: string | null = null;
  for (const key of cityKeys) {
    const name = norm(key.split(',')[0]!).replace(/[^a-z0-9 ]+/g, ' ').trim();
    if (name.length >= 4 && n.includes(' ' + name + ' ') && (!best || name.length > norm(best).length)) best = key;
  }
  return best;
}

/* ------------------------------------------------------------------ main entry */

export interface ParseEnv { now: Date; tzOffset: number; schools: SchoolRow[]; cityKeys: string[]; eduDomain: (w: string) => string | null }

export function classify(q: string): Category[] {
  const out: Category[] = [];
  if (IMMIGRATION.test(q)) out.push('immigration');
  if (PEOPLE.test(q)) out.push('people');
  if (EVENTS.test(q) || (/\b(free|tonight|tomorrow|this weekend|next week)\b/i.test(q) && !out.length && !QUESTION.test(q))) out.push('events');
  // A visa word inside an event or people search ("OPT workshop", "students on OPT") stays with that category.
  if (out.includes('immigration') && out.length > 1 && !QUESTION.test(q) && !/\band\b|,/.test(q)) out.splice(out.indexOf('immigration'), 1);
  if (!out.length) out.push('general');
  return out;
}

/** Hard filters and topic words from one query. */
export function parse(q: string, env: ParseEnv): Criteria {
  const hard: Hard = {};
  const text = q.trim().slice(0, 300);
  const n = norm(text);
  if (/\b(free|no cost|no-cost|\$0)\b/.test(n) && !/\bfree time\b/.test(n)) hard.free = true;
  if (/\b(online|virtual|zoom|remote)\b/.test(n)) hard.online = true;
  else if (/\b(in person|in-person|irl|on campus)\b/.test(n)) hard.online = false;
  const w = dateWindow(text, env.now, env.tzOffset);
  if (w) Object.assign(hard, w);
  const sc = findSchool(text, env.schools, env.cityKeys.map(c => c.split(',')[0]!));
  if (sc) hard.school = toSchool(sc, env.eduDomain);
  const city = findCity(text, env.cityKeys);
  if (city) hard.city = city;
  // Language when the word sits next to speaking words; otherwise a country (both only ever compared to members' own profiles).
  const lang = /\b(speak|speaks|speaking|speakers?|fluent|native)\b/.test(n) ? findPhrase(text, LANGUAGE) : null;
  if (lang) hard.language = lang.value;
  const ctry = findPhrase(text.replace(lang ? new RegExp(lang.key, 'i') : /^\b$/, ''), COUNTRY);
  if (ctry) hard.country = ctry.value;
  for (const [rx, name] of MAJORS) if (rx.test(text)) { hard.major = name; break; }

  const drop = new Set<string>([...STOP]);
  const nameWords = (s?: string) => (s ? words(s) : []);
  for (const t of [...nameWords(hard.school?.name), ...nameWords(hard.school?.short), ...nameWords(hard.city?.split(',')[0]), ...nameWords(lang?.key), ...nameWords(ctry?.key),
    ...(hard.major ? words(text).filter(x => MAJORS.some(([rx]) => rx.test(x))) : []), ...WEEKDAYS, ...WEEKDAYS.map(d => d + 's')]) drop.add(t);
  if (sc) for (const t of words(sc[2])) drop.add(t);
  const terms = [...new Set(words(text).map(t => t.replace(/^'+|'+$/g, '')).filter(t => t.length > 1 && !drop.has(t) && !/^\d+$/.test(t)))].slice(0, 8);
  return { text, categories: classify(text), terms, hard };
}

/** Phrases that mark a query as a refinement of the last one rather than a new search. */
const REFINE = /^(only|just|and|also|but|what about|how about|instead|now|ok|okay|same|make it|those|them|the free|free ones|any free|cheaper|closer|later|earlier|show (?:me )?(?:only|just))\b/i;

/**
 * Follow-ups keep the previous search's categories and filters. A refinement adds or replaces filters ("only free ones",
 * "what about next weekend?"); a new topic word replaces the old topic. A query that names its own category starts fresh.
 */
export function mergeFollowUp(prev: Criteria | null, next: Criteria, rawQuery: string): { criteria: Criteria; followUp: boolean } {
  if (!prev) return { criteria: next, followUp: false };
  const short = words(rawQuery).length <= 6;
  // Only words that name a category start a new search; "free" or "tonight" alone are refinements.
  const bare = rawQuery.replace(/\b(tonight|this weekend|next weekend)\b/gi, ' ');
  const ownCategory = IMMIGRATION.test(bare) || EVENTS.test(bare) || PEOPLE.test(bare);
  const refine = REFINE.test(rawQuery.trim()) || (short && !ownCategory && (Object.keys(next.hard).length > 0 || /\b(ones?|those|them|there)\b/i.test(rawQuery)));
  if (!refine) return { criteria: next, followUp: false };
  const hard: Hard = { ...prev.hard, ...next.hard };
  if (/\b(paid|any price|not free)\b/i.test(rawQuery)) delete hard.free;
  if (/\b(anywhere|any campus|any school)\b/i.test(rawQuery)) { delete hard.school; delete hard.city; }
  if (/\b(any ?time|whenever)\b/i.test(rawQuery)) { delete hard.from; delete hard.to; delete hard.when; }
  const terms = next.terms.filter(t => !/^(ones?|those|them|there|instead|about|what|how)$/.test(t));
  return {
    criteria: { text: next.text, categories: ownCategory ? next.categories : prev.categories, terms: terms.length ? terms : prev.terms, hard },
    followUp: true,
  };
}

/** Plain-language list of the filters in force, for the "Filters" line under the results. */
export function describe(h: Hard): string[] {
  const out: string[] = [];
  if (h.when) out.push(h.when);
  if (h.free) out.push('Free');
  if (h.online === true) out.push('Online');
  if (h.online === false) out.push('In person');
  if (h.school) out.push(h.school.short);
  if (h.city && !h.school) out.push(h.city);
  if (h.country) out.push(`Country on profile: ${h.country}`);
  if (h.language) out.push(`Speaks ${h.language}`);
  if (h.major) out.push(h.major);
  return out;
}

export const isPublicRoleQuery = (q: string) => PUBLIC_ROLE.test(q);
export const looksLikeQuestion = (q: string) => QUESTION.test(q.trim());
