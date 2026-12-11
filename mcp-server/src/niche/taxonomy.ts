// Theme taxonomy (Pass 282). Keyword rules turn tags, titles and text into theme keys. Phrased as interests and
// activities, never as identity ("South Asian food", not "South Asian"). Anything not covered becomes a 'tag:' theme
// when the same tag repeats.
import type { NicheTheme } from './schemas.js';
export type Rule = { key: string; label: string; kind: NicheTheme['kind']; rx: RegExp };
export const TAXONOMY: Rule[] = [
  { key: 'south-asian-food', label: 'South Asian food', kind: 'food', rx: /\b(biryani|dosa|curry|indian (food|cuisine|restaurant|buffet)|tandoor|chaat|masala|desi food|pakistani food|nepali food|momo)\b/i },
  { key: 'korean-food', label: 'Korean food', kind: 'food', rx: /\b(korean (bbq|food|restaurant)|kbbq|bibimbap|tteok|soju|kimchi)\b/i },
  { key: 'east-asian-food', label: 'Chinese and Japanese food', kind: 'food', rx: /\b(dim sum|hot ?pot|ramen|sushi|izakaya|dumpling|bao|szechuan|sichuan|xiao long)\b/i },
  { key: 'mexican-latin-food', label: 'Mexican and Latin food', kind: 'food', rx: /\b(taco|taqueria|burrito|pupusa|arepa|empanada|mexican (food|restaurant)|birria)\b/i },
  { key: 'boba-cafes', label: 'Boba and café culture', kind: 'food', rx: /\b(boba|bubble tea|milk tea|matcha|caf[eé]|coffee ?shop|espresso|latte)\b/i },
  { key: 'buford-hwy', label: 'Buford Highway food crawl', kind: 'place', rx: /\bbuford (hwy|highway)\b/i },
  { key: 'language-exchange', label: 'Language exchange', kind: 'culture', rx: /\b(language exchange|conversation (table|club)|tandem|언어 ?교환|intercambio|english practice)\b/i },
  { key: 'cultural-festivals', label: 'Cultural festivals', kind: 'culture', rx: /\b(diwali|holi|lunar new year|chuseok|eid (festival|celebration)|navratri|garba|d[ií]a de (los )?muertos|mid-?autumn|festival)\b/i },
  { key: 'k-pop-k-culture', label: 'K-pop and Korean culture', kind: 'culture', rx: /\b(k-?pop|k-?drama|hallyu)\b/i },
  { key: 'global-dance-music', label: 'Global dance music', kind: 'activity', rx: /\b(afro ?(house|beats)|amapiano|bollywood (night|party)|reggaeton|dancehall|reggae|salsa|bachata|kizomba)\b/i },
  { key: 'live-music', label: 'Live music', kind: 'activity', rx: /\b(live music|concert|gig|open mic|jazz night|band)\b/i },
  { key: 'rooftops-nightlife', label: 'Rooftops and nightlife', kind: 'activity', rx: /\b(rooftop|nightlife|club night|lounge|bar crawl)\b/i },
  { key: 'outdoors', label: 'Hikes and the outdoors', kind: 'activity', rx: /\b(hike|hiking|trail|beltline|park run|kayak|camping|stone mountain|chattahoochee)\b/i },
  { key: 'football-soccer', label: 'Football (soccer)', kind: 'activity', rx: /\b(soccer|futbol|fútbol|premier league|pickup football|five-a-side)\b/i },
  { key: 'cricket', label: 'Cricket', kind: 'activity', rx: /\bcricket\b/i },
  { key: 'running', label: 'Running', kind: 'activity', rx: /\b(running club|run club|5k|10k|half marathon|marathon)\b/i },
  { key: 'board-games', label: 'Board games and game nights', kind: 'activity', rx: /\b(board games?|game night|chess club|mahjong|trivia)\b/i },
  { key: 'book-clubs', label: 'Book clubs', kind: 'activity', rx: /\b(book club|reading group|bookstore)\b/i },
  { key: 'photography', label: 'Photography', kind: 'activity', rx: /\b(photo ?walk|photography|film camera)\b/i },
  { key: 'cooking', label: 'Cooking at home', kind: 'food', rx: /\b(cook(ing)? (class|at home|for)|recipe|meal prep|potluck)\b/i },
  { key: 'study-spots', label: 'Study spots', kind: 'study', rx: /\b(study spot|library|quiet place to study|study session|study group|cram)\b/i },
  { key: 'research-labs', label: 'Research and labs', kind: 'study', rx: /\b(research (assistant|lab|internship)|\bRA\b|phd|lab (meeting|position))\b/i },
  { key: 'tech-hackathons', label: 'Tech and hackathons', kind: 'career', rx: /\b(hackathon|devfest|startup|founder|product design|machine learning|AI meetup|software engineer)\b/i },
  { key: 'career-networking', label: 'Career fairs and networking', kind: 'career', rx: /\b(career fair|networking|recruiter|coffee chat|resume review|mock interview|internship)\b/i },
  { key: 'housing-move-in', label: 'Housing and moving in', kind: 'community', rx: /\b(sublease|roommate|lease|move-?in|move-?out|furniture|apartment hunt)\b/i },
  { key: 'thrifting-markets', label: 'Thrifting and markets', kind: 'activity', rx: /\b(thrift|flea market|farmers market|night market|vintage)\b/i },
  { key: 'volunteering', label: 'Volunteering', kind: 'community', rx: /\b(volunteer|food bank|community service|mentor(ing)?)\b/i },
  { key: 'visa-work-auth', label: 'Visas and work authorization', kind: 'career', rx: /\b(opt|cpt|stem opt|h-?1b|i-20|sevis|work authorization)\b/i },
];
const BY_KEY = new Map(TAXONOMY.map(r => [r.key, r]));
export const ruleFor = (k: string) => BY_KEY.get(k);
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40);
// Category words are too broad to be a niche on their own ("food", "music"); they only count through a specific rule above.
const STOP = new Set(['international', 'free', 'event', 'events', 'post', 'question', 'general', 'other', 'misc', 'atlanta', 'campus', 'student', 'students', 'sample',
  'food', 'drink', 'music', 'language', 'languages', 'social', 'culture', 'cultural', 'dance', 'fun', 'community', 'study', 'career', 'sports', 'outdoors', 'nightlife', 'arts', 'art', 'travel', 'tech', 'visa']);

/** Theme keys in a piece of text plus its tags. Tags that match no rule become 'tag:<slug>'. */
export function themesOf(text: string, tags: (string | null | undefined)[] = []): string[] {
  const t = [text, ...tags].filter(Boolean).join(' ' );
  const out = new Set<string>();
  for (const r of TAXONOMY) if (r.rx.test(t)) out.add(r.key);
  for (const g of tags) { if (!g) continue; const s = slug(String(g)); if (!s || STOP.has(s) || s.length < 3) continue;
    if (![...out].some(k => (ruleFor(k)?.rx.test(String(g))))) out.add('tag:' + s); }
  return [...out];
}
export const labelOf = (k: string) => ruleFor(k)?.label ?? k.replace(/^tag:/, '').replace(/-/g, ' ').replace(/^\w/, c => c.toUpperCase());
export const kindOf = (k: string): NicheTheme['kind'] => ruleFor(k)?.kind ?? 'tag';
