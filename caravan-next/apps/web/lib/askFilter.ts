/**
 * Ask bar → page filters (Dec 16, 2026). Turns plain words ("free career events this weekend") into the address
 * parameters each page already reads, so Ask Caravan filters the page you are on without any filter rows on screen.
 *
 * Rules, in order:
 *  1. Any recognised constraint → a filter (plus leftover words as the page's search text).
 *  2. A real question with no constraint ("how do I extend OPT?") → hand it to Caravan's answer search.
 *  3. Vague words only ("something fun") → one short follow-up question with tap answers.
 *  4. Nothing specific at all ("what's on", "near me") → the closest upcoming / newest items.
 */

export type AskSection = 'events' | 'jobs' | 'market' | 'people' | 'questions' | 'other';

export interface ClarifyOption { label: string; q: string }
export type AskIntent =
  | { kind: 'filter'; section: AskSection; params: Record<string, string>; chips: string[]; near: boolean }
  | { kind: 'clarify'; section: AskSection; question: string; options: ClarifyOption[] }
  | { kind: 'nearest'; section: AskSection }
  | { kind: 'ask'; section: AskSection };

export const SECTION_LABEL: Record<AskSection, string> = { events: 'Events', jobs: 'Jobs', market: 'Marketplace', people: 'People', questions: 'Q&A', other: 'Caravan' };

/** Which page's filters Ask drives, from the path (basePath already removed by Next). */
export function sectionOf(path: string): AskSection {
  if (path.startsWith('/events')) return 'events';
  if (path.startsWith('/jobs')) return 'jobs';
  if (path.startsWith('/market')) return 'market';
  if (path.startsWith('/people')) return 'people';
  // /ask is Q&A; /askcaravan (the Ask Caravan page since Dec 19, 2026) is not.
  if (/^\/ask(?:[/?#]|$)/.test(path) || path.startsWith('/questions')) return 'questions';
  return 'other';
}
export const SECTION_PATH: Record<Exclude<AskSection, 'other'>, string> = { events: '/events/', jobs: '/jobs/', market: '/market/', people: '/people/', questions: '/ask/' };

/** Every parameter Ask may set on a page; anything else in the address is left alone. */
export const ASK_KEYS: Record<AskSection, string[]> = {
  events: ['q', 'f', 'free', 'near'],
  jobs: ['q', 'visa', 'for', 'saved', 'mine'],
  market: ['q', 'cat', 'sort'],
  people: ['q', 'cohort', 'home', 'country', 'school', 'class'],
  questions: ['q', 'topic', 'sort'],
  other: [],
};

const STOP = new Set(('a an the and or of for to in on at near me my i im i\'m please show find get give list want looking look some any anything all is are be with from that this these those me us our your can could would will do does what whats what\'s where when which who how there here just only only ' +
  'events event jobs job roles role listings listing things stuff people students someone questions question around nearby closest close soon upcoming').split(/\s+/));
const QUESTION = /^(how|why|can|could|should|do|does|is|are|am|will|would|when|what|which|who|where)\b.*\?$|^(how|why|can|could|should|do i|does|is it|am i|will i|would)\b/i;
const VAGUE = /\b(fun|cool|good|nice|interesting|something|anything good|ideas?|recommend|suggest|bored|vibe)\b/i;
const NEAREST = /\b(near me|nearby|closest|close by|around (me|here)|what'?s on|whats happening|happening|upcoming|soonest)\b/i;

const has = (t: string, re: RegExp) => re.test(t);
function leftover(t: string, used: RegExp[]) {
  let s = ' ' + t.toLowerCase() + ' ';
  for (const re of used) s = s.replace(new RegExp(re.source, 'gi'), ' ');
  return s.replace(/[^\p{L}\p{N}+#.\- ]/gu, ' ').split(/\s+/).filter(w => w.length > 1 && !STOP.has(w) && !/^\d{1,2}$/.test(w)).join(' ').trim();
}

interface Rule { re: RegExp; key: string; value: string; chip: string; multi?: boolean }

const EVENT_RULES: Rule[] = [
  { re: /\b(free|no cost|\$0)\b/, key: 'free', value: '1', chip: 'Free' },
  { re: /\b(this weekend|weekend|saturday|sunday)\b/, key: 'f', value: 'weekend', chip: 'This weekend' },
  { re: /\b(visa|immigration|clinic|opt|h-?1b|sevis|i-?20)\b/, key: 'f', value: 'visa', chip: 'Visa clinics' },
  { re: /\b(career|tech|networking|resume|hackathon|recruit\w*|job fair|career fair)\b/, key: 'f', value: 'career', chip: 'Tech & career' },
  { re: /\b(social|mixer|party|parties|meet people|hang ?out|meetup)\b/, key: 'f', value: 'social', chip: 'Social & mixers' },
  { re: /\b(online|virtual|zoom|remote)\b/, key: 'f', value: 'virtual', chip: 'Virtual' },
];
const JOB_RULES: Rule[] = [
  { re: /\b(h-?1b|sponsor\w*)\b/, key: 'visa', value: 'h1b', chip: 'H-1B sponsor', multi: true },
  { re: /\bo-?1\b/, key: 'visa', value: 'o1', chip: 'O-1 friendly', multi: true },
  { re: /\b(stem opt|opt|cpt)\b/, key: 'visa', value: 'opt-cpt', chip: 'F-1 OPT / STEM OPT', multi: true },
  { re: /\b(intern|internship|internships|co-?op)\b/, key: 'visa', value: 'internship', chip: 'Internships', multi: true },
  { re: /\b(cap[- ]exempt|university|universities|college)\b/, key: 'visa', value: 'university', chip: 'Cap-exempt', multi: true },
  { re: /\b(remote|work from home|wfh)\b/, key: 'visa', value: 'remote', chip: 'Remote', multi: true },
  { re: /\b(full[- ]time|new grad)\b/, key: 'visa', value: 'full-time', chip: 'Full-time', multi: true },
  { re: /\bsaved\b/, key: 'saved', value: '1', chip: 'Saved' },
  { re: /\b(tracking|applied|my applications)\b/, key: 'mine', value: '1', chip: 'Tracking' },
  { re: /\b(on an? h-?1b|already on h-?1b|transfer)\b/, key: 'for', value: 'h1b', chip: 'For people on an H-1B' },
];
const MARKET_CATS: [RegExp, string, string][] = [
  [/\b(furniture|desk|chair|sofa|couch|table|dresser|shelf)\b/, 'furniture', 'Furniture'],
  [/\b(kitchen|pan|pot|microwave|rice cooker|utensils?)\b/, 'kitchen', 'Kitchen'],
  [/\b(bed|mattress|bedding|pillow|duvet)\b/, 'bedding', 'Bed & bedding'],
  [/\b(clothes|jacket|coat|winter|boots?)\b/, 'clothes', 'Clothes & winter gear'],
  [/\b(bike|bikes|bicycle|scooter)\b/, 'bikes', 'Bikes & getting around'],
  [/\b(laptop|monitor|electronics|computer|phone|tech|keyboard)\b/, 'electronics', 'Computers & tech'],
  [/\b(textbooks?|books?|calculator)\b/, 'books', 'Textbooks & study'],
  [/\b(room|sublease|sublet|apartment|housing|lease)\b/, 'housing', 'Apartments & housing'],
];
const TOPICS: [RegExp, string, string][] = [
  [/\b(stem opt|opt)\b/, 'opt', 'OPT / STEM OPT'],
  [/\b(h-?1b|o-?1)\b/, 'h1b', 'H-1B & O-1'],
  [/\b(f-?1|sevis|i-?20|travel signature)\b/, 'f1', 'F-1 & SEVIS'],
  [/\b(admission|admissions|apply to|application to|sat|gre|toefl|ielts)\b/, 'admissions', 'US Admissions'],
];

const clarify: Record<Exclude<AskSection, 'other'>, { question: string; options: ClarifyOption[] }> = {
  events: { question: 'What kind of event are you after?', options: [
    { label: 'Meet people', q: 'social events' }, { label: 'Career & tech', q: 'career events' },
    { label: 'Free this weekend', q: 'free events this weekend' }, { label: 'Just what’s closest', q: 'events near me' }] },
  jobs: { question: 'What kind of role should I look for?', options: [
    { label: 'Internships', q: 'internships' }, { label: 'H-1B sponsors', q: 'jobs that sponsor h-1b' },
    { label: 'Remote', q: 'remote jobs' }, { label: 'Newest roles', q: 'newest jobs' }] },
  market: { question: 'What are you shopping for?', options: [
    { label: 'Furniture', q: 'furniture' }, { label: 'Free stuff', q: 'free listings' },
    { label: 'A room', q: 'sublease rooms' }, { label: 'Newest listings', q: 'newest listings' }] },
  people: { question: 'Who would you like to meet?', options: [
    { label: 'From my country', q: 'people from my country' }, { label: 'Alumni', q: 'alumni' },
    { label: 'Current students', q: 'current students' }, { label: 'Everyone', q: 'everyone' }] },
  questions: { question: 'Which topic is your question about?', options: [
    { label: 'F-1 & SEVIS', q: 'f-1 questions' }, { label: 'OPT', q: 'opt questions' },
    { label: 'H-1B & O-1', q: 'h-1b questions' }, { label: 'Admissions', q: 'admissions questions' }] },
};

/** `me` lets "from my country" become a real country name; nothing else about the member is used. */
export function parseAsk(section: AskSection, raw: string, me: { country?: string | null } = {}): AskIntent {
  const t = raw.trim().toLowerCase();
  if (!t) return { kind: 'nearest', section };
  if (section === 'other') return { kind: 'ask', section };
  if (/^(everyone|show (me )?everything|all|clear|reset|clear (all )?filters|start over)$/.test(t)) return { kind: 'filter', section, params: {}, chips: [], near: false };

  const params: Record<string, string> = {}, chips: string[] = [], used: RegExp[] = [];
  const add = (r: Rule) => {
    if (r.multi) params[r.key] = [...(params[r.key] ? params[r.key]!.split(',') : []), r.value].filter((v, i, a) => a.indexOf(v) === i).join(',');
    else params[r.key] = r.value;
    chips.push(r.chip); used.push(r.re);
  };

  if (section === 'events') EVENT_RULES.forEach(r => { if (has(t, r.re) && !(r.key === 'f' && params.f)) add(r); });
  if (section === 'jobs') JOB_RULES.forEach(r => { if (has(t, r.re)) add(r); });
  if (section === 'market') {
    if (has(t, /\b(free|giveaway|for free)\b/)) { params.sort = 'low'; chips.push('Cheapest first'); used.push(/\b(free|giveaway|for free)\b/); }
    if (has(t, /\b(cheap|cheapest|budget|under \$?\d+|low price)\b/)) { params.sort = 'low'; if (!chips.includes('Cheapest first')) chips.push('Cheapest first'); used.push(/\b(cheap|cheapest|budget|under \$?\d+|low price)\b/); }
    if (has(t, /\b(newest|latest|new listings|recent)\b/)) { params.sort = 'new'; chips.push('Newest first'); used.push(/\b(newest|latest|new listings|recent)\b/); }
    const c = MARKET_CATS.find(([re]) => has(t, re));
    if (c) { params.cat = c[1]; chips.push(c[2]); used.push(c[0]); }
  }
  if (section === 'people') {
    if (has(t, /\b(requests?|pending)\b/)) { params.cohort = 'requests'; chips.push('Requests'); used.push(/\b(requests?|pending)\b/); }
    else if (has(t, /\balumni|graduated|grads?\b/)) { params.cohort = 'alumni'; chips.push('Alumni'); used.push(/\balumni|graduated|grads?\b/); }
    else if (has(t, /\b(current|students?|still studying)\b/) && !has(t, /\bfrom\b/)) { params.cohort = 'current'; chips.push('Current students'); used.push(/\b(current|students?|still studying)\b/); }
    if (has(t, /\b(my country|from home|same country|back home)\b/)) {
      if (me.country) { params.country = me.country; chips.push(`From ${me.country}`); } else { params.home = '1'; chips.push('From your home country'); }
      used.push(/\b(my country|from home|same country|back home|people from)\b/);
    } else {
      const m = t.match(/\bfrom ([a-z][a-z .'-]{2,30})$/);
      if (m) { const c = m[1]!.replace(/\b\w/g, x => x.toUpperCase()); params.country = c; chips.push(`From ${c}`); used.push(new RegExp(`from ${m[1]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)); }
    }
    const at = t.match(/\b(?:at|from the|studying at) ((?:university|college|georgia|uc|mit|nyu|[a-z]+ (?:university|college|tech|state))[a-z .'&-]{0,40})$/);
    if (at && !params.country) { const sc = at[1]!.trim(); params.school = sc; chips.push(sc.replace(/\b\w/g, x => x.toUpperCase())); used.push(new RegExp(at[0]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))); }
    const y = t.match(/\b(?:class of |'?)(20\d\d)\b/);
    if (y) { params.class = y[1]!; chips.push(`Class of ${y[1]}`); used.push(/\b(class of |'?)20\d\d\b/); }
  }
  if (section === 'questions') {
    const tp = TOPICS.find(([re]) => has(t, re));
    if (tp) { params.topic = tp[1]; chips.push(tp[2]); used.push(tp[0]); }
    if (has(t, /\b(top|popular|most (replies|answered|discussed))\b/)) { params.sort = 'top'; chips.push('Most replies first'); used.push(/\b(top|popular|most (replies|answered|discussed))\b/); }
  }

  const words = leftover(t, [...used, NEAREST, VAGUE, /\b(questions?|people|members?)\b/]);
  const near = has(t, NEAREST);
  const question = QUESTION.test(raw.trim());
  // A how/why/can… question is a question even when it names a filter word ("how do I apply for OPT?"), unless it asks
  // to see listings ("can you show me OPT roles?").
  const listing = /\b(show|find|list|filter|any|which (events?|jobs?|roles?|listings?)|where (are|is) (the )?(events?|jobs?))\b/.test(t);
  if (question && section !== 'questions' && (!chips.length || !listing)) return { kind: 'ask', section };
  if (!chips.length && !words && has(t, VAGUE)) return { kind: 'clarify', section, ...clarify[section] };
  if (!chips.length && !words) {
    if (section === 'jobs' && params.sort === undefined && /\b(newest|latest|recent)\b/.test(t)) return { kind: 'filter', section, params: {}, chips: ['Newest roles'], near: false };
    return { kind: 'nearest', section };
  }
  if (words) { params.q = words; chips.push(`“${words}”`); }
  if (section === 'events' && near) { params.near = '1'; chips.push('Closest first'); }
  return { kind: 'filter', section, params, chips, near };
}

/** The new address for a filter: Ask's own keys are replaced, every other parameter is kept. */
export function applyParams(section: AskSection, current: string, params: Record<string, string>) {
  const p = new URLSearchParams(current);
  for (const k of ASK_KEYS[section]) p.delete(k);
  for (const [k, v] of Object.entries(params)) if (v) p.set(k, v);
  return p.toString();
}

/** Pages that keep their filters in component state listen for this, so Ask can drive them without new routes. */
export const ASK_FILTER_EVENT = 'caravan:ask-filter';
export interface AskFilterDetail { section: AskSection; params: Record<string, string> }
export function broadcastFilter(d: AskFilterDetail) { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<AskFilterDetail>(ASK_FILTER_EVENT, { detail: d })); }
/** Read a page's Ask parameters from the current address (for pages without useSearchParams). */
export function readAskParams(section: AskSection): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const p = new URLSearchParams(window.location.search), out: Record<string, string> = {};
  for (const k of ASK_KEYS[section]) { const v = p.get(k); if (v) out[k] = v; }
  return out;
}
