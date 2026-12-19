/**
 * Turn Caravan's existing records into the policy engine's shapes (Dec 18, 2026). Conservative on purpose: when the data
 * can't prove an event is free, open and hosted by Caravan, it is treated as paid / waitlist / external, so it always asks.
 */
import type { EventHit } from './search';
import type { Job } from './jobs';
import type { AgentEvent, TsentaJob } from './agentPolicy';

/** Dollars from a cost line ("Free", "$12", "From $5.50", "Free–$20"). Unknown or unreadable cost counts as paid. */
export function priceOf(cost: string | null | undefined): number {
  const c = (cost ?? '').trim();
  const dollars = [...c.matchAll(/\$\s*(\d+(?:\.\d{1,2})?)/g)].map(m => Number(m[1]));
  if (dollars.some(d => d > 0)) return Math.max(...dollars);
  if (/\bfree\b/i.test(c)) return 0;
  return Number.POSITIVE_INFINITY;
}

const isCaravan = (s: string | null | undefined) => !!s && /\bcaravan\b/i.test(s);

export function fromEventHit(e: EventHit): AgentEvent {
  const text = `${e.title} ${e.cost} ${e.summary ?? ''}`;
  const caravanHosted = (isCaravan(e.host) || e.sources.some(s => isCaravan(s.name))) && (!e.url || /caravan\.rajsureka03\.workers\.dev/.test(e.url));
  return {
    id: e.id, title: e.title, start: e.start, end: e.end || null,
    price: priceOf(e.cost),
    status: e.cancelled ? 'cancelled' : /\bwait\s?-?list/i.test(text) ? 'waitlist' : /\bsold out\b|\bat capacity\b/i.test(text) ? 'full' : 'open',
    ticketingSource: caravanHosted ? 'caravan' : 'external',
    tags: e.tags.map(t => t.toLowerCase()), url: e.url,
  };
}

const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

export function toTsentaJob(j: Job): TsentaJob {
  return {
    id: j.id ?? `job-${hash(j.apply_url)}`, title: j.title, company: j.company, url: j.apply_url,
    visas: j.visas ?? (j.f1 ? ['OPT', 'CPT'] : []).concat(j.filings > 0 ? ['H-1B'] : []),
    workMode: j.workMode && j.workMode !== 'not-listed' ? j.workMode : null,
    location: j.loc, interest: j.cat || null,
  };
}
