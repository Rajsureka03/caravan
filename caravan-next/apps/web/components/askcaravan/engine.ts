/**
 * AskCaravan engine: one message in, context updates + a blended answer out. Local rules only (no model), so the
 * preview works offline and never invents anything beyond the labelled sample data in ./data.
 */
import { AREAS, CAMPUSES, COUNTRIES, EVENTS, INTERESTS, LISTINGS_AC, PEOPLE, POSTS, SPOTS, type CvEvent, type Domain, type Person, type Post } from './data';
import type { Listing, ListingCategory } from '@/lib/samples/listings';
import type { Place } from '@/lib/samples/places';

export type When = 'today' | 'week' | 'weekend' | 'month';
export const WHEN_LABEL: Record<When, string> = { today: 'Today', week: 'This week', weekend: 'This weekend', month: 'Next 30 days' };

export interface Ctx {
  area?: string; campus?: string; from?: string; budget?: number; when?: When;
  interests: string[]; looking: string[];
}
export const EMPTY_CTX: Ctx = { interests: [], looking: [] };
export type CtxKey = 'area' | 'campus' | 'from' | 'budget' | 'when' | 'interests' | 'looking';

export interface Chip { label: string; query: string; patch?: Partial<Ctx>; drop?: CtxKey[] }
export interface ListingDraft { title: string; price: number; category: ListingCategory; area: string; per?: 'month' }
export interface PostDraft { text: string; tags: string[] }

export type Block =
  | { kind: 'section'; domain: Domain; title: string; text: string }
  | { kind: 'discover'; items: { place: Place; why: string }[] }
  | { kind: 'events'; items: CvEvent[] }
  | { kind: 'people'; items: { person: Person; why: string }[] }
  | { kind: 'market'; items: Listing[] }
  | { kind: 'feed'; items: Post[] }
  | { kind: 'zero'; domain: Domain; text: string; relax: Chip[] }
  | { kind: 'draft-listing'; draft: ListingDraft }
  | { kind: 'draft-post'; draft: PostDraft };

export interface Answer { lead: string; blocks: Block[]; followups: Chip[]; learned: string[] }

const has = (t: string, ...w: string[]) => w.some(x => new RegExp(`\\b${x}`, 'i').test(t));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Pull what the member told us about themselves into the context. Returns the new context and what changed. */
export function extract(text: string, prev: Ctx): { ctx: Ctx; learned: string[] } {
  const t = text.toLowerCase(), ctx: Ctx = { ...prev, interests: [...prev.interests], looking: [...prev.looking] }, learned: string[] = [];
  const intake = isIntake(text);
  const area = AREAS.find(a => t.includes(a.toLowerCase()));
  if (area && !intake && area !== prev.area) { ctx.area = area; learned.push(area); }
  const campus = CAMPUSES.find(c => t.includes(c.toLowerCase()) || (c === 'Georgia Tech' && /\bgt\b|gatech/.test(t)));
  if (campus && campus !== prev.campus) { ctx.campus = campus; learned.push(campus); }
  const from = COUNTRIES.find(([k]) => new RegExp(`\\b(from|in|grew up in|home is)\\s+${k}\\b`).test(t));
  if (from && from[1] !== prev.from) { ctx.from = from[1]; learned.push(`From ${from[1]}`); }
  const money = !intake && t.match(/(?:under|below|less than|max|budget(?: of| is)?|up to)\s*\$?\s*(\d{2,5})/);
  if (money) { const b = +(money[1] ?? 0); if (b !== prev.budget) { ctx.budget = b; learned.push(`Under $${b}`); } }
  const when: When | undefined = /\btoday|tonight\b/.test(t) ? 'today' : /weekend|saturday|sunday/.test(t) ? 'weekend'
    : /this week|next few days|this coming week/.test(t) ? 'week' : /this month|next 30|next month/.test(t) ? 'month' : undefined;
  if (when && when !== prev.when) { ctx.when = when; learned.push(WHEN_LABEL[when]); }
  if (!intake) for (const i of INTERESTS) if (has(t, i) && !ctx.interests.includes(i) && !['jobs', 'opt'].includes(i)) { ctx.interests.push(i); learned.push(cap(i)); }
  const look: [RegExp, string][] = [[/roommate/, 'roommate'], [/sublease|sublet|room\b|housing|apartment/, 'housing'], [/friends|meet people|make friends/, 'friends'], [/study (group|buddy|partner)/, 'study group']];
  if (!intake) for (const [re, l] of look) if (re.test(t) && !ctx.looking.includes(l)) { ctx.looking.push(l); learned.push(`Looking for ${l}`); }
  return { ctx, learned };
}

/** "Sell my desk for $40", "list a room", "post: ..." are things to publish, not questions. */
export function isIntake(text: string) {
  return /^\s*(post|share)\s*[:\-]/i.test(text) || /\b(sell|selling|list|listing)\s+(my|a|an|our|the)\b/i.test(text) || /\bi('m| am) (selling|subleasing|giving away)\b/i.test(text);
}

const CAT: [RegExp, ListingCategory][] = [[/desk|chair|table|sofa|couch|bed|shelf|lamp|dresser/, 'furniture'], [/laptop|monitor|phone|ipad|headphone|tv|keyboard|camera/, 'electronics'],
  [/book|textbook/, 'books'], [/rice cooker|pan|pot|kettle|fridge|microwave|kitchen/, 'kitchen'], [/bike|bicycle|scooter/, 'bikes'], [/coat|jacket|shoes|dress|shirt|clothes/, 'clothing'],
  [/room|sublease|sublet|apartment|studio/, 'housing']];

function draftListing(text: string, ctx: Ctx): ListingDraft {
  const t = text.replace(/^\s*(post|share)\s*[:\-]\s*/i, '');
  const price = /\bfree\b|giving away/i.test(t) ? 0 : +(t.match(/\$\s?(\d{1,5})/)?.[1] ?? t.match(/(\d{1,5})\s*(?:dollars|usd)/i)?.[1] ?? 0);
  const m = t.match(/\b(?:sell|selling|list|listing|subleasing|giving away)\s+(?:my|a|an|our|the)?\s*(.+?)(?:\s+for\s+\$?\d|\s+\$\d|\s+at\s+\$|[.,!]|$)/i);
  const raw = (m?.[1] ?? t).replace(/\s+(in|near|around)\s+[A-Z][\w-]+.*$/, '').trim();
  const category = CAT.find(([re]) => re.test(raw.toLowerCase()))?.[1] ?? 'furniture';
  const area = AREAS.find(a => t.toLowerCase().includes(a.toLowerCase())) ?? ctx.area ?? ctx.campus ?? 'Midtown';
  return { title: cap(raw).slice(0, 70), price, category, area, ...(category === 'housing' ? { per: 'month' as const } : {}) };
}

function draftPost(text: string): PostDraft {
  const body = text.replace(/^\s*(post|share)\s*[:\-]\s*/i, '').trim();
  return { text: body.slice(0, 280), tags: INTERESTS.filter(i => has(body.toLowerCase(), i)).slice(0, 3) };
}

/** Which of the five sections a message is about. Several at once is normal. */
export function domainsOf(text: string): Domain[] {
  const t = text.toLowerCase(), out: Domain[] = [];
  if (/event|meetup|workshop|party|night|happening|weekend|rsvp|register|this week|tonight|social|hike|potluck|q&a|clinic/.test(t)) out.push('events');
  if (/people|meet|friend|connect|roommate|someone|others|students who|buddy|network|who (also|else)/.test(t)) out.push('people');
  if (/market|buy|sell|listing|sublease|sublet|housing|room|apartment|furniture|desk|bike|cheap|price|\$\d|for sale/.test(t)) out.push('market');
  if (/feed|post|update|new in|what'?s new|announcement|community|discussion|pulse|news/.test(t)) out.push('feed');
  if (/discover|where|spot|place|food|eat|grocer|study spot|library|transit|marta|neighbo|explore|recommend|guide|moved|new here|just arrived/.test(t)) out.push('discover');
  return out;
}

const inWhen = (e: CvEvent, w?: When) => !w ? e.day <= 14 : w === 'today' ? e.day === 0 : w === 'week' ? e.day <= 7 : w === 'weekend' ? isWeekend(e.day) : e.day <= 30;
const isWeekend = (day: number) => { const d = new Date(); d.setDate(d.getDate() + day); return d.getDay() === 0 || d.getDay() === 6; };
const words = (t: string) => t.toLowerCase().split(/[^a-z0-9$]+/).filter(w => w.length > 2);

function matchEvents(text: string, ctx: Ctx) {
  const ws = words(text), ints = ctx.interests;
  const scored = EVENTS.filter(e => inWhen(e, ctx.when)).map(e => {
    let s = 0;
    for (const tag of e.tags) { if (ints.includes(tag)) s += 3; if (ws.some(w => tag.includes(w))) s += 2; }
    if (ctx.area && e.area === ctx.area) s += 1;
    if (ctx.looking.includes('housing') && e.tags.includes('housing')) s += 2;
    if (ctx.from && e.tags.includes(ctx.from.toLowerCase())) s += 2;
    return { e, s };
  });
  const specific = scored.some(x => x.s >= 2);
  return scored.filter(x => !specific || x.s >= 2).sort((a, b) => b.s - a.s || a.e.day - b.e.day).slice(0, 3).map(x => x.e);
}

function matchPeople(text: string, ctx: Ctx) {
  const ws = words(text);
  return PEOPLE.map(p => {
    const why: string[] = []; let s = 0;
    const shared = p.interests.filter(i => ctx.interests.includes(i) || ws.some(w => i.includes(w)));
    if (shared.length) { s += 2 * shared.length; why.push(`Also into ${shared.slice(0, 2).join(' and ')}`); }
    if (ctx.campus && p.campus === ctx.campus) { s += 2; why.push(`Also at ${p.campus}`); }
    if (ctx.area && p.area === ctx.area) { s += 1.5; why.push(`Lives in ${p.area}`); }
    if (ctx.from && p.from === ctx.from) { s += 2; why.push(`Also from ${p.from}`); }
    const look = p.looking.find(l => ctx.looking.some(c => l.includes(c) || (c === 'housing' && /roommate|sublease/.test(l))));
    if (look) { s += 1.5; why.push(`Looking for ${/s$/.test(look) ? '' : 'a '}${look}`); }
    return { person: p, why: why.slice(0, 2).join(' · ') || `${p.role} near ${p.area}`, s };
  }).filter(x => x.s > 0 || !ctx.interests.length).sort((a, b) => b.s - a.s).slice(0, 3);
}

function matchMarket(text: string, ctx: Ctx) {
  const t = text.toLowerCase();
  const wantsHousing = /sublease|sublet|housing|room|apartment/.test(t) || ctx.looking.includes('housing');
  const cat = CAT.find(([re]) => re.test(t))?.[1];
  let rows = LISTINGS_AC.filter(l => l.status !== 'sold');
  if (wantsHousing) rows = rows.filter(l => l.category === 'housing');
  else if (cat) rows = rows.filter(l => l.category === cat);
  if (ctx.budget) rows = rows.filter(l => l.price <= ctx.budget!);
  if (ctx.area && wantsHousing) rows = rows.filter(l => l.area === ctx.area || l.campus === ctx.campus);
  return { rows: rows.sort((a, b) => a.postedDaysAgo - b.postedDaysAgo).slice(0, 3), wantsHousing };
}

function matchFeed(text: string, ctx: Ctx) {
  const ws = words(text);
  return POSTS.map(p => ({ p, s: p.tags.filter(tag => ctx.interests.includes(tag) || ws.some(w => tag.includes(w)) || (ctx.looking.includes('housing') && tag === 'housing')).length }))
    .sort((a, b) => b.s - a.s || a.p.minsAgo - b.p.minsAgo).slice(0, 3).map(x => x.p);
}

function matchSpots(text: string, ctx: Ctx) {
  const t = text.toLowerCase();
  const kind = /food|eat|grocer|halal|vegetarian/.test(t) ? 'food' : /study|library|quiet/.test(t) ? 'study' : /transit|marta|bus|train/.test(t) ? 'transit'
    : /neighbo|live|moved|area|where/.test(t) ? 'neighborhood' : null;
  return SPOTS.filter(p => !kind || p.kind === kind).map(p => {
    const why = ctx.area && p.area === ctx.area ? `In ${p.area}, where you are` : p.tags.includes('budget') && ctx.budget ? 'Easy on a student budget'
      : p.tags.includes('near_transit') ? 'Near MARTA, no car needed' : p.kind === 'neighborhood' ? `Popular with ${ctx.campus ?? 'students'}` : 'Picked for newcomers';
    return { place: p, why, s: (ctx.area && p.area === ctx.area ? 2 : 0) + (p.tags.includes('budget') ? 1 : 0) };
  }).sort((a, b) => b.s - a.s).slice(0, 3);
}

const FOLLOW: Record<Domain, Chip> = {
  events: { label: 'Find events this week', query: 'Find events this week' },
  people: { label: 'Meet people nearby', query: 'Meet people nearby' },
  market: { label: 'Browse market & housing', query: 'Browse market & housing' },
  feed: { label: 'What’s new in the feed', query: 'What’s new in the feed' },
  discover: { label: 'Show me spots near me', query: 'Recommend spots near me' },
};

export function answer(text: string, prev: Ctx): { ctx: Ctx; answer: Answer } {
  const { ctx, learned } = extract(text, prev);
  if (isIntake(text)) {
    const listing = /\b(sell|selling|list|listing|subleasing|giving away)\b/i.test(text) && !/^\s*(post|share)\s*[:\-]/i.test(text);
    return { ctx, answer: listing
      ? { lead: 'Here’s your listing. Check it, then publish it to the Market.', blocks: [{ kind: 'draft-listing', draft: draftListing(text, ctx) }], followups: [FOLLOW.market], learned }
      : { lead: 'Here’s how your post will look in the feed. Nothing goes out until you publish.', blocks: [{ kind: 'draft-post', draft: draftPost(text) }], followups: [FOLLOW.feed], learned } };
  }
  let doms = domainsOf(text);
  if (!doms.length) doms = learned.length ? ['events', 'people'] : ['discover', 'events'];
  const order: Domain[] = ['discover', 'events', 'people', 'market', 'feed'];
  doms = order.filter(d => doms.includes(d));
  const blocks: Block[] = [];
  const add = (d: Domain, title: string, text: string, b: Block) => { blocks.push({ kind: 'section', domain: d, title, text }, b); };

  for (const d of doms) {
    if (d === 'discover') {
      const items = matchSpots(text, ctx);
      add(d, ctx.area ? `Around ${ctx.area}` : 'Good places to start', 'A few places other students lean on in their first weeks.', { kind: 'discover', items });
    }
    if (d === 'events') {
      const items = matchEvents(text, ctx);
      if (items.length) add(d, ctx.when ? `${WHEN_LABEL[ctx.when]}` : 'Coming up', `${items.length === 1 ? 'One event fits' : `${items.length} events fit`}. Register right here.`, { kind: 'events', items });
      else blocks.push({ kind: 'section', domain: d, title: 'Events', text: '' }, { kind: 'zero', domain: d,
        text: `Nothing matches ${ctx.when ? WHEN_LABEL[ctx.when].toLowerCase() : 'that'}${ctx.interests.length ? ` for ${ctx.interests.slice(0, 2).join(' and ')}` : ''}.`,
        relax: [{ label: 'Expand to next 30 days', query: 'Find events in the next 30 days', patch: { when: 'month' } }, ...(ctx.interests.length ? [{ label: 'Any topic', query: 'Show all events', drop: ['interests'] as CtxKey[] }] : [])] });
    }
    if (d === 'people') {
      const items = matchPeople(text, ctx);
      if (items.length) add(d, 'People you could meet', 'Matched on what you’ve told me. Connecting sends a request they can accept or ignore.', { kind: 'people', items });
      else blocks.push({ kind: 'section', domain: d, title: 'People', text: '' }, { kind: 'zero', domain: d, text: 'No one shares those interests yet.', relax: [{ label: 'Show everyone nearby', query: 'Meet people nearby', drop: ['interests'] }] });
    }
    if (d === 'market') {
      const { rows, wantsHousing } = matchMarket(text, ctx);
      if (rows.length) add(d, wantsHousing ? 'Rooms and subleases' : 'On the Market', `${ctx.budget ? `Under $${ctx.budget}. ` : ''}Message the poster or save it for later.`, { kind: 'market', items: rows });
      else blocks.push({ kind: 'section', domain: d, title: wantsHousing ? 'Housing' : 'Market', text: '' }, { kind: 'zero', domain: d,
        text: `No ${wantsHousing ? 'rooms' : 'listings'}${ctx.budget ? ` under $${ctx.budget}` : ''}${wantsHousing && ctx.area ? ` in ${ctx.area}` : ''} right now.`,
        relax: [...(ctx.area ? [{ label: 'Show all neighborhoods', query: wantsHousing ? 'Show subleases in every neighborhood' : 'Browse the market', drop: ['area'] as CtxKey[] }] : []),
          ...(ctx.budget ? [{ label: `Raise budget to $${Math.round(ctx.budget * 1.25 / 50) * 50}`, query: wantsHousing ? 'Show subleases' : 'Browse the market', patch: { budget: Math.round(ctx.budget * 1.25 / 50) * 50 } }] : []),
          { label: 'List what you need', query: wantsHousing ? 'Post: looking for a room' : 'Post: looking for something on the market' }] });
    }
    if (d === 'feed') add(d, 'Community pulse', 'Recent posts from students and Caravan hosts.', { kind: 'feed', items: matchFeed(text, ctx) });
  }

  const lead = doms.length > 1 ? `Here’s ${doms.map(d => ({ discover: 'where to start', events: 'what’s on', people: 'who to meet', market: 'what’s for rent or sale', feed: 'what people are saying' })[d]).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`
    : learned.length ? `Got it. Here’s what fits.` : `Here’s what I found.`;
  const missing: Chip[] = [];
  if (!ctx.area && !ctx.campus) missing.push({ label: 'I live in Midtown', query: 'I live in Midtown' });
  if (doms.includes('market') && !ctx.budget) missing.push({ label: 'My budget is under $900', query: 'My budget is under $900' });
  if (doms.includes('events') && !ctx.when) missing.push({ label: 'Only this weekend', query: 'Events this weekend', patch: { when: 'weekend' } });
  const other = order.filter(d => !doms.includes(d)).map(d => FOLLOW[d]);
  return { ctx, answer: { lead, blocks, followups: [...missing, ...other].slice(0, 2), learned } };
}
