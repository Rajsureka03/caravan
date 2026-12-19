/**
 * Caravan Search Agent: the policy engine (Dec 18, 2026). Pure: no network, no React, no storage. Every action the agent
 * could take for a member is decided here, and the UI only does what these guards allow.
 *
 * Non-negotiable rules (Raj, Dec 18, 2026):
 *   1. Tsenta only on a click. A search may rank and show jobs; it never sends one anywhere. `routeSearchIntent` never
 *      returns an action, and `triggerTsentaOnClick` refuses anything that isn't a member's click (or Enter / Space).
 *   2. Auto-RSVP is off by default and only covers the event tags the member chose.
 *   3. Hard confirmation gates: a paid event (price > 0 or a paid tier), a waitlist (status === 'waitlist') or outside
 *      ticketing (ticketingSource === 'external') always waits for the member's own confirmation, auto-RSVP or not.
 *   4. Peer connections honour consent tiers (shortlist, double_opt_in, auto_request), blocks, mutes and rate limits.
 *      A cross-border intro (different countries) is never automatic: it needs both people to accept.
 *   5. Every automated RSVP or connection writes a receipt with an undo where one exists (see lib/receipts.ts).
 */
import { routeQuery, type PrimaryIntent } from './router';

// ---------------------------------------------------------------- preferences
export type ConsentTier = 'shortlist' | 'double_opt_in' | 'auto_request';
export const CONSENT_TIERS: { k: ConsentTier; label: string; desc: string }[] = [
  { k: 'shortlist', label: 'Shortlist only', desc: 'Caravan shows people you might click with. Nothing is sent.' },
  { k: 'double_opt_in', label: 'Intro when we both say yes', desc: 'You ask, they accept, then you’re connected.' },
  { k: 'auto_request', label: 'Send requests for me', desc: 'Caravan sends a few requests a day to strong matches. Never across countries.' },
];

export interface AgentPrefs {
  autoRsvpEnabled: boolean;
  /** Event tags the member opted into, lower case. Empty = nothing is automatic, even with the switch on. */
  autoRsvpTags: string[];
  autoRsvpDailyCap: number;
  introTier: ConsentTier;
}
export const DEFAULT_PREFS: Readonly<AgentPrefs> = Object.freeze({ autoRsvpEnabled: false, autoRsvpTags: [], autoRsvpDailyCap: 2, introTier: 'shortlist' });
export const AUTO_RSVP_CAP_MAX = 5;

// ---------------------------------------------------------------- search
export type AgentIntent = 'events' | 'jobs' | 'peers' | 'mixed' | 'none';
export interface SearchIntent {
  intent: AgentIntent;
  /** Which card kinds to show beside the organic results, in order. Never more than three. */
  cards: Exclude<AgentIntent, 'mixed' | 'none'>[];
  /** Always empty: a search shows and ranks, it never acts (no RSVP, no intro, no Tsenta). Kept so tests can say so. */
  autoActions: readonly never[];
}
const JOB_WORDS = /\b(jobs?|intern(ship)?s?|co-?op|roles?|positions?|hiring|careers?|employ(er|ment)|sponsor(s|ship|ing)?|h-?1b|opt|cpt|stem opt|o-?1|green card|new grad|full[- ]time|part[- ]time|software engineer|analyst|developer)\b/i;
const PEER_INTENTS: PrimaryIntent[] = ['people'];
const NO_CARDS: PrimaryIntent[] = ['ask', 'history'];

/** Which action cards a query earns. Built on the intent router; adds jobs, which the router files under market/ask. */
export function routeSearchIntent(raw: string, ctx: { signedIn: boolean } = { signedIn: false }): SearchIntent {
  const q = raw.trim(), none: SearchIntent = { intent: 'none', cards: [], autoActions: [] };
  if (q.length < 2) return none;
  const r = routeQuery(q, ctx), all = [r.primaryIntent, ...r.secondaryIntents];
  const jobs = JOB_WORDS.test(q);
  if (NO_CARDS.includes(r.primaryIntent) && !jobs) return none;
  const cards: SearchIntent['cards'] = [];
  if (jobs) cards.push('jobs');
  if (all.includes('events')) cards.push('events');
  if (all.some(i => PEER_INTENTS.includes(i))) cards.push('peers');
  if (!cards.length) return none;
  return { intent: cards.length > 1 ? 'mixed' : cards[0]!, cards: cards.slice(0, 3), autoActions: [] };
}

// ---------------------------------------------------------------- events
export type RsvpGate = 'paid' | 'waitlist' | 'external';
export const GATE_LABEL: Record<RsvpGate, string> = { paid: 'Paid', waitlist: 'Waitlist', external: 'Outside sign-up' };
export interface AgentEvent {
  id: string; title: string; start: string; end: string | null;
  /** In dollars; 0 when free. */
  price: number; paidTier?: boolean;
  status: 'open' | 'waitlist' | 'full' | 'cancelled';
  ticketingSource: 'caravan' | 'external';
  tags: string[]; url: string | null;
}

/** The hard gates on an event. Any gate means the member confirms it themselves, every time. */
export function rsvpGates(e: AgentEvent): RsvpGate[] {
  const g: RsvpGate[] = [];
  if (e.price > 0 || e.paidTier) g.push('paid');
  if (e.status === 'waitlist') g.push('waitlist');
  if (e.ticketingSource === 'external') g.push('external');
  return g;
}

export type AutoRsvpDecision =
  | { allowed: true }
  | { allowed: false; reason: 'gated'; gates: RsvpGate[] }
  | { allowed: false; reason: 'not_opted_in' | 'tag_not_chosen' | 'daily_cap' | 'conflict' | 'already_going' | 'undone_before' | 'closed' };

export interface AutoRsvpContext {
  /** Events the member is already going to (Caravan RSVPs: the only calendar Caravan has). */
  going: { id: string; start: string; end: string | null }[];
  /** Automatic RSVPs already made today. */
  autoToday: number;
  /** Event ids the member cancelled or undid before: never re-RSVP'd automatically. */
  undone: string[];
}
const DEFAULT_LEN_MS = 2 * 3600_000;
const span = (s: string, e: string | null): [number, number] => { const a = Date.parse(s); const b = e ? Date.parse(e) : NaN; return [a, Number.isFinite(b) && b > a ? b : a + DEFAULT_LEN_MS]; };
export function overlaps(a: { start: string; end: string | null }, b: { start: string; end: string | null }) {
  const [a0, a1] = span(a.start, a.end), [b0, b1] = span(b.start, b.end);
  return Number.isFinite(a0) && Number.isFinite(b0) && a0 < b1 && b0 < a1;
}

/** May Caravan RSVP to this event for the member without asking? Gates are checked before anything else. */
export function canAutoRsvp(e: AgentEvent, prefs: AgentPrefs, ctx: AutoRsvpContext): AutoRsvpDecision {
  if (e.status === 'cancelled' || e.status === 'full') return { allowed: false, reason: 'closed' };
  const gates = rsvpGates(e);
  if (gates.length) return { allowed: false, reason: 'gated', gates };
  if (!prefs.autoRsvpEnabled) return { allowed: false, reason: 'not_opted_in' };
  const chosen = new Set(prefs.autoRsvpTags.map(t => t.toLowerCase()));
  if (!e.tags.some(t => chosen.has(t.toLowerCase()))) return { allowed: false, reason: 'tag_not_chosen' };
  if (ctx.going.some(g => g.id === e.id)) return { allowed: false, reason: 'already_going' };
  if (ctx.undone.includes(e.id)) return { allowed: false, reason: 'undone_before' };
  if (ctx.autoToday >= Math.min(Math.max(0, prefs.autoRsvpDailyCap), AUTO_RSVP_CAP_MAX)) return { allowed: false, reason: 'daily_cap' };
  if (ctx.going.some(g => overlaps(g, e))) return { allowed: false, reason: 'conflict' };
  return { allowed: true };
}

/** A manual RSVP: gated events open the confirmation dialog first; open, free Caravan events RSVP on the tap itself. */
export const needsConfirmation = (e: AgentEvent) => rsvpGates(e).length > 0;

// ---------------------------------------------------------------- peers
export interface PeerProfile {
  id: string; interests: string[]; communities: string[];
  city: string | null; country: string | null;
  /** Minutes east of UTC. */
  tzOffset: number | null;
}
export interface PeerConsent {
  /** The peer's own tier: 'shortlist' means they take no intro requests. */
  tier: ConsentTier;
  /** Communities where the peer chose not to appear in matches. */
  hiddenIn: string[];
}
export interface ConnectContext {
  community: string | null;
  /** The member's tier for this community (per-community setting, else their default). */
  myTier: ConsentTier;
  blocked: boolean;          // either person blocked the other
  muted: boolean;            // the member muted the peer
  alreadyLinked: boolean;    // connected, or a request is pending
  sentToday: number; sentThisWeek: number;
}
export const INTRO_LIMITS = { day: 5, week: 20, autoDay: 3 } as const;

export interface PeerMatch { score: number; why: string[] }
/** Shared interests, city or a close time zone, and shared community tags. */
export function matchPeer(me: PeerProfile, p: PeerProfile): PeerMatch {
  const low = (xs: string[]) => new Set(xs.map(x => x.trim().toLowerCase()).filter(Boolean));
  const mi = low(me.interests), mc = low(me.communities);
  const interests = [...low(p.interests)].filter(x => mi.has(x)), comms = [...low(p.communities)].filter(x => mc.has(x));
  const sameCity = !!me.city && !!p.city && me.city.toLowerCase() === p.city.toLowerCase();
  const tzClose = me.tzOffset != null && p.tzOffset != null && Math.abs(me.tzOffset - p.tzOffset) <= 180;
  const why = [
    ...interests.slice(0, 3).map(x => `Both into ${x}`),
    ...comms.slice(0, 2).map(x => `Both in ${x}`),
    ...(sameCity ? [`Both in ${p.city}`] : !sameCity && tzClose ? ['Close time zone'] : []),
  ];
  return { score: interests.length * 3 + comms.length * 2 + (sameCity ? 3 : tzClose ? 1 : 0), why };
}
export const MIN_MATCH_SCORE = 3;

export type ConnectDecision =
  | { allowed: true; action: 'send_request' | 'auto_request'; crossBorder: boolean }
  | { allowed: false; action: 'shortlist_only' | 'none';
      reason: 'blocked' | 'muted' | 'hidden_in_community' | 'peer_not_taking_intros' | 'my_tier_shortlist' | 'already_linked' | 'rate_limited' | 'weak_match' };

/**
 * May the member's intro go out to this peer, and may Caravan send it on its own (auto)? `byClick` is true when the
 * member pressed "Request intro" themselves. A cross-border pair never gets an automatic request.
 */
export function canConnectPeer(me: PeerProfile, peer: PeerProfile, consent: PeerConsent, ctx: ConnectContext, byClick: boolean): ConnectDecision {
  if (ctx.blocked) return { allowed: false, action: 'none', reason: 'blocked' };
  if (ctx.muted) return { allowed: false, action: 'none', reason: 'muted' };
  if (ctx.community && consent.hiddenIn.map(c => c.toLowerCase()).includes(ctx.community.toLowerCase())) return { allowed: false, action: 'none', reason: 'hidden_in_community' };
  if (ctx.alreadyLinked) return { allowed: false, action: 'none', reason: 'already_linked' };
  if (consent.tier === 'shortlist') return { allowed: false, action: 'shortlist_only', reason: 'peer_not_taking_intros' };
  if (ctx.sentToday >= INTRO_LIMITS.day || ctx.sentThisWeek >= INTRO_LIMITS.week) return { allowed: false, action: 'none', reason: 'rate_limited' };
  const crossBorder = !!me.country && !!peer.country && me.country.toLowerCase() !== peer.country.toLowerCase();
  if (byClick) {
    if (ctx.myTier === 'shortlist') return { allowed: false, action: 'shortlist_only', reason: 'my_tier_shortlist' };
    return { allowed: true, action: 'send_request', crossBorder };
  }
  // Automatic: only the auto tier, a strong match, under the tighter daily cap, and never across a border.
  if (ctx.myTier !== 'auto_request' || crossBorder) return { allowed: false, action: 'shortlist_only', reason: 'my_tier_shortlist' };
  if (ctx.sentToday >= INTRO_LIMITS.autoDay) return { allowed: false, action: 'none', reason: 'rate_limited' };
  if (matchPeer(me, peer).score < MIN_MATCH_SCORE) return { allowed: false, action: 'shortlist_only', reason: 'weak_match' };
  return { allowed: true, action: 'auto_request', crossBorder: false };
}

// ---------------------------------------------------------------- Tsenta
export interface TsentaJob { id: string; title: string; company: string; url: string; visas: string[]; workMode: string | null; location: string; interest: string | null }
/** The shape of the event a click handler receives (React's or the DOM's). */
export interface UserGesture { type: string; key?: string; nativeEvent?: { isTrusted?: boolean }; isTrusted?: boolean }
export interface TsentaHandoffPlan { open: string; copy: string; receipt: { kind: 'tsenta_handoff'; ref: string; status: 'sent'; meta: Record<string, unknown> } }

export class NotAClickError extends Error { constructor() { super('tsenta_needs_click'); } }

/**
 * The only way to the Tsenta handoff. Throws unless `gesture` is the member's own click (or Enter / Space on the
 * button). Browsers mark script-made events untrusted; those are refused outside tests.
 */
export function triggerTsentaOnClick(gesture: UserGesture | null | undefined, job: TsentaJob, tsentaUrl: string, now = new Date()): TsentaHandoffPlan {
  const keyed = gesture?.type === 'keydown' && (gesture.key === 'Enter' || gesture.key === ' ');
  if (!gesture || (gesture.type !== 'click' && !keyed)) throw new NotAClickError();
  const trusted = gesture.nativeEvent?.isTrusted ?? gesture.isTrusted;
  if (trusted === false && process.env.NODE_ENV !== 'test') throw new NotAClickError();
  if (!/^https:\/\//.test(job.url)) throw new Error('tsenta_bad_job_url');
  return {
    open: tsentaUrl, copy: job.url,
    receipt: { kind: 'tsenta_handoff', ref: job.id, status: 'sent', meta: { title: job.title, company: job.company, url: job.url, visas: job.visas, workMode: job.workMode, location: job.location, interest: job.interest, at: now.toISOString() } },
  };
}
