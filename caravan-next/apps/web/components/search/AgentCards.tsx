'use client';
/**
 * Search action cards (Dec 18, 2026). Spec, low-scroll:
 *   - Beside the organic results (a column on wide screens, one compact block above them on phones); the results never
 *     wait for these: the query is debounced 350 ms and a stale answer is dropped.
 *   - At most three cards (jobs, events, people), two items each. Nothing here acts on its own: every action is a button.
 *   - Jobs: interest / visa / location tags, "Send to Tsenta" (click only) and "Review first" (optional pre-send check).
 *   - Events: an "Auto-RSVP on" badge when the event qualifies under the member's opt-in; gate tags (Paid / Waitlist /
 *     Outside sign-up); RSVP on a gated event opens the confirmation dialog, never a silent registration.
 *   - People: the member's intro tier and a way into People; intro requests are sent there, one click each.
 *   - Every item has "Not a match" (false-positive metric).
 */
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Briefcase, CalendarCheck, ExternalLink, Send, Sparkles, Users, X } from 'lucide-react';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useToast } from '@/components/shell/Toast';
import { useDebounced } from '@/components/features/common';
import { useSession } from '@/lib/auth';
import { searchWords } from '@/lib/router';
import { loadJobs, type Job } from '@/lib/jobs';
import { listEvents, type EventHit } from '@/lib/search';
import { caravanStore, useCaravan } from '@/lib/caravanStore';
import { workspace } from '@/lib/workspace';
import { isOn } from '@/lib/flags';
import {
  CONSENT_TIERS, DEFAULT_PREFS, GATE_LABEL, canAutoRsvp, routeSearchIntent, rsvpGates,
  type AgentEvent, type AgentPrefs, type RsvpGate, type TsentaJob,
} from '@/lib/agentPolicy';
import { fromEventHit, toTsentaJob } from '@/lib/agentAdapters';
import { loadAgentSettings, logReceipt, metric, setReceiptStatus, setRsvp } from '@/lib/agentApi';
import { sendToTsenta } from '@/lib/tsenta';

/** Words that say "a job" rather than which job; they don't count towards a match. */
const JOB_STOP = /^(jobs?|roles?|positions?|openings?|hiring|careers?|sponsor\w*|h-?1b|opt|cpt|stem|visas?|that|for|with|in|at|near|me|my|find|show|any|the|and|internships?|interns?|full|part|time|new|grads?|entry|level|remote|hybrid|onsite)$/;
const stem = (w: string) => w.replace(/(ies)$/, 'y').replace(/(ships?|s)$/, '');
/** Rank jobs for a query: shared title / company / field / place words, then the internship-or-full-time ask, then fit. */
export function rankJobs(jobs: Job[], query: string): Job[] {
  const words = query.toLowerCase().split(/[^a-z0-9+#.-]+/).filter(Boolean);
  const terms = words.filter(w => w.length > 1 && !JOB_STOP.test(w)).map(stem);
  const wantIntern = words.some(w => /^intern/.test(w)), wantFull = words.includes('full');
  return jobs.map(j => {
    const text = `${j.title} ${j.company} ${j.cat} ${j.loc}`.toLowerCase();
    const hits = terms.filter(t => text.includes(t)).length;
    const kind = (wantIntern && j.type === 'Internship') || (wantFull && j.type === 'Full-time') ? 1 : 0;
    return { j, score: terms.length ? (hits ? hits * 10 + kind * 3 : -1) : kind * 3 + 1 };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score || (b.j.fit?.score ?? 0) - (a.j.fit?.score ?? 0)).map(x => x.j);
}

interface Data { jobs: { job: Job; t: TsentaJob }[]; events: { hit: EventHit; e: AgentEvent }[] }
const EMPTY: Data = { jobs: [], events: [] };
const TAG = 'inline-flex min-h-6 items-center rounded-full border border-white/15 px-2 text-[12px] text-ink-soft';
const GATE_TAG = 'inline-flex min-h-6 items-center rounded-full border border-warm/50 bg-warm-soft px-2 text-[12px] text-warm';

export function AgentCards({ query }: { query: string }) {
  const q = useDebounced(query, 350), session = useSession(), signedIn = !!session;
  const intent = routeSearchIntent(q, { signedIn });
  const [data, setData] = useState<Data>(EMPTY), [prefs, setPrefs] = useState<AgentPrefs>(DEFAULT_PREFS);
  const [hidden, setHidden] = useState<string[]>([]);
  const seq = useRef(0);
  const want = intent.cards.join(',');

  useEffect(() => { loadAgentSettings().then(setPrefs, () => setPrefs(DEFAULT_PREFS)); }, [signedIn]);
  useEffect(() => {
    const n = ++seq.current, words = searchWords(q).join(' ');
    setHidden([]);
    if (!want) { setData(EMPTY); return; }
    const ctl = new AbortController();
    Promise.all([
      want.includes('jobs') ? loadJobs().then(f => rankJobs(f.jobs, q).slice(0, 2).map(job => ({ job, t: toTsentaJob(job) }))).catch(() => []) : [],
      want.includes('events') ? listEvents(words, false, ctl.signal).then(r => r.exact.filter(h => !h.cancelled).slice(0, 2).map(hit => ({ hit, e: fromEventHit(hit) }))).catch(() => []) : [],
    ]).then(([jobs, events]) => {
      if (n !== seq.current) return;                                     // a newer query took over
      setData({ jobs, events });
      if (jobs.length + events.length) metric('card_shown', q.slice(0, 120));
      if (events.some(x => rsvpGates(x.e).length)) metric('gated_shown');
    });
    return () => ctl.abort();
  }, [q, want]);

  if (!intent.cards.length) return null;
  const notMatch = (id: string) => { setHidden(h => [...h, id]); metric('not_a_match', id); };
  const jobs = data.jobs.filter(x => !hidden.includes(x.t.id)), events = data.events.filter(x => !hidden.includes(x.e.id));
  const showPeers = intent.cards.includes('peers');
  if (!jobs.length && !events.length && !showPeers) return null;

  return (
    <aside aria-label="Next steps for this search" className="grid gap-3 lg:sticky lg:top-24">
      {jobs.length > 0 && <JobsCard items={jobs} onNotMatch={notMatch} />}
      {events.length > 0 && <EventsCard items={events} prefs={prefs} onNotMatch={notMatch} />}
      {showPeers && <PeersCard tier={prefs.introTier} />}
    </aside>
  );
}

function Card({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="glass-card rounded-xl2 p-3">
      <h2 className="mb-2 flex items-center gap-2 text-[14px] font-semibold text-ink"><span aria-hidden className="text-brand">{icon}</span>{title}</h2>
      <ul className="grid gap-2">{children}</ul>
    </section>
  );
}

function NotMatch({ onClick, what }: { onClick: () => void; what: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={`Not a match: ${what}`} title="Not a match"
      className="-mr-2 -mt-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:text-ink">
      <X size={16} aria-hidden />
    </button>
  );
}

// ---------------------------------------------------------------- jobs + Tsenta (click only)
function JobsCard({ items, onNotMatch }: { items: { job: Job; t: TsentaJob }[]; onNotMatch: (id: string) => void }) {
  const toast = useToast(), tsenta = isOn('tsentaHandoff');
  const [review, setReview] = useState<{ job: Job; t: TsentaJob } | null>(null);
  const send = async (e: MouseEvent, t: TsentaJob) => {
    try {
      const { receipt, copied } = await sendToTsenta(e, t);
      setReview(null);
      toast(copied ? 'Job link copied. Paste it into Tsenta.' : 'Tsenta opened. The job link is in your Activity.', {
        label: 'Undo', run: () => { setReceiptStatus(receipt, 'undone').catch(() => {}); },
      });
    } catch { toast('Couldn’t open Tsenta. Try again.'); }
  };
  return (
    <Card icon={<Briefcase size={16} />} title="Matching roles">
      {items.map(({ job, t }) => (
        <li key={t.id} className="rounded-xl border border-white/10 p-2.5">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-medium text-ink [overflow-wrap:anywhere]">{t.title}</p>
              <p className="text-[13px] text-ink-soft">{t.company}</p>
            </div>
            <NotMatch onClick={() => onNotMatch(t.id)} what={t.title} />
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {t.interest && <span className={TAG}>{t.interest}</span>}
            {t.visas.slice(0, 3).map(v => <span key={v} className={TAG}>{v}</span>)}
            <span className={TAG}>{t.location}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {tsenta ? <>
              <button type="button" className="btn-primary h-11 gap-1.5 px-3.5" onClick={e => send(e, t)}><Send size={15} aria-hidden />Send to Tsenta</button>
              <button type="button" className="btn-secondary h-11 px-3.5" onClick={() => setReview({ job, t })}>Review first</button>
            </> : <a className="btn-secondary h-11 gap-1.5 px-3.5" href={t.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden />Open posting</a>}
          </div>
        </li>
      ))}
      <GlassSheet open={!!review} onClose={() => setReview(null)} variant="dialog" title={review ? `Before you send ${review.t.title}` : ''}
        description="Check what the role asks for. Caravan sends nothing until you press Send to Tsenta."
        footer={review && <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary h-11 px-4" onClick={() => setReview(null)}>Not now</button>
          <button type="button" className="btn-primary h-11 gap-1.5 px-4" onClick={e => send(e, review.t)}><Send size={15} aria-hidden />Send to Tsenta</button>
        </div>}>
        {review && <ReviewBody job={review.job} t={review.t} />}
      </GlassSheet>
    </Card>
  );
}

function ReviewBody({ job, t }: { job: Job; t: TsentaJob }) {
  const session = useSession(), p = session?.profile;
  const asks = job.fit?.highlights?.length ? job.fit.highlights : [job.title, job.type, job.cat].filter(Boolean);
  const mine = [p?.major, p?.school, ...(p?.languages ?? [])].filter((x): x is string => !!x);
  return (
    <div className="grid gap-3 text-[14px]">
      <div><h3 className="font-semibold text-ink">The role asks for</h3><ul className="mt-1 list-disc pl-5 text-ink-soft">{asks.slice(0, 6).map(a => <li key={a}>{a}</li>)}</ul></div>
      <div><h3 className="font-semibold text-ink">From your profile</h3>
        {mine.length ? <ul className="mt-1 list-disc pl-5 text-ink-soft">{mine.map(m => <li key={m}>{m}</li>)}</ul> : <p className="mt-1 text-ink-soft">Add your major and languages in Profile to compare here.</p>}
      </div>
      <p className="text-ink-soft">Sending opens Tsenta in a new tab and copies this link: <span className="[overflow-wrap:anywhere]">{t.url}</span></p>
    </div>
  );
}

// ---------------------------------------------------------------- events + gates
function EventsCard({ items, prefs, onNotMatch }: { items: { hit: EventHit; e: AgentEvent }[]; prefs: AgentPrefs; onNotMatch: (id: string) => void }) {
  const toast = useToast(), state = useCaravan(), session = useSession();
  const [confirm, setConfirm] = useState<{ e: AgentEvent; gates: RsvpGate[] } | null>(null);
  const going = (id: string) => state.rsvps.includes(id);
  const mark = async (e: AgentEvent, on: boolean) => {
    if (going(e.id) !== on) await caravanStore.toggleEventRsvp(e.id);
    if (session) await setRsvp(e.id, on).catch(() => { /* the device copy still shows it */ });
  };
  const rsvp = async (e: AgentEvent) => {
    const gates = rsvpGates(e);
    if (gates.length) { setConfirm({ e, gates }); return; }                // never a silent registration on a gated event
    await mark(e, true);
    toast(`You’re going to ${e.title}.`, { label: 'Undo', run: () => { mark(e, false); } });
  };
  const confirmed = async () => {
    if (!confirm) return;
    const { e, gates } = confirm;
    setConfirm(null);
    await mark(e, true);
    metric('gate_confirmed', e.id);
    const r = await logReceipt('rsvp_confirmed', e.id, { title: e.title, start: e.start, gates, url: e.url }, 'done').catch(() => null);
    toast(gates.includes('external') ? 'Marked going. Finish signing up on the host’s page.' : `You’re going to ${e.title}.`, {
      label: 'Undo', run: () => { mark(e, false); if (r) setReceiptStatus(r, 'cancelled').catch(() => {}); },
    });
  };
  const autoOn = isOn('autoRsvp');
  return (
    <Card icon={<CalendarCheck size={16} />} title="Events for this search">
      {items.map(({ hit, e }) => {
        const gates = rsvpGates(e), on = going(e.id);
        const qualifies = autoOn && prefs.autoRsvpEnabled && canAutoRsvp(e, prefs, { going: [], autoToday: 0, undone: [] }).allowed;
        return (
          <li key={e.id} className="rounded-xl border border-white/10 p-2.5">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium text-ink [overflow-wrap:anywhere]">{e.title}</p>
                <p className="text-[13px] text-ink-soft">{new Date(e.start).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · {hit.venue || hit.city}</p>
              </div>
              <NotMatch onClick={() => onNotMatch(e.id)} what={e.title} />
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {qualifies && <span className="inline-flex min-h-6 items-center gap-1 rounded-full border border-brand/50 bg-brand-soft px-2 text-[12px] text-ink"><Sparkles size={12} aria-hidden />Auto-RSVP on</span>}
              {gates.map(g => <span key={g} className={GATE_TAG}>{GATE_LABEL[g]}</span>)}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" aria-pressed={on} className={`${on ? 'btn-secondary' : 'btn-primary'} h-11 px-3.5`} onClick={() => on ? mark(e, false) : rsvp(e)}>{on ? 'Going ✓' : 'RSVP'}</button>
              {e.url && <a className="btn-secondary h-11 gap-1.5 px-3.5" href={e.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden />Details</a>}
            </div>
          </li>
        );
      })}
      <GlassSheet open={!!confirm} onClose={() => setConfirm(null)} variant="dialog" title="Confirm this RSVP"
        description={confirm ? confirm.e.title : undefined} initialFocus="[data-confirm-cancel]"
        footer={confirm && <div className="flex flex-wrap justify-end gap-2">
          <button type="button" data-confirm-cancel className="btn-secondary h-11 px-4" onClick={() => setConfirm(null)}>Cancel</button>
          {confirm.e.url && confirm.gates.includes('external') && <a className="btn-secondary h-11 gap-1.5 px-4" href={confirm.e.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden />Open sign-up page</a>}
          <button type="button" className="btn-primary h-11 px-4" onClick={confirmed}>Confirm RSVP</button>
        </div>}>
        {confirm && <ul className="grid gap-2 text-[14px] text-ink-soft">
          {confirm.gates.includes('paid') && <li><b className="text-ink">Paid event.</b> {Number.isFinite(confirm.e.price) ? `It costs $${confirm.e.price}.` : 'The price isn’t listed, so it may cost money.'} You pay the host, not Caravan.</li>}
          {confirm.gates.includes('waitlist') && <li><b className="text-ink">Waitlist.</b> You may not get a spot; the host confirms.</li>}
          {confirm.gates.includes('external') && <li><b className="text-ink">Outside sign-up.</b> Registration finishes on the host’s page. Caravan only marks you as going.</li>}
        </ul>}
      </GlassSheet>
    </Card>
  );
}

// ---------------------------------------------------------------- people
function PeersCard({ tier }: { tier: AgentPrefs['introTier'] }) {
  const t = CONSENT_TIERS.find(x => x.k === tier)!;
  return (
    <Card icon={<Users size={16} />} title="People to meet">
      <li className="grid gap-2 text-[13px] text-ink-soft">
        <p>{isOn('introTiers') ? <>Your intro setting: <span className="font-medium text-ink">{t.label}</span>. {t.desc}</> : 'Find students who share your interests, city or community.'}</p>
        <button type="button" className="btn-secondary h-11 justify-self-start px-3.5" onClick={() => workspace.setIntent('people')}>See people</button>
      </li>
    </Card>
  );
}
