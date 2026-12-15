/**
 * Text matching helpers (Dec 14, 2026): content words of a query, and a stable re-rank by those words. Pure functions, so they are deterministic and unit-tested.
 */
/** Lower-case, accents stripped, punctuation to spaces, padded with spaces so ` word` matches a word start. */
const normalize = (s: string) => ' ' + s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}$]+/gu, ' ').replace(/\s+/g, ' ').trim() + ' ';

const STOP = new Set(['the', 'a', 'an', 'in', 'on', 'at', 'for', 'to', 'of', 'and', 'or', 'with', 'me', 'my', 'i', 'is', 'are', 'any',
  'find', 'show', 'looking', 'want', 'need', 'who', 'what', 'where', 'near', 'some', 'students', 'student', 'people', 'from', 'this', 'that']);
/** Content words of the query, for overlap scoring. */
export const queryWords = (q: string) => normalize(q).trim().split(' ').filter(w => w.length > 2 && !STOP.has(w));
const overlap = (words: string[], text: string) => { const t = normalize(text); return words.filter(w => t.includes(` ${w}`)).length; };

/** Generic text re-rank for events and posts that come from the API. Stable: ties keep the API's own order. */
export function rankByText<T>(q: string, items: T[], text: (t: T) => string): T[] {
  const words = queryWords(q);
  if (!words.length) return items;
  return items.map((t, i) => ({ t, i, s: overlap(words, text(t)) })).sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.t);
}
