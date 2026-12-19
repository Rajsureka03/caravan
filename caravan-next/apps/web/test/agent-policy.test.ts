// Caravan Search Agent policy (Dec 18, 2026): the non-negotiable rules as tests.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PREFS, INTRO_LIMITS, NotAClickError, canAutoRsvp, canConnectPeer, matchPeer, needsConfirmation, routeSearchIntent,
  rsvpGates, triggerTsentaOnClick, type AgentEvent, type AgentPrefs, type ConnectContext, type PeerConsent, type PeerProfile, type TsentaJob,
} from '@/lib/agentPolicy';
import { FLAGS } from '@/lib/flags';

const ev = (o: Partial<AgentEvent> = {}): AgentEvent => ({
  id: 'e1', title: 'Board game night', start: '2026-12-20T23:00:00Z', end: '2026-12-21T01:00:00Z',
  price: 0, status: 'open', ticketingSource: 'caravan', tags: ['social'], url: null, ...o,
});
const optedIn: AgentPrefs = { ...DEFAULT_PREFS, autoRsvpEnabled: true, autoRsvpTags: ['social'] };
const none = { going: [], autoToday: 0, undone: [] };
const job: TsentaJob = { id: 'j1', title: 'Data Analyst Intern', company: 'Acme', url: 'https://boards.greenhouse.io/acme/jobs/1', visas: ['OPT'], workMode: 'hybrid', location: 'Atlanta, GA', interest: 'Data' };

describe('flags', () => {
  // indigoGlass is a look, not an agent feature: on for everyone since Dec 18, 2026 (founder).
  // violetGlass is a look too: on for everyone since Dec 19, 2026 (founder brief).
  it('every agent feature ships off', () => expect(Object.entries(FLAGS).filter(([k]) => k !== 'indigoGlass' && k !== 'violetGlass').every(([, v]) => v === false)).toBe(true));
  it('the violet glass look ships on', () => expect(FLAGS.violetGlass).toBe(true));
  it('the indigo glass look ships on', () => expect(FLAGS.indigoGlass).toBe(true));
});

describe('routeSearchIntent: a search shows and ranks, never acts', () => {
  it('a job search earns a jobs card and no action (no Tsenta in the background)', () => {
    const r = routeSearchIntent('data analyst internships that sponsor H-1B');
    expect(r.cards).toContain('jobs');
    expect(r.autoActions).toEqual([]);
  });
  it('events and people', () => {
    expect(routeSearchIntent('events this weekend').cards).toEqual(['events']);
    expect(routeSearchIntent('meet other students from Nigeria').cards).toContain('peers');
  });
  it('mixed when a query asks for two things, capped at three cards', () => {
    const r = routeSearchIntent('networking events for software engineer jobs');
    expect(r.intent).toBe('mixed');
    expect(r.cards.length).toBeLessThanOrEqual(3);
  });
  it('no cards for short queries or plain questions', () => {
    expect(routeSearchIntent('a').intent).toBe('none');
    expect(routeSearchIntent('how do I renew my passport').cards).toEqual([]);
  });
  it('no query ever returns an action', () => {
    for (const q of ['RSVP me to everything', 'send my resume to tsenta', 'connect me with everyone', 'apply to all jobs'])
      expect(routeSearchIntent(q).autoActions).toEqual([]);
  });
});

describe('triggerTsentaOnClick: click only', () => {
  it('a click hands the job over and plans a receipt', () => {
    const p = triggerTsentaOnClick({ type: 'click' }, job, 'https://tsenta.example/');
    expect(p.open).toBe('https://tsenta.example/');
    expect(p.copy).toBe(job.url);
    expect(p.receipt).toMatchObject({ kind: 'tsenta_handoff', ref: 'j1', status: 'sent' });
    expect(p.receipt.meta).toMatchObject({ visas: ['OPT'], workMode: 'hybrid', location: 'Atlanta, GA' });
  });
  it('Enter or Space on the button counts as a click', () => {
    expect(() => triggerTsentaOnClick({ type: 'keydown', key: 'Enter' }, job, 'https://t/')).not.toThrow();
    expect(() => triggerTsentaOnClick({ type: 'keydown', key: ' ' }, job, 'https://t/')).not.toThrow();
  });
  it('refuses anything that is not a click: no gesture, a search, a hover, focus, other keys', () => {
    for (const g of [null, undefined, { type: 'search' }, { type: 'mouseover' }, { type: 'focus' }, { type: 'keydown', key: 'a' }, { type: 'submit' }])
      expect(() => triggerTsentaOnClick(g, job, 'https://t/')).toThrow(NotAClickError);
  });
  it('refuses a job without a secure link', () => {
    expect(() => triggerTsentaOnClick({ type: 'click' }, { ...job, url: 'javascript:alert(1)' }, 'https://t/')).toThrow('tsenta_bad_job_url');
  });
});

describe('RSVP gates: paid, waitlist and external always wait for the member', () => {
  it('names every gate', () => {
    expect(rsvpGates(ev({ price: 12 }))).toEqual(['paid']);
    expect(rsvpGates(ev({ paidTier: true }))).toEqual(['paid']);
    expect(rsvpGates(ev({ status: 'waitlist' }))).toEqual(['waitlist']);
    expect(rsvpGates(ev({ ticketingSource: 'external' }))).toEqual(['external']);
    expect(rsvpGates(ev({ price: 5, status: 'waitlist', ticketingSource: 'external' }))).toEqual(['paid', 'waitlist', 'external']);
    expect(rsvpGates(ev())).toEqual([]);
  });
  it('a gated event is never automatic, even for an opted-in member with the right tag', () => {
    for (const e of [ev({ price: 1 }), ev({ status: 'waitlist' }), ev({ ticketingSource: 'external' })]) {
      const d = canAutoRsvp(e, optedIn, none);
      expect(d.allowed).toBe(false);
      expect(d.allowed === false && d.reason).toBe('gated');
      expect(needsConfirmation(e)).toBe(true);
    }
  });
  it('a free, open Caravan event with a chosen tag RSVPs automatically', () => {
    expect(canAutoRsvp(ev(), optedIn, none)).toEqual({ allowed: true });
    expect(needsConfirmation(ev())).toBe(false);
  });
});

describe('canAutoRsvp: opt-in only', () => {
  it('off by default', () => expect(canAutoRsvp(ev(), DEFAULT_PREFS, none)).toMatchObject({ allowed: false, reason: 'not_opted_in' }));
  it('only for tags the member chose', () => expect(canAutoRsvp(ev({ tags: ['sports'] }), optedIn, none)).toMatchObject({ reason: 'tag_not_chosen' }));
  it('switch on with no tags chosen is still nothing', () => expect(canAutoRsvp(ev(), { ...optedIn, autoRsvpTags: [] }, none)).toMatchObject({ reason: 'tag_not_chosen' }));
  it('daily cap', () => expect(canAutoRsvp(ev(), optedIn, { ...none, autoToday: 2 })).toMatchObject({ reason: 'daily_cap' }));
  it('a cap of 0 means never', () => expect(canAutoRsvp(ev(), { ...optedIn, autoRsvpDailyCap: 0 }, none)).toMatchObject({ reason: 'daily_cap' }));
  it('calendar conflict with an event they are going to', () => {
    const going = [{ id: 'other', start: '2026-12-21T00:00:00Z', end: '2026-12-21T02:00:00Z' }];
    expect(canAutoRsvp(ev(), optedIn, { ...none, going })).toMatchObject({ reason: 'conflict' });
    const later = [{ id: 'other', start: '2026-12-21T03:00:00Z', end: null }];
    expect(canAutoRsvp(ev(), optedIn, { ...none, going: later })).toEqual({ allowed: true });
  });
  it('never re-RSVPs an event the member undid', () => expect(canAutoRsvp(ev(), optedIn, { ...none, undone: ['e1'] })).toMatchObject({ reason: 'undone_before' }));
  it('cancelled or full events are closed', () => expect(canAutoRsvp(ev({ status: 'cancelled' }), optedIn, none)).toMatchObject({ reason: 'closed' }));
});

describe('canConnectPeer: consent tiers, blocks, mutes, limits, borders', () => {
  const me: PeerProfile = { id: 'me', interests: ['cricket', 'hiking', 'ML'], communities: ['Georgia Tech'], city: 'Atlanta', country: 'India', tzOffset: -300 };
  const sameCountry: PeerProfile = { id: 'p1', interests: ['Cricket', 'ml'], communities: ['georgia tech'], city: 'Atlanta', country: 'India', tzOffset: -300 };
  const abroad: PeerProfile = { ...sameCountry, id: 'p2', country: 'Brazil' };
  const open: PeerConsent = { tier: 'double_opt_in', hiddenIn: [] };
  const ctx = (o: Partial<ConnectContext> = {}): ConnectContext => ({ community: 'georgia tech', myTier: 'double_opt_in', blocked: false, muted: false, alreadyLinked: false, sentToday: 0, sentThisWeek: 0, ...o });

  it('matches on shared interests, community and city, with reasons', () => {
    const m = matchPeer(me, sameCountry);
    expect(m.score).toBeGreaterThanOrEqual(3);
    expect(m.why).toEqual(expect.arrayContaining(['Both into cricket', 'Both in georgia tech', 'Both in Atlanta']));
  });
  it('a click sends a request under double opt-in', () => expect(canConnectPeer(me, sameCountry, open, ctx(), true)).toEqual({ allowed: true, action: 'send_request', crossBorder: false }));
  it('Shortlist only sends nothing, on either side', () => {
    expect(canConnectPeer(me, sameCountry, open, ctx({ myTier: 'shortlist' }), true)).toMatchObject({ allowed: false, action: 'shortlist_only', reason: 'my_tier_shortlist' });
    expect(canConnectPeer(me, sameCountry, { tier: 'shortlist', hiddenIn: [] }, ctx(), true)).toMatchObject({ allowed: false, reason: 'peer_not_taking_intros' });
  });
  it('blocks, mutes and community privacy stop everything', () => {
    expect(canConnectPeer(me, sameCountry, open, ctx({ blocked: true }), true)).toMatchObject({ reason: 'blocked' });
    expect(canConnectPeer(me, sameCountry, open, ctx({ muted: true }), true)).toMatchObject({ reason: 'muted' });
    expect(canConnectPeer(me, sameCountry, { ...open, hiddenIn: ['Georgia Tech'] }, ctx(), true)).toMatchObject({ reason: 'hidden_in_community' });
    expect(canConnectPeer(me, sameCountry, open, ctx({ alreadyLinked: true }), true)).toMatchObject({ reason: 'already_linked' });
  });
  it('rate limits', () => {
    expect(canConnectPeer(me, sameCountry, open, ctx({ sentToday: INTRO_LIMITS.day }), true)).toMatchObject({ reason: 'rate_limited' });
    expect(canConnectPeer(me, sameCountry, open, ctx({ sentThisWeek: INTRO_LIMITS.week }), true)).toMatchObject({ reason: 'rate_limited' });
    expect(canConnectPeer(me, sameCountry, open, ctx({ myTier: 'auto_request', sentToday: INTRO_LIMITS.autoDay }), false)).toMatchObject({ reason: 'rate_limited' });
  });
  it('auto-request: only on the auto tier and a strong match', () => {
    expect(canConnectPeer(me, sameCountry, open, ctx({ myTier: 'auto_request' }), false)).toEqual({ allowed: true, action: 'auto_request', crossBorder: false });
    expect(canConnectPeer(me, sameCountry, open, ctx(), false)).toMatchObject({ allowed: false });   // double opt-in never sends on its own
    const stranger: PeerProfile = { id: 'p3', interests: ['opera'], communities: [], city: 'Seattle', country: 'India', tzOffset: -480 };
    expect(canConnectPeer(me, stranger, open, ctx({ myTier: 'auto_request' }), false)).toMatchObject({ reason: 'weak_match' });
  });
  it('cross-border: never automatic, but a member can still ask by click', () => {
    expect(canConnectPeer(me, abroad, open, ctx({ myTier: 'auto_request' }), false)).toMatchObject({ allowed: false, action: 'shortlist_only' });
    expect(canConnectPeer(me, abroad, open, ctx({ myTier: 'auto_request' }), true)).toEqual({ allowed: true, action: 'send_request', crossBorder: true });
    expect(canConnectPeer(me, abroad, { tier: 'shortlist', hiddenIn: [] }, ctx(), true)).toMatchObject({ allowed: false, reason: 'peer_not_taking_intros' });
  });
});
