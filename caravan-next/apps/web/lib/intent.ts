/**
 * Search intent engine for Ask Caravan (Dec 14, 2026).
 *
 * Every query typed into the search bar is classified into the five platform categories (events, feed, marketplace,
 * people, groups), with entities pulled out (location, university, home/host country, language, major, study status,
 * price, time, item) and a location scope (U.S. or abroad). The result is one deterministic JSON payload, `Intent`, which
 * the chat renders directly (components/chat/IntentResults.tsx).
 *
 * This file is the on-device classifier: weighted keyword and phrase scoring plus dictionary entity extraction. It runs
 * in the browser, needs no network or key, and always returns the same answer for the same text and profile. The same
 * payload can come from an LLM instead: lib/intent-llm.ts holds the prompt, the JSON schema and a validator, and
 * `classifyRemote` falls back to this classifier whenever the remote call is unset, slow or invalid.
 */

export const CATEGORIES = ['events', 'feed', 'marketplace', 'people', 'groups'] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  events: 'Events', feed: 'Feed', marketplace: 'Marketplace', people: 'People', groups: 'Groups',
};

export interface Entities {
  /** An explicit place in the query: a city, or a country used as a place ("in London", "students in Korea"). */
  location?: string;
  university?: string;
  /** Where the student is from ("from Nigeria", "Indian students"). */
  home_country?: string;
  /** Where the student studies or lives now, when it is not the U.S. ("studying in Germany"). */
  host_country?: string;
  language?: string;
  major?: string;
  /** F-1, J-1, OPT, exchange, study abroad, alumni, incoming. */
  study_status?: string;
  /** Upper price bound for marketplace ("under $50"). 0 means free. */
  price_max?: number;
  /** A time phrase for events ("tonight", "this weekend"). */
  time?: string;
  /** What is being bought or sold ("desk", "bike", "sublet"). */
  item?: string;
}

export interface LocationScope {
  /** explicit: named in the query. near_me: "near me / nearby / around here". profile: fell back to the member's campus. */
  source: 'explicit' | 'near_me' | 'profile';
  place: string;
  region: 'us' | 'abroad';
}

/** The deterministic payload every classifier (local or LLM) returns. Field names follow the product brief. */
export interface Intent {
  query: string;
  primary_category: Category;
  secondary_categories: Category[];
  /** 0..1: how sure the classifier is about `primary_category`. */
  confidence: number;
  /** True when no category clearly won: the UI shows blended results instead of one module. */
  ambiguous: boolean;
  extracted_entities: Entities;
  location_scope: LocationScope;
  is_international_student_query: boolean;
  suggested_followups: string[];
}

/** The member's own context, used when the query names no place. */
export interface Profile { campus: string; city: string; region: 'us' | 'abroad' }

/* ------------------------------------------------------------------------------------------------------------------ */
/* Vocabulary. Phrases are matched on word boundaries against lower-cased, punctuation-free text.                      */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Weighted cues per category. Strong cues (3) name the category outright; weaker cues (1–2) lean towards it. */
const CUES: Record<Category, [string, number][]> = {
  events: [
    ['events', 3], ['event', 3], ['meetup', 3], ['meetups', 3], ['workshop', 3], ['workshops', 3], ['concert', 3], ['festival', 3],
    ['party', 2], ['parties', 2], ['happening', 2], ['things to do', 3], ['what s on', 3], ['tonight', 2], ['this weekend', 2],
    ['rsvp', 3], ['gathering', 2], ['activities', 2], ['activity', 2], ['career fair', 3], ['info session', 3], ['diwali', 1],
    ['lunar new year', 1], ['eid', 1], ['potluck', 2], ['game night', 3], ['hackathon', 3], ['seminar', 2], ['webinar', 2],
  ],
  feed: [
    ['feed', 3], ['posts', 3], ['post', 2], ['updates', 3], ['update', 2], ['announcements', 3], ['announcement', 3], ['news', 3],
    ['discussion', 3], ['discussions', 3], ['threads', 2], ['thread', 2], ['what are people saying', 3], ['talking about', 2],
    ['latest', 2], ['tips', 1], ['advice from', 2], ['stories', 2], ['videos', 2], ['media', 2],
  ],
  marketplace: [
    ['marketplace', 3], ['market', 2], ['buy', 3], ['buying', 3], ['sell', 3], ['selling', 3], ['for sale', 3], ['cheap', 2],
    ['price', 2], ['listing', 3], ['listings', 3], ['sublet', 3], ['sublease', 3], ['for rent', 3], ['room for rent', 3],
    ['textbook', 3], ['textbooks', 3], ['furniture', 3], ['desk', 2], ['chair', 2], ['bike', 2], ['mattress', 2], ['fridge', 2],
    ['monitor', 2], ['rice cooker', 2], ['lamp', 2], ['deal', 2], ['deals', 2], ['second hand', 3], ['secondhand', 3], ['used', 1],
    ['free stuff', 3], ['moving out', 2], ['dorm stuff', 3], ['kitchen', 1],
  ],
  people: [
    ['people', 2], ['person', 2], ['someone', 2], ['meet', 2], ['connect', 3], ['connect with', 3], ['friends', 2], ['friend', 2],
    ['classmates', 3], ['classmate', 3], ['mentor', 3], ['mentors', 3], ['alumni', 3], ['roommate', 2], ['roommates', 2],
    ['students from', 3], ['student from', 3], ['international students', 2], ['peers', 3], ['peer', 2], ['buddy', 3],
    ['language partner', 3], ['language exchange', 3], ['talk to', 2], ['who else', 2], ['penpal', 3], ['pen pal', 3],
    ['study abroad', 1], ['exchange students', 2], ['exchange student', 2], ['network', 2], ['networking', 2],
  ],
  groups: [
    ['groups', 3], ['group', 3], ['club', 3], ['clubs', 3], ['community', 2], ['communities', 2], ['association', 3],
    ['society', 3], ['study group', 3], ['study groups', 3], ['circle', 3], ['circles', 3], ['org', 2], ['orgs', 2],
    ['organization', 2], ['organizations', 2], ['join', 2], ['chapter', 2], ['team', 1], ['crew', 2], ['cohort', 3],
    ['students association', 3], ['cultural association', 3],
  ],
};

/** Cues that a query is about international students (in the U.S. or abroad): connection module turns on. */
const INTL_CUES = [
  'international', 'international student', 'international students', 'f 1', 'f1', 'j 1', 'j1', 'opt', 'cpt', 'exchange',
  'study abroad', 'studying abroad', 'abroad', 'overseas', 'global', 'from home', 'back home', 'my country', 'same country',
  'cultural exchange', 'culture', 'relocating', 'relocation', 'moving to', 'just moved', 'new to the us', 'new to the u s',
  'newcomer', 'incoming', 'first year abroad', 'homesick', 'speaks', 'who speak', 'language partner', 'language exchange',
  'alumni network', 'diaspora',
];

interface Place { name: string; region: 'us' | 'abroad'; country: string }
const US = 'United States';
/** Cities the matcher understands, with their region. */
const CITIES: Record<string, Place> = Object.fromEntries(([
  ['atlanta', 'Atlanta', 'us', US], ['new york', 'New York', 'us', US], ['nyc', 'New York', 'us', US], ['boston', 'Boston', 'us', US],
  ['chicago', 'Chicago', 'us', US], ['san francisco', 'San Francisco', 'us', US], ['bay area', 'San Francisco', 'us', US],
  ['los angeles', 'Los Angeles', 'us', US], ['la', 'Los Angeles', 'us', US], ['seattle', 'Seattle', 'us', US],
  ['austin', 'Austin', 'us', US], ['houston', 'Houston', 'us', US], ['dallas', 'Dallas', 'us', US], ['miami', 'Miami', 'us', US],
  ['washington dc', 'Washington, DC', 'us', US], ['dc', 'Washington, DC', 'us', US], ['philadelphia', 'Philadelphia', 'us', US],
  ['pittsburgh', 'Pittsburgh', 'us', US], ['ann arbor', 'Ann Arbor', 'us', US],
  ['london', 'London', 'abroad', 'United Kingdom'], ['manchester', 'Manchester', 'abroad', 'United Kingdom'],
  ['toronto', 'Toronto', 'abroad', 'Canada'], ['vancouver', 'Vancouver', 'abroad', 'Canada'], ['montreal', 'Montreal', 'abroad', 'Canada'],
  ['paris', 'Paris', 'abroad', 'France'], ['berlin', 'Berlin', 'abroad', 'Germany'], ['munich', 'Munich', 'abroad', 'Germany'],
  ['madrid', 'Madrid', 'abroad', 'Spain'], ['barcelona', 'Barcelona', 'abroad', 'Spain'], ['amsterdam', 'Amsterdam', 'abroad', 'Netherlands'],
  ['dublin', 'Dublin', 'abroad', 'Ireland'], ['milan', 'Milan', 'abroad', 'Italy'], ['tokyo', 'Tokyo', 'abroad', 'Japan'],
  ['seoul', 'Seoul', 'abroad', 'South Korea'], ['singapore', 'Singapore', 'abroad', 'Singapore'], ['sydney', 'Sydney', 'abroad', 'Australia'],
  ['melbourne', 'Melbourne', 'abroad', 'Australia'], ['dubai', 'Dubai', 'abroad', 'United Arab Emirates'],
  ['delhi', 'Delhi', 'abroad', 'India'], ['mumbai', 'Mumbai', 'abroad', 'India'], ['bangalore', 'Bangalore', 'abroad', 'India'],
  ['lagos', 'Lagos', 'abroad', 'Nigeria'], ['accra', 'Accra', 'abroad', 'Ghana'], ['nairobi', 'Nairobi', 'abroad', 'Kenya'],
  ['sao paulo', 'São Paulo', 'abroad', 'Brazil'], ['mexico city', 'Mexico City', 'abroad', 'Mexico'], ['beijing', 'Beijing', 'abroad', 'China'],
  ['shanghai', 'Shanghai', 'abroad', 'China'], ['hong kong', 'Hong Kong', 'abroad', 'Hong Kong'],
] as const).map(([k, name, region, country]) => [k, { name, region, country }]));

/** Countries by name and demonym. `us` marks the United States itself. */
const COUNTRIES: [string[], string][] = [
  [['united states', 'usa', 'the us', 'the u s', 'america', 'american'], US],
  [['india', 'indian'], 'India'], [['china', 'chinese'], 'China'], [['nigeria', 'nigerian'], 'Nigeria'], [['ghana', 'ghanaian'], 'Ghana'],
  [['kenya', 'kenyan'], 'Kenya'], [['mexico', 'mexican'], 'Mexico'], [['brazil', 'brazilian'], 'Brazil'], [['colombia', 'colombian'], 'Colombia'],
  [['korea', 'south korea', 'korean'], 'South Korea'], [['japan', 'japanese'], 'Japan'], [['vietnam', 'vietnamese'], 'Vietnam'],
  [['pakistan', 'pakistani'], 'Pakistan'], [['bangladesh', 'bangladeshi'], 'Bangladesh'], [['nepal', 'nepali', 'nepalese'], 'Nepal'],
  [['sri lanka', 'sri lankan'], 'Sri Lanka'], [['lebanon', 'lebanese'], 'Lebanon'], [['egypt', 'egyptian'], 'Egypt'],
  [['turkey', 'turkish', 'turkiye'], 'Türkiye'], [['iran', 'iranian'], 'Iran'], [['saudi arabia', 'saudi'], 'Saudi Arabia'],
  [['germany', 'german'], 'Germany'], [['france', 'french'], 'France'], [['spain', 'spanish'], 'Spain'], [['italy', 'italian'], 'Italy'],
  [['united kingdom', 'uk', 'u k', 'britain', 'british', 'england', 'english'], 'United Kingdom'], [['ireland', 'irish'], 'Ireland'],
  [['canada', 'canadian'], 'Canada'], [['australia', 'australian'], 'Australia'], [['taiwan', 'taiwanese'], 'Taiwan'],
  [['philippines', 'filipino', 'filipina'], 'Philippines'], [['indonesia', 'indonesian'], 'Indonesia'], [['thailand', 'thai'], 'Thailand'],
  [['ethiopia', 'ethiopian'], 'Ethiopia'], [['peru', 'peruvian'], 'Peru'], [['argentina', 'argentinian', 'argentine'], 'Argentina'],
];
/** Demonyms that are also language names: read as a language when the query says "speak(s)". */
const LANGUAGES: [string[], string][] = [
  [['hindi'], 'Hindi'], [['spanish', 'espanol'], 'Spanish'], [['mandarin', 'chinese'], 'Mandarin'], [['cantonese'], 'Cantonese'],
  [['arabic'], 'Arabic'], [['portuguese'], 'Portuguese'], [['korean'], 'Korean'], [['japanese'], 'Japanese'], [['french'], 'French'],
  [['german'], 'German'], [['yoruba'], 'Yoruba'], [['igbo'], 'Igbo'], [['swahili'], 'Swahili'], [['urdu'], 'Urdu'], [['bengali', 'bangla'], 'Bengali'],
  [['tamil'], 'Tamil'], [['telugu'], 'Telugu'], [['vietnamese'], 'Vietnamese'], [['turkish'], 'Turkish'], [['farsi', 'persian'], 'Persian'],
  [['nepali'], 'Nepali'], [['italian'], 'Italian'], [['tagalog'], 'Tagalog'],
];
const UNIVERSITIES: [string[], string, string][] = [
  [['georgia tech', 'gatech', 'gt'], 'Georgia Tech', 'Atlanta'], [['emory'], 'Emory', 'Atlanta'], [['georgia state', 'gsu'], 'Georgia State', 'Atlanta'],
  [['nyu', 'new york university'], 'NYU', 'New York'], [['columbia'], 'Columbia', 'New York'], [['mit'], 'MIT', 'Boston'],
  [['harvard'], 'Harvard', 'Boston'], [['boston university', 'bu'], 'Boston University', 'Boston'], [['northeastern'], 'Northeastern', 'Boston'],
  [['ut austin', 'university of texas'], 'UT Austin', 'Austin'], [['stanford'], 'Stanford', 'San Francisco'], [['berkeley', 'uc berkeley'], 'UC Berkeley', 'San Francisco'],
  [['ucla'], 'UCLA', 'Los Angeles'], [['usc'], 'USC', 'Los Angeles'], [['university of michigan', 'umich'], 'University of Michigan', 'Ann Arbor'],
  [['carnegie mellon', 'cmu'], 'Carnegie Mellon', 'Pittsburgh'], [['uchicago', 'university of chicago'], 'UChicago', 'Chicago'],
  [['ucl'], 'UCL', 'London'], [['lse', 'london school of economics'], 'LSE', 'London'], [['kings college', 'king s college'], "King's College London", 'London'],
  [['oxford'], 'Oxford', 'Oxford'], [['cambridge'], 'Cambridge', 'Cambridge'], [['university of toronto', 'uoft'], 'University of Toronto', 'Toronto'],
  [['tu munich', 'tum'], 'TU Munich', 'Munich'], [['sciences po'], 'Sciences Po', 'Paris'], [['yonsei'], 'Yonsei', 'Seoul'], [['nus'], 'NUS', 'Singapore'],
];
const MAJORS: [string[], string][] = [
  [['computer science', 'cs', 'comp sci', 'software'], 'Computer Science'], [['data science', 'analytics'], 'Data Science'],
  [['mba', 'business', 'bba'], 'Business'], [['engineering', 'mechanical', 'electrical', 'civil'], 'Engineering'],
  [['economics', 'econ'], 'Economics'], [['medicine', 'pre med', 'premed', 'public health'], 'Health'], [['law'], 'Law'],
  [['design', 'architecture'], 'Design'], [['finance'], 'Finance'], [['biology', 'chemistry', 'physics', 'math', 'mathematics'], 'Sciences'],
];
const STATUSES: [string[], string][] = [
  [['f 1', 'f1'], 'F-1'], [['j 1', 'j1'], 'J-1'], [['opt', 'stem opt'], 'OPT'], [['cpt'], 'CPT'], [['exchange student', 'exchange students', 'on exchange', 'exchange semester', 'exchange program'], 'Exchange'],
  [['study abroad', 'studying abroad'], 'Study abroad'], [['alumni', 'alum', 'graduates'], 'Alumni'],
  [['incoming', 'arriving', 'new students', 'first year', 'freshman', 'just moved'], 'Incoming'],
];
const TIMES = ['tonight', 'today', 'tomorrow', 'this weekend', 'next weekend', 'this week', 'next week', 'this month', 'friday', 'saturday', 'sunday'];
const ITEMS = ['desk', 'chair', 'bike', 'mattress', 'bed', 'fridge', 'microwave', 'monitor', 'laptop', 'textbook', 'textbooks', 'lamp', 'sofa', 'couch',
  'rice cooker', 'kitchen', 'sublet', 'sublease', 'room', 'winter coat', 'coat', 'furniture'];

/* ------------------------------------------------------------------------------------------------------------------ */

/** Lower-case, strip accents and punctuation, pad with spaces so phrase checks match whole words only. */
export const normalize = (s: string) =>
  ' ' + s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9$ ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
const has = (t: string, phrase: string) => t.includes(` ${phrase} `);
const firstOf = <T,>(t: string, list: [string[], T][]) => list.find(([keys]) => keys.some(k => has(t, k)))?.[1];

/** Pulls out the entities the brief asks for. Pure: same text, same result. */
export function extractEntities(q: string): Entities {
  const t = normalize(q), e: Entities = {};
  const speaks = /\b(speak|speaks|speaking|language)\b/.test(t);

  // Language: only when the query talks about speaking, or the word is unambiguously a language.
  const lang = LANGUAGES.find(([keys]) => keys.some(k => has(t, k)));
  if (lang && (speaks || !COUNTRIES.some(([keys]) => keys.some(k => lang[0].includes(k))))) e.language = lang[1];

  // Home country: "from X", "X students", demonyms. Host country: "in X" / "studying in X" when X is not the U.S.
  for (const [keys, country] of COUNTRIES) {
    const k = keys.find(w => has(t, w)); if (!k) continue;
    if (speaks && e.language && LANGUAGES.some(([lk, l]) => l === e.language && lk.includes(k))) continue;   // "speaks Korean" is a language
    const hostCue = new RegExp(`\\b(in|to|at|studying in|living in|based in|moving to)( the)? ${k}\\b`).test(t);
    if (hostCue && country !== US) { e.host_country ??= country; e.location ??= country; }
    else if (country !== US) e.home_country ??= country;
  }

  // Cities: an explicit place. A home city ("from Lagos") counts as home country, not location.
  for (const [k, p] of Object.entries(CITIES)) {
    if (!has(t, k)) continue;
    if (new RegExp(`\\bfrom ${k}\\b`).test(t)) { e.home_country ??= p.country; continue; }
    e.location ??= p.name; if (p.region === 'abroad') e.host_country ??= p.country;
  }
  const uni = UNIVERSITIES.find(([keys]) => keys.some(k => has(t, k)));
  if (uni) { e.university = uni[1]; e.location ??= uni[2]; }
  e.major = firstOf(t, MAJORS);
  e.study_status = firstOf(t, STATUSES);
  e.time = TIMES.find(w => has(t, w));
  e.item = ITEMS.find(w => has(t, w));
  const price = t.match(/\b(under|below|less than|max|up to|cheaper than)\s*\$?\s?(\d{1,5})\b/);
  if (price) e.price_max = Number(price[2]);
  else if (has(t, 'free')) e.price_max = 0;
  for (const k of Object.keys(e) as (keyof Entities)[]) if (e[k] === undefined) delete e[k];
  return e;
}

/** Category scores from the weighted cues, plus small nudges from the entities. */
export function scoreCategories(q: string, e: Entities = extractEntities(q)): Record<Category, number> {
  const t = normalize(q);
  const s = Object.fromEntries(CATEGORIES.map(c => [c, 0])) as Record<Category, number>;
  for (const c of CATEGORIES) for (const [phrase, w] of CUES[c]) if (has(t, phrase)) s[c] += w;
  if (e.price_max !== undefined || e.item) s.marketplace += 1;
  if (e.time) s.events += 1;
  if (e.language || e.home_country || e.study_status === 'Exchange' || e.study_status === 'Study abroad' || e.study_status === 'Alumni') s.people += 1;
  if (e.major && !s.groups) s.people += 0.5;
  // "free" alone is a price only next to marketplace words; on events it means a free event.
  if (e.price_max === 0 && s.events > s.marketplace) s.marketplace -= 1;
  return s;
}

const roundTo = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/** The member's campus from the preview "View as" switcher, else Atlanta (the preview's school area). */
export function profileContext(): Profile {
  const byMember: Record<string, Profile> = {
    'aaaaaaaa-0000-4000-8000-000000000001': { campus: 'Georgia Tech', city: 'Atlanta', region: 'us' },
    'aaaaaaaa-0000-4000-8000-000000000003': { campus: 'Emory', city: 'Atlanta', region: 'us' },
    'aaaaaaaa-0000-4000-8000-000000000005': { campus: 'Georgia State', city: 'Atlanta', region: 'us' },
    'aaaaaaaa-0000-4000-8000-000000000004': { campus: 'New York', city: 'New York', region: 'us' },
  };
  try { const id = sessionStorage.getItem('cv-preview-as'); if (id && byMember[id]) return byMember[id]; } catch { /* no storage */ }
  return byMember['aaaaaaaa-0000-4000-8000-000000000001']!;
}

/**
 * Classifies one search query. Deterministic: the same text and profile always give the same payload.
 * Confidence is the winner's share of all cue weight, damped when the evidence is thin; a close second or no cue at all
 * marks the query ambiguous so the UI blends the top categories instead of showing an empty state.
 */
export function classify(q: string, profile: Profile = profileContext()): Intent {
  const e = extractEntities(q), s = scoreCategories(q, e), t = normalize(q);
  const intl = INTL_CUES.some(c => has(t, c)) || !!e.home_country || !!e.language || (!!e.host_country && e.host_country !== US)
    || ['F-1', 'J-1', 'OPT', 'CPT', 'Exchange', 'Study abroad'].includes(e.study_status ?? '');
  // An international query with no other strong signal is about meeting people.
  if (intl && Math.max(...Object.values(s)) < 2) s.people += 2;

  const ranked = [...CATEGORIES].sort((a, b) => s[b] - s[a] || CATEGORIES.indexOf(a) - CATEGORIES.indexOf(b));
  const top = s[ranked[0]!], second = s[ranked[1]!], total = CATEGORIES.reduce((n, c) => n + Math.max(0, s[c]), 0);
  const ambiguous = top <= 0 || (top - second < 1 && second > 0) || top < 1.5;
  // No cue at all: blend what people come to Caravan for most, around their campus.
  const order: Category[] = top <= 0 ? (intl ? ['people', 'groups', 'events'] : ['events', 'people', 'groups']) : ranked;
  const primary = order[0]!;
  const secondary = (top <= 0 ? order.slice(1, 3) : ranked.slice(1).filter(c => s[c] > 0 && s[c] >= top * 0.4)).slice(0, 2);
  // People queries about meeting peers usually want communities too.
  if (primary === 'people' && intl && !secondary.includes('groups')) secondary.push('groups');
  const confidence = top <= 0 ? 0.2 : roundTo(Math.min(0.98, (top / Math.max(total, 1)) * Math.min(1, top / 3)));

  const nearMe = /\b(near me|nearby|around here|close by|around me|on campus|local)\b/.test(t);
  const place = e.location;
  const placeRegion: 'us' | 'abroad' = place
    ? (Object.values(CITIES).find(p => p.name === place)?.region ?? (e.host_country && e.host_country !== US ? 'abroad' : 'us'))
    : /\b(abroad|overseas)\b/.test(t) ? 'abroad' : profile.region;
  const location_scope: LocationScope = place
    ? { source: 'explicit', place, region: placeRegion }
    : { source: nearMe ? 'near_me' : 'profile', place: /\b(abroad|overseas)\b/.test(t) ? 'Abroad' : `${profile.city} (${profile.campus})`, region: placeRegion };

  return {
    query: q.trim(),
    primary_category: primary,
    secondary_categories: secondary.filter(c => c !== primary),
    confidence,
    ambiguous,
    extracted_entities: e,
    location_scope,
    is_international_student_query: intl,
    suggested_followups: followups(primary, e, location_scope, intl),
  };
}

/** Two or three short next questions built from what the query already said. Never generic filler. */
function followups(primary: Category, e: Entities, loc: LocationScope, intl: boolean): string[] {
  const where = loc.source === 'explicit' ? loc.place : loc.region === 'abroad' ? 'abroad' : loc.place.replace(/ \(.*\)$/, '');
  const from = e.home_country ? `${e.home_country} ` : '';
  const out: string[] = [];
  const add = (s: string) => { if (!out.includes(s)) out.push(s); };
  const fromWho = from ? ` for students from ${from.trim()}` : '';
  if (primary !== 'events') add(`Events${fromWho} in ${where} this weekend`);
  if (primary !== 'groups') add(`Groups${fromWho} in ${where}`);
  if (primary !== 'people' && (intl || primary === 'groups')) add(`International students in ${where}`);
  if (intl && loc.region === 'us') add('Students studying abroad right now');
  if (intl && loc.region === 'abroad') add('International students in the U.S.');
  if (primary !== 'marketplace' && (e.item || primary === 'feed')) add(`Marketplace in ${where}`);
  if (e.language) add(`${e.language} language partners`);
  return out.slice(0, 3);
}
