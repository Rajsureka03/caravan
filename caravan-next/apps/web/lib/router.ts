/**
 * The intent router (Dec 15, 2026 spec "unified prompt-driven experience"). Every prompt typed into the one prompt bar is
 * classified into one primary intent, plus secondary intents (shown as "also" pills) and, for Market, a buy/sell/rent/trade
 * action. The exact text the member typed is kept as `query` and handed to the view that answers it.
 *
 *   physical_hub · free or paid physical items, when searched for (home is the prompt bar alone) (clothes, shoes, furniture, kitchen, bikes, electronics)
 *   people       · find, meet or connect with students and members
 *   events       · things to do: events, meetups, workshops, campus happenings
 *   market       · an explicit buy / sell / rent / sublease / trade, or services and information
 *   history      · the member's OWN past: searches, posts, listings, saved items, registrations, conversations
 *   discover     · open browsing ("show me around", "anything going on?") and anything ambiguous
 *   ask          · questions that want a direct answer (how-to, visas, places near campus, the map)
 *
 * Pure: no network, no React. Built on the older question rules in components/chat/intents.ts.
 */
import { intentFor, type Intent } from '@/components/chat/intents';

export type PrimaryIntent = 'physical_hub' | 'people' | 'events' | 'market' | 'history' | 'discover' | 'ask';
export type MarketAction = 'buy' | 'sell' | 'rent' | 'trade' | 'browse';
export interface Route {
  query: string;
  primaryIntent: PrimaryIntent;
  secondaryIntents: PrimaryIntent[];
  marketAction?: MarketAction;
  /** The thing being bought or sold, when the prompt names one ("sell my desk" → "desk"). */
  item?: string;
  /** 'low' when nothing in the prompt pointed anywhere: Discover answers, and the pills invite a better match. */
  confidence: 'high' | 'low';
  /** What the older question rules made of the prompt (People matching and Ask use it). */
  legacy: Intent | null;
  /** Empty the search box after submitting: every view except the physical Hub, which keeps the text as its filter. */
  clearInput: boolean;
  /** History is personal: shown only to a signed-in member. */
  requiresAuth: boolean;
  /** True when `requiresAuth` and nobody is signed in: the view asks them to sign in instead. */
  blocked: boolean;
}
export interface RouteContext { signedIn: boolean }

/** How each view names itself above its results (there are no tabs: the layout says what it is). */
export const INTENTS: { id: PrimaryIntent; label: string }[] = [
  { id: 'physical_hub', label: 'Items' }, { id: 'people', label: 'People' }, { id: 'events', label: 'Events' }, { id: 'market', label: 'Market' },
  { id: 'history', label: 'Your history' }, { id: 'discover', label: 'Browsing' }, { id: 'ask', label: 'Answer' },
];
export const intentLabel = (i: PrimaryIntent) => INTENTS.find(x => x.id === i)!.label;

const n = (s: string) => ' ' + s.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}$?]+/gu, ' ').replace(/\?/g, ' ').replace(/\s+/g, ' ').trim() + ' ';

/** Physical goods people pass on to each other. Matched as whole words (plurals included where they read naturally). */
export const PHYSICAL_WORDS = [
  'clothes', 'clothing', 'jacket', 'jackets', 'coat', 'coats', 'winter gear', 'winter coat', 'sweater', 'sweaters', 'hoodie', 'hoodies', 'jeans', 'pants', 'shirt', 'shirts',
  'dress', 'dresses', 'shoes', 'shoe', 'sneakers', 'boots', 'sandals', 'heels', 'furniture', 'desk', 'desks', 'chair', 'chairs', 'table', 'tables', 'sofa', 'couch', 'bed',
  'mattress', 'bed frame', 'dresser', 'shelf', 'shelves', 'bookshelf', 'lamp', 'lamps', 'rug', 'mirror', 'curtains', 'kitchenware', 'kitchen stuff', 'pots', 'pans', 'pot',
  'pan', 'plates', 'bowl', 'bowls', 'cups', 'mugs', 'utensils', 'cutlery', 'rice cooker', 'microwave', 'kettle', 'toaster', 'blender', 'air fryer', 'fridge', 'mini fridge',
  'fan', 'heater', 'vacuum', 'iron', 'bike', 'bikes', 'bicycle', 'scooter', 'helmet', 'monitor', 'keyboard', 'mouse', 'laptop', 'tv', 'printer', 'headphones', 'charger',
  'calculator', 'textbook', 'textbooks', 'backpack', 'suitcase', 'luggage', 'hangers', 'bedding', 'pillow', 'pillows', 'blanket', 'blankets', 'sheets', 'towels',
  'tools', 'hardware', 'drill', 'household', 'appliance', 'appliances', 'dorm stuff', 'free stuff', 'items', 'stuff for my dorm', 'stuff for my apartment',
];

const HISTORY = /\b(my (history|past|previous|recent|old|own) |my (searches|search history|prompts|questions|posts|listings|rsvps|registrations|saved|saves|bookmarks|messages|inquiries|activity|check ins|checkins)|what (did|have) i (search|searched|ask|asked|post|posted|list|listed|save|saved|rsvp|register)|(things|stuff|items|events|posts) i (saved|liked|posted|listed|rsvpd|registered|searched|bookmarked)|past (searches|prompts|questions|chats)|search history|i searched (for )?|i asked (before|earlier|yesterday|last)|show (me )?my (history|past))/;
const BROAD = /^ (browsing|i m browsing|im browsing|just looking|random stuff|random|something random|show me random stuff|show me anything|anything|show me around|anything (going on|happening|new|fun|interesting)|what s (new|going on|happening|up)|whats (new|going on|happening|up)|surprise me|browse|just browsing|explore|let me explore|i m bored|im bored|what can i do here|discover|show me something|show me what s new|whats around|what s around|who s around|whos around)( (here|around|on caravan|today|right now))? $/;
/** "people to meet online", "find students like me", "alumni in data science", "mentors from Nigeria", "connect with classmates". */
const PEOPLE_ASK = /\b(people|students?|classmates?|peers?|mentors?|alumni|alums?|grads?|friends?|seniors|juniors|freshmen|prospective students?)\b.*\b(meet|connect|to know|online|remote|near|nearby|from|like me|in|at|who|studying|speak|speaks)\b|\b(meet|connect with|find|looking for|know any)\b.*\b(people|students|classmates|peers|mentors?|alumni|friends)\b/;
const WHEN_WORDS = /\b(tonight|today|tomorrow|this weekend|weekend|this week|friday|saturday|sunday|event|events|meetup|meetups|party|parties)\b/;
const BUY_VERB = /\b(buy|buying|purchase|purchasing|shop for|shopping for|looking to buy|want to buy|need to buy|order)\b/;
const RENT = /\b(rent|renting|for rent|sublease|subleasing|sublet|subletting|lease takeover|take over my lease|room for rent|roommate wanted)\b/;
const TRADE = /\b(trade|trading|swap|swapping|barter)\b|\bexchange (my|a|an|for)\b/;
const SERVICE = /\b(tutor|tutoring|tutors|service|services|hire|hiring someone|moving help|help me move|airport pickup|cleaning|resume review|lessons|notes for|study guide|information on|info on|selling info|sell info)\b/;
const QUESTION = /^ (how|what|why|when|where|who|which|can|could|should|do|does|did|is|are|will|would|explain|tell me|help me|whats|what s|is it|am i) /;
const IMMIGRATION = /\b(visa|visas|f 1|f1|j 1|opt|stem opt|cpt|h 1b|h1b|i 20|i20|sevis|dso|ssn|social security|itin|green card|greencard|tax|taxes|uscis|immigration|work permit|ead)\b/;
const has = (t: string, words: string[]) => words.some(w => t.includes(` ${w} `));
const FREE_ITEM = /\b(free|cheap|used|second hand|secondhand)\b/;

/** Classifies one prompt. An empty prompt is the landing view. */
export function routeQuery(raw: string, ctx: RouteContext = { signedIn: false }): Route {
  const query = raw.trim(), t = n(query);
  const meta = (i: PrimaryIntent) => ({ clearInput: i !== 'physical_hub', requiresAuth: i === 'history', blocked: i === 'history' && !ctx.signedIn });
  if (!query) return { query, primaryIntent: 'physical_hub', secondaryIntents: [], confidence: 'high', legacy: null, ...meta('physical_hub') };
  const legacy = intentFor(query);
  const physical = has(t, PHYSICAL_WORDS);
  const sec = new Set<PrimaryIntent>();
  const out = (primaryIntent: PrimaryIntent, extra: Partial<Route> = {}): Route => {
    sec.delete(primaryIntent);
    return { query, primaryIntent, secondaryIntents: [...sec], confidence: 'high', legacy, ...meta(primaryIntent), ...extra };
  };
  // Everything else the prompt also hints at, for the "also" pills.
  if (physical) sec.add('physical_hub');
  if (legacy?.kind === 'people') sec.add('people');
  if (legacy?.kind === 'events' || (legacy?.kind === 'map' && legacy.show === 'events')) sec.add('events');
  if (legacy && ['buy', 'sell', 'market'].includes(legacy.kind)) sec.add('market');

  // 1. The member's own history, only when asked for in so many words.
  if (HISTORY.test(t)) return out('history');

  // 2. Explicit market actions: selling, renting / subleasing, trading, services and information.
  if (legacy?.kind === 'sell') return out('market', { marketAction: 'sell', item: legacy.item || undefined });
  if (RENT.test(t)) return out('market', { marketAction: /\b(my|i m|im|i am|i have)\b/.test(t) ? 'sell' : 'rent' });
  if (TRADE.test(t) && !/\b(language exchange|exchange student|currency exchange)\b/.test(t)) return out('market', { marketAction: 'trade' });
  if (BUY_VERB.test(t) && legacy?.kind === 'buy') {
    if (physical) sec.add('physical_hub');
    return out('market', { marketAction: 'buy', item: legacy.item || undefined });
  }
  if (SERVICE.test(t) && !QUESTION.test(t)) return out('market', { marketAction: /\b(offer|offering|i can|i do|i teach)\b/.test(t) ? 'sell' : 'browse' });

  // 3. Open browsing with no target.
  if (BROAD.test(t) && !WHEN_WORDS.test(t)) return out('discover');

  // 4. Things to do.
  if (legacy?.kind === 'events' || (legacy?.kind === 'map' && legacy.show === 'events')) return out('events');

  // 5. People.
  if (legacy?.kind === 'people' || PEOPLE_ASK.test(t)) return out('people');

  // The Hub by name (home no longer shows it).
  if (/\b(hub|primary hub|the hub)\b/.test(t)) return out('physical_hub');

  // 6. Physical items: a named item, "free …", a price, or "for sale". Lands on the Hub, scoped to the prompt.
  if (physical || legacy?.kind === 'buy' && FREE_ITEM.test(t)) { sec.add('market'); return out('physical_hub'); }
  if (legacy?.kind === 'buy') return out('market', { marketAction: 'buy', item: legacy.item || undefined });
  if (legacy?.kind === 'market') return out('market', { marketAction: 'browse' });

  // 7. Sharing what you're up to, or watching what members are up to: Discover shows member posts.
  if (legacy?.kind === 'feed') return out('discover');

  // 8. Questions, visas, places near campus, the map and the arrival checklist want a direct answer.
  if (legacy && ['discover', 'map', 'checklist'].includes(legacy.kind)) return out('ask');
  if (QUESTION.test(t) || /\?\s*$/.test(query) || IMMIGRATION.test(t)) return out('ask');

  // 9. Nothing to go on: browse, and let the pills offer the rest.
  return { ...out('discover'), confidence: 'low' };
}

/** The words of a prompt that say what to look for, without the asking ("show me", "find", "near me", "please"). */
export function searchWords(q: string, extra: RegExp | null = null): string[] {
  let s = q.toLowerCase().replace(/[’']/g, '');
  if (extra) s = s.replace(extra, ' ');
  s = s.replace(/\b(show me|show|find me|find|search for|search|look for|looking for|i need|i want|need|want|get me|are there|is there|any|anything|some|a|an|the|for|me|my|i|im|please|near me|nearby|around here|around|on caravan|in the hub|items?|stuff|things?|all|every|everything|under|below|less than|over|cheap|free|paid|used|second hand|secondhand|for sale|to buy|buy|available|with|and|or|of|to|in|on|at|from)\b/g, ' ');
  return s.replace(/\$?\d+(\.\d+)?/g, ' ').replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter(w => w.length > 1);
}

/** Price words in a prompt: "free desk" → free; "lamp under $20" → max 20. */
export function priceFilter(q: string): { free?: boolean; paid?: boolean; max?: number } {
  const t = q.toLowerCase();
  const max = t.match(/\b(?:under|below|less than|max|up to|<)\s*\$?\s?(\d+(?:\.\d+)?)/);
  return { ...(/\bfree\b/.test(t) ? { free: true } : {}), ...(/\bpaid\b/.test(t) ? { paid: true } : {}), ...(max ? { max: Number(max[1]) } : {}) };
}
