/**
 * Ask Caravan intent routing (Dec 15, 2026). One question goes to one of five answers, all inside the chat:
 *   discover · places near campus (neighborhoods, MARTA, food essentials, study spots), from Caravan's own place guide
 *   events   · universal search (/api/search): Eventbrite, Luma, Meetup and campus calendars, with date and cost filters
 *   buy/sell · the Marketplace, only when someone wants to buy, order, purchase or sell something
 *   feed     · check in, share what you're up to, or see what members (or the people you follow) are up to
 *   people   · members you have something in common with (home country, school, major, languages, hobbies), with Connect
 *   map      · "map", "where is …", "walk to …", "bus to …", "restaurants near me", "events near me", "my circle on the map":
 *              focuses the always-visible map, with walk and bus/train times from the member's location
 * Anything else stays with universal search, which can also answer people, immigration and general questions.
 * Pure functions: no network, no React, so every rule is unit-tested.
 */
import type { PlaceKind, PlaceTag } from '@/lib/samples/places';

export type Intent =
  | { kind: 'discover'; place?: PlaceKind; tags: PlaceTag[] }
  | { kind: 'events' }
  | { kind: 'buy'; item: string }
  | { kind: 'sell'; item: string }
  | { kind: 'market' }
  | { kind: 'feed'; mode: 'everyone' | 'following' | 'share'; who?: string }
  | { kind: 'people'; want: PeopleWant }
  | { kind: 'checklist' }
  | { kind: 'map'; target?: string; travel?: 'walk' | 'transit'; show?: 'events' | 'circle' | 'food'; near?: string; placeKind?: 'restaurant' | 'bakery' | 'bar' };

/** What a people question asks for. `'mine'` means "the same as on my profile". */
export interface PeopleWant {
  country?: string; sameCountry?: boolean; sameSchool?: boolean; sameMajor?: boolean;
  language?: string; hobby?: string; openTo?: string; name?: string;
}

const n = (s: string) => ' ' + s.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}$]+/gu, ' ').trim() + ' ';
const has = (t: string, words: string[]) => words.some(w => t.includes(` ${w} `));
const STOP = /^(a|an|the|my|some|our|this|that|these|those|me|i|im|to|for|of|on|in|at|please|used|second hand|secondhand|cheap|new|good|nice)\s+/;
function tidy(s: string) {
  let t = s.trim().replace(/\b(please|on caravan|on the marketplace|in the marketplace|near me|near campus|for sale)\b/g, '').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 4 && STOP.test(t + ' '); i++) t = t.replace(STOP, '').trim();
  return t.replace(/\s+(for|under|below|around|about)\s+\$?\d.*$/, '').replace(/\s+\$?\d+.*$/, '').trim();
}

/* ---------------------------------------------------------------- marketplace */
const SELL = /\b(sell|selling|sold|get rid of|list|listing|post a listing|put up)\b\s*(.*)$/;
const BUY = /\b(buy|buying|purchase|purchasing|order|ordering|shop for|shopping for|looking to buy|want to buy|need to buy)\b\s*(.*)$/;
/** Shopping for food or groceries is a place question, not a listing. */
const PLACE_GOODS = ['groceries', 'grocery', 'halal', 'food', 'meat', 'spices', 'vegetables', 'medicine', 'sim card', 'sim', 'metro card', 'breeze card', 'marta card', 'lunch', 'dinner', 'coffee'];

/* ---------------------------------------------------------------- discover */
const PLACE_KINDS: [PlaceKind, string[]][] = [
  ['transit', ['marta', 'station', 'stations', 'transit', 'train', 'trains', 'bus', 'buses', 'subway', 'breeze card', 'get around', 'commute']],
  ['study', ['study', 'study spot', 'study spots', 'library', 'libraries', 'quiet place', 'quiet places', 'work from', 'cafe to study']],
  ['neighborhood', ['neighborhood', 'neighborhoods', 'neighbourhood', 'neighbourhoods', 'where to live', 'area to live', 'areas to live', 'live near', 'apartment area', 'apartments near']],
  ['food', ['grocery', 'groceries', 'food', 'eat', 'restaurant', 'restaurants', 'halal', 'vegetarian', 'vegan', 'indian food', 'asian market', 'supermarket', 'food essentials']],
  ['essentials', ['essentials', 'pharmacy', 'pharmacies', 'bank', 'banks', 'sim', 'sim card', 'phone plan', 'clinic', 'doctor', 'post office', 'laundry']],
];
const PLACE_TAGS: [PlaceTag, string[]][] = [
  ['halal', ['halal']], ['vegetarian', ['vegetarian', 'veg', 'vegan']], ['budget', ['cheap', 'budget', 'affordable', 'inexpensive']],
  ['late', ['late', 'late night', 'open late', '24 hour', '24 7']], ['quiet', ['quiet']], ['near_transit', ['near marta', 'near transit', 'near a station', 'by marta']],
  ['groceries', ['grocery', 'groceries', 'supermarket']], ['shared_housing', ['shared', 'roommates', 'share a house', 'shared housing']],
];

/* ---------------------------------------------------------------- events */
const EVENT_WORDS = ['event', 'events', 'meetup', 'meetups', 'career fair', 'career fairs', 'job fair', 'workshop', 'workshops', 'happening', 'things to do',
  'what s on', 'whats on', 'concert', 'concerts', 'festival', 'festivals', 'party', 'parties', 'mixer', 'networking', 'hackathon', 'eventbrite', 'luma', 'diwali',
  'lunar new year', 'eid', 'holi', 'tonight', 'this weekend', 'celebration', 'celebrations', 'conference', 'talk', 'talks', 'webinar', 'info session'];

/* ---------------------------------------------------------------- feed */
const FEED_SHARE = /\b(check me in|check in|checking in|check-in|post an update|post a photo|share (what|an update|a photo|a tip|my day)|i m at|im at|i am at|tell (people|everyone) (what|that)|update my status)\b/;
const FEED_WATCH = /\b(what s|whats|what is|what are) (\p{L}+(?: \p{L}+)?) (up to|doing)\b|\b(my feed|the feed|feed|recent posts|latest posts|check ins|checkins|who s around|whos around|what s new with)\b/u;

/* ---------------------------------------------------------------- people */
const DEMONYM: Record<string, string> = {
  indian: 'India', chinese: 'China', nigerian: 'Nigeria', korean: 'South Korea', vietnamese: 'Vietnam', brazilian: 'Brazil', mexican: 'Mexico', ghanaian: 'Ghana',
  kenyan: 'Kenya', pakistani: 'Pakistan', bangladeshi: 'Bangladesh', nepali: 'Nepal', nepalese: 'Nepal', japanese: 'Japan', turkish: 'Turkey', iranian: 'Iran',
  saudi: 'Saudi Arabia', egyptian: 'Egypt', colombian: 'Colombia', filipino: 'Philippines', indonesian: 'Indonesia', taiwanese: 'Taiwan', german: 'Germany',
  french: 'France', canadian: 'Canada', british: 'United Kingdom', ethiopian: 'Ethiopia', sri: 'Sri Lanka', thai: 'Thailand', malaysian: 'Malaysia',
  italian: 'Italy', spanish: 'Spain', peruvian: 'Peru', venezuelan: 'Venezuela', ukrainian: 'Ukraine', russian: 'Russia', jamaican: 'Jamaica', haitian: 'Haiti',
};
const LANGS = ['hindi', 'tamil', 'telugu', 'bengali', 'urdu', 'mandarin', 'cantonese', 'korean', 'japanese', 'spanish', 'portuguese', 'french', 'arabic', 'yoruba',
  'igbo', 'swahili', 'vietnamese', 'farsi', 'persian', 'turkish', 'german', 'russian', 'gujarati', 'marathi', 'punjabi', 'nepali', 'amharic', 'tagalog'];
const OPEN_TO: [string, string[]][] = [['roommate', ['roommate', 'roommates', 'housemate']], ['study_partner', ['study partner', 'study buddy', 'study group']],
  ['coffee', ['coffee chat', 'grab coffee', 'coffee']], ['local_guide', ['show me around', 'local guide']], ['arrival', ['arrival help', 'help arriving']]];
const PEOPLE = /\b(connect with|connect me|meet (people|students|someone|others|friends|new people)|find (people|students|friends|someone|others|a roommate|a study)|people (from|who|like|with|in|at|studying|that)|students (from|who|at|studying|that|like)|someone (from|who|that|to)|anyone (from|who)|friends (from|who)|in common|similar|same (school|university|college|country|major|hobbies|hobby|interests|background)|like me|home country|my country|roommate|study partner|study buddy|make friends)\b/;

let countryNames: string[] | null = null;
/** Every country name the browser knows, in English (the profile field stores English names). */
function countries() {
  if (countryNames) return countryNames;
  const out = new Set<string>(Object.values(DEMONYM));
  try {
    const dn = new Intl.DisplayNames(['en'], { type: 'region' });
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) { const c = String.fromCharCode(a, b), v = dn.of(c); if (v && v !== c && !/Unknown|Europe|world|Islands$/i.test(v)) out.add(v); }
  } catch { /* the demonym list still works */ }
  return (countryNames = [...out].sort((x, y) => y.length - x.length));
}

export function peopleWant(q: string): PeopleWant {
  const t = n(q), w: PeopleWant = {};
  if (has(t, ['my country', 'home country', 'same country', 'from where i m from', 'from where im from', 'same background'])) w.sameCountry = true;
  if (has(t, ['my school', 'same school', 'my university', 'same university', 'my college', 'same college', 'my campus'])) w.sameSchool = true;
  if (has(t, ['my major', 'same major', 'my program', 'same program', 'same field'])) w.sameMajor = true;
  if (!w.sameCountry) {
    const c = countries().find(c => t.includes(` ${n(c).trim()} `));
    const d = Object.keys(DEMONYM).find(k => t.includes(` ${k} `) && !(k === 'korean' && /speak/.test(t)) && !LANGS.includes(k));
    if (c) w.country = c; else if (d) w.country = DEMONYM[d];
  }
  const lang = /\b(speak|speaks|speaking|speakers?)\b/.test(t) ? LANGS.find(l => t.includes(` ${l} `)) : undefined;
  if (lang) w.language = lang[0]!.toUpperCase() + lang.slice(1);
  const open = OPEN_TO.find(([, ws]) => has(t, ws)); if (open) w.openTo = open[0];
  const hob = t.match(/\b(?:who (?:like|likes|love|loves|enjoy|enjoys|play|plays|do|does|are into|is into)|into|interested in|likes?|loves?|plays?|hobbies? (?:like|such as)?|similar hobbies like)\s+([\p{L} ]+?)\s*$/u);
  if (hob) { const h = tidy(hob[1]!.replace(/\b(too|as well|also|and stuff)\b/g, '')); if (h && h.split(' ').length <= 3 && !/^(me|people|this)$/.test(h)) w.hobby = h; }
  const named = q.match(/\b[Cc]onnect (?:me )?with ([A-Z][\p{L}'-]+)(?:\s|$)/u); if (named && !/^(People|Someone|Students|Others)$/.test(named[1]!)) w.name = named[1];
  return w;
}

/* ---------------------------------------------------------------- map */
const MAP_ONLY = /^ (?:show |open |see )?(?:me )?(?:the |a |my )?map (?:please )?$/;
const MAP_CIRCLE = /\b(?:my (?:circle|connections|friends) (?:on the map|nearby|near me|around me|around)|where are my (?:friends|connections|circle)|(?:my )?circle on (?:the|a) map)\b/;
const MAP_EVENTS = /\b(?:(?:events?|things to do|what s happening) (?:near me|around me|nearby|on the map|for me|close by)|nearby events|events (?:matching|that match|for) my interests|events i d like|events i would like)\b/;
const MAP_FOOD = /\b(?:(?:restaurants?|places to eat|somewhere to eat|dinner|lunch|cafes?|coffee shops?) (?:near me|nearby|around me|close by|within walking distance|on the map)|walk(?:ing)? (?:time |distance )?to (?:a |the )?(?:nearest |closest )?restaurants?)\b/;
/** "restaurants near Georgia Tech", "where to eat around tech square", "bakeries by gatech" (Dec 16, 2026). */
const FOOD_NEAR = /\b(restaurants?|places? to eat|somewhere to eat|eat|food|dinner|lunch|bakery|bakeries|bars?)\b(?: [a-z0-9 ]*?)? (?:near|around|close to|next to|by|in) (.+?) $/;
const HERE = /^(me|here|us|my (?:place|location|area)|where i am|campus|my campus|school|my school)$/;
const MAP_WALK = /\b(?:walk|walking)(?: time| distance)? (?:to|from here to|from me to) (.+)$/;
const MAP_TRANSIT = /\b(?:bus|buses|train|trains|transit|marta|subway|public transport)(?: route| routes)? (?:to|from here to|from me to) (.+)$/;
const MAP_ROUTE = /\b(?:directions|route|how (?:do|can) i get|how to get|get me|take me|best way to get|fastest way to get)(?: to)? (.+)$/;
const MAP_WHERE = /^ (?:where is|where s|wheres|locate|find|show me|show) (.+?)(?: on (?:the|a) map)? $|\b(.+?) on (?:the|a) map\b|\bmap of (.+)$/;
const cleanTarget = (s: string) => s.replace(/\b(please|from here|from me|right now|now|on (the|a) map)\b/g, '').replace(/\s+/g, ' ').trim();

/** A map question, or null. `t` is the normalised question (see n()). */
export function mapIntent(t: string): Extract<Intent, { kind: 'map' }> | null {
  if (MAP_ONLY.test(t)) return { kind: 'map' };
  if (MAP_CIRCLE.test(t)) return { kind: 'map', show: 'circle' };
  if (MAP_FOOD.test(t)) return { kind: 'map', show: 'food', ...(/\bwalk/.test(t) ? { travel: 'walk' as const } : {}) };
  const fn = t.match(FOOD_NEAR);
  if (fn) {
    const near = cleanTarget(fn[2]!.replace(/\b(please|right now|tonight|today)\b/g, '')).replace(/^the /, '');
    const placeKind = /^bak/.test(fn[1]!) ? 'bakery' as const : /^bar/.test(fn[1]!) ? 'bar' as const : 'restaurant' as const;
    if (near && near.split(' ').length <= 6) return HERE.test(near) ? { kind: 'map', show: 'food', placeKind } : { kind: 'map', show: 'food', near, placeKind };
  }
  if (MAP_EVENTS.test(t)) return { kind: 'map', show: 'events' };
  const walk = t.match(MAP_WALK); if (walk) { const target = cleanTarget(walk[1]!); if (target) return { kind: 'map', target, travel: 'walk' }; }
  const bus = t.match(MAP_TRANSIT); if (bus) { const target = cleanTarget(bus[1]!); if (target) return { kind: 'map', target, travel: 'transit' }; }
  const go = t.match(MAP_ROUTE); if (go) { const target = cleanTarget(go[1]!.replace(/^(to|from here to) /, '')); if (target) return { kind: 'map', target, travel: /\bwalk/.test(t) ? 'walk' : 'transit' }; }
  const where = t.match(MAP_WHERE);
  if (where) {
    const target = cleanTarget(where[1] ?? where[2] ?? where[3] ?? '');
    // "find people from India" or "show me events" are other answers; only place-like targets go to the map.
    if (target && !/\b(people|students|someone|events?|listings?|posts?|feed|jobs?)\b/.test(target) && (/^ (where|locate)/.test(t) || / on (the|a) map /.test(t) || /\bmap of\b/.test(t))) return { kind: 'map', target };
  }
  return null;
}

/** The answer a question routes to, or null for universal search. */
export function intentFor(raw: string): Intent | null {
  const q = raw.trim(), t = n(q);
  if (!q) return null;
  if (has(t, ['checklist', 'first week', 'arrival checklist', 'errands'])) return { kind: 'checklist' };
  const m = mapIntent(t); if (m) return m;

  // Selling wins over buying ("I want to sell my desk, someone buy it").
  const sell = t.match(SELL);
  if (sell && !/\b(where|who) (can|do|to) (i )?sell\b/.test(t) || /\bfor sale\b/.test(t) && /\b(my|i have|i ve got|im|i m)\b/.test(t)) {
    return { kind: 'sell', item: tidy((sell?.[2] ?? '').replace(/\b(on|in) (caravan|the marketplace)\b.*$/, '')) };
  }
  const buy = t.match(BUY);
  if (buy) {
    const item = tidy(buy[2] ?? '');
    if (PLACE_GOODS.some(g => ` ${item} `.includes(` ${g} `)) || /\bwhere (can|do|to) (i )?(buy|order|shop)\b/.test(t) && PLACE_KINDS.some(([, ws]) => has(t, ws))) {
      return discover(t);
    }
    return { kind: 'buy', item };
  }
  if (/\b(for sale|second hand|secondhand|used furniture|cheap furniture|textbooks for sale)\b/.test(t)) return { kind: 'buy', item: tidy(q.toLowerCase().replace(/\b(for sale|second hand|secondhand)\b/g, '')) };
  if (has(t, ['marketplace', 'market place', 'market', 'listings', 'my listings'])) return { kind: 'market' };

  // Feed: share what I'm up to, or see what others are up to.
  if (FEED_SHARE.test(t)) return { kind: 'feed', mode: 'share' };
  const watch = t.match(FEED_WATCH);
  if (watch) {
    const subj = (watch[2] ?? '').trim();
    const following = /\b(follow|following|i follow|my friends|my connections)\b/.test(t);
    const who = subj && !/^(people|everyone|everybody|anyone|others|my friends|friends|folks|members|the people|people i|you|they|we|caravan|happening)$/.test(subj) && !/\b(follow|people|friends)\b/.test(subj)
      ? subj.split(' ')[0]!.replace(/^./, c => c.toUpperCase()) : undefined;
    if (subj === 'happening' || subj === 'going on') return { kind: 'events' };
    return { kind: 'feed', mode: following ? 'following' : 'everyone', ...(who ? { who } : {}) };
  }
  if (/\b(people i follow|those i follow|who i follow|my following)\b/.test(t)) return { kind: 'feed', mode: 'following' };

  // Events before people and places: "Indian events this weekend" is an events question.
  if (has(t, EVENT_WORDS)) return { kind: 'events' };

  if (PEOPLE.test(t)) return { kind: 'people', want: peopleWant(q) };

  // A price with no other ask ("cheap desk under $50") is shopping.
  if (/\$\s?\d/.test(q) && !/\b(rent|salary|tuition|fee|fees|visa|tax|cost of living|budget for)\b/.test(t)) return { kind: 'buy', item: tidy(q.toLowerCase()) };

  if (PLACE_KINDS.some(([, ws]) => has(t, ws)) || has(t, ['places', 'discover', 'map', 'near campus', 'around campus'])) return discover(t);
  return null;
}

function discover(t: string): Intent {
  const place = PLACE_KINDS.find(([, ws]) => has(t, ws))?.[0];
  const tags = PLACE_TAGS.filter(([, ws]) => has(t, ws)).map(([k]) => k).filter(k => !(k === 'groceries' && place === 'food'));
  return { kind: 'discover', ...(place ? { place } : {}), tags };
}
