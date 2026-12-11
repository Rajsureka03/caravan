// Privacy layer (Pass 282): redaction, coarsening, sensitive-place rules and the "no surveillance phrasing" check.
import type { Area, Granularity } from './schemas.js';

const RX: [string, RegExp, string][] = [
  ['email', /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]'],
  ['url', /\bhttps?:\/\/\S+/gi, '[link]'],
  ['phone', /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '[phone]'],
  ['handle', /(^|\s)@[A-Za-z0-9_.]{2,30}\b/g, '$1[someone]'],
  ['address', /\b\d{1,6}\s+(?:[A-Z][a-z]+\.?\s){1,4}(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Ct|Court|Pl|Place|Pkwy|Hwy|Terrace|Ter)\b\.?(?:\s*(?:NE|NW|SE|SW|N|S|E|W))?/g, '[address]'],
  ['number', /\b\d{3}-\d{2}-\d{4}\b|\b(?:\d[ -]?){13,19}\b/g, '[number]'],
];

/** Redact contact details, links, handles, street addresses and ID/card-like numbers. */
export function redact(text: string | null | undefined, max = 280): { text: string; removed: string[] } {
  let t = String(text || '').replace(/\s+/g, ' ').trim(); const removed: string[] = [];
  for (const [k, re, rep] of RX) { const n = t.replace(re, rep); if (n !== t) { removed.push(k); t = n; } }
  if (t.length > max) t = t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
  return { text: t, removed };
}

/** Coordinates rounded to ~1 km, or dropped at city granularity. */
export const coarsen = (lat: number | null | undefined, lng: number | null | undefined, g: Granularity) =>
  g === 'city' || lat == null || lng == null || !Number.isFinite(+lat) || !Number.isFinite(+lng) ? null : { lat: Math.round(+lat * 100) / 100, lng: Math.round(+lng * 100) / 100 };

/** The area at the member's granularity. */
export const areaAt = (a: Area, g: Granularity): Area => g === 'city' ? { city: a.city } : { city: a.city, neighborhood: a.neighborhood };
export const areaLabel = (a: Area) => a.neighborhood || a.city || '';

// Places whose mere presence says something sensitive (health, faith, legal, government, someone's home).
const SENSITIVE_PLACE = /\b(clinic|hospital|urgent care|pharmacy|dental|dentist|therap|counsel|rehab|mental|planned parenthood|church|mosque|temple|synagogue|gurdwara|chapel|cathedral|court ?house|courthouse|police|jail|immigration|uscis|consulate|embassy|attorney|law office|lawyer|bail|dmv|social security|home|apartment|residence|dorm room)\b/i;
export const isSensitivePlace = (...s: (string | null | undefined)[]) => SENSITIVE_PLACE.test(s.filter(Boolean).join(' '));

// Topics that would reveal protected or sensitive facts if written about unprompted.
export const SENSITIVE_TOPICS = new Set(['visa-work-auth', 'health', 'faith', 'politics']);

/** Problems a draft must not have. Returns a list of human-readable issues (empty = clean). */
export function surveillanceIssues(text: string): string[] {
  const t = String(text || ''), out: string[] = [];
  if (/\b(I|we) (saw|noticed|tracked|see) (that )?you\b|\byou (went|were|visited|checked in|stopped|spent \d)/i.test(t)) out.push('reads like a surveillance recap ("I saw you…", "you went to…")');
  if (/\b\d{1,2}:\d{2}\s?(am|pm)?\b|\b\d{1,2}\s?(am|pm)\b/i.test(t)) out.push('quotes an exact time');
  if (/\b\d{1,6}\s+(?:[A-Z][a-z]+\s){1,4}(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Dr|Drive|Ln|Way|Ct|Pl|Pkwy|Hwy|Terrace)\b/.test(t)) out.push('quotes a street address');
  if (/-?\d{1,3}\.\d{3,},\s*-?\d{1,3}\.\d{3,}/.test(t)) out.push('quotes coordinates');
  if (/\b(on|last) (mon|tues|wednes|thurs|fri|satur|sun)day (at|night at)\b/i.test(t)) out.push('pins a visit to a specific day and time');
  if (/\[(email|phone|someone|address|number)\]/.test(t)) out.push('contains a redaction placeholder');
  return out;
}
