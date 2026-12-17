'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Bookmark, BookmarkCheck, ExternalLink, Check, Handshake } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { ErrorBox, Skeleton } from '@/components/States';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useLg } from '@/components/shell/AskPanel';
import { useToast } from '@/components/shell/Toast';
import { Empty, LinkBtn, PageHeader, SearchField, useAskSearch, useDebounced } from '@/components/features/common';
import { useAsync } from '@/lib/hooks';
import { JOB_STAGES, caravanStore, useCaravan, type JobStage } from '@/lib/caravanStore';
import { publishResults } from '@/lib/askResults';
import { AUDIENCES, FIT_PICKS, JOB_FILTERS, VISA_PICKS, WORK_PICKS, audienceScore, fmtWage, forAudience, isUniversity, loadJobs, matchJob, matchPicks, type Audience, type FitPick, type Job, type JobFilter, type SponsorshipEvidence, type VisaPick, type WorkMode } from '@/lib/jobs';
import { useListMotion } from '@/components/motion/useListMotion';
import { Avatar, Faces } from '@/components/social/events/Attendance';
import { askPlanShareIfDue } from '@/components/social/ActivityPrivacy';
import { useSession } from '@/lib/auth';
import { appliedLine, syncJobStage, useJobConnections, type JobFriend, type JobMatch } from '@/lib/jobNetwork';

const BADGE = 'inline-flex h-6 items-center rounded-md px-2 text-[12px] font-semibold';
const fmtPosted = (d: string | null) => d ? 'posted ' + new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'date not listed';

/** What Caravan knows about the employer's sponsorship: DOL filings, or the posting's own words. Never an approval rate. */
function VisaFacts({ j }: { j: Job }) {
  return (
    <p className="flex flex-wrap gap-1.5">
      {j.ev === 'says' && <span className={`${BADGE} bg-white/[0.12] text-ink`}>Posting says it sponsors</span>}
      {j.filings > 0 && <span className={`${BADGE} bg-white/[0.08] text-ink tabular-nums`}>{j.filings.toLocaleString()} H-1B filings · {j.ef.toLocaleString()} entry-level</span>}
      {j.o1 && <span className={`${BADGE} bg-white/[0.12] text-ink`}>Posting offers O-1</span>}
      {j.transfer && <span className={`${BADGE} bg-white/[0.12] text-ink`}>H-1B transfer</span>}
      {j.gc && <span className={`${BADGE} border border-white/20 text-ink`}>Green card sponsor</span>}
      {j.f1 && <span className={`${BADGE} border border-white/20 text-ink`}>Mentions F-1 / OPT / CPT</span>}
      {isUniversity(j.company) && <span className={`${BADGE} border border-white/20 text-ink`}>University (often cap-exempt)</span>}
    </p>
  );
}

/** "Priya and Sam applied" (your connections), else "2 people in your network applied". Nothing when nobody matched. */
function ConnectionsApplied({ m }: { m: JobMatch }) {
  const fr = m.friends.length ? m.friends : m.others;
  if (!fr.length) return null;
  const line = m.friends.length ? appliedLine(m.friends) : `${m.others.length} ${m.others.length === 1 ? 'person' : 'people'} in your network applied`;
  return (
    <span className="flex min-w-0 items-center gap-2 text-[14px] text-ink" aria-label={`${m.friends.length ? 'Your connections' : 'Your network'}: ${line}`}>
      <Faces list={fr} size={22} />
      <span className="min-w-0 font-medium">{line}</span>
    </span>
  );
}

function JobRow({ j, on, onOpen, fr }: { j: Job; on: boolean; onOpen: () => void; fr: JobMatch }) {
  const state = useCaravan(), saved = state.savedJobs.includes(j.apply_url), track = state.jobTrack[j.apply_url];
  return (
    <button type="button" onClick={onOpen} aria-current={on ? 'true' : undefined}
      className={`glass-card grid w-full gap-1.5 rounded-xl2 p-4 text-left transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${on ? '!border-white/40' : 'glass-card-lift'}`}>
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-[16px] font-semibold text-ink">{j.title}</span>
          <span className="block text-[14px] text-ink-soft">{j.company} · {j.loc}{j.workplace ? ` · ${j.workplace}` : ''}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {track && <span className={`${BADGE} bg-brand-soft text-brand-ink`}>{JOB_STAGES.find(x => x.k === track.stage)!.label}</span>}
          {saved && <BookmarkCheck size={18} aria-label="Saved" className="text-ink" />}
        </span>
      </span>
      <VisaFacts j={j} />
      <ConnectionsApplied m={fr} />
      <span className="text-[12px] tabular-nums text-ink-faint">{j.fit && <span className="font-semibold text-ink-soft">Fit {j.fit.score.toFixed(1)}/5 · </span>}{j.type} · {j.cat}{fmtWage(j.wage) ? ` · ${fmtWage(j.wage)}` : ''} · {fmtPosted(j.posted)}</span>
    </button>
  );
}

/** One piece of proof, worded so a member can check it: the visa types and where the words came from. */
function Evidence({ e }: { e: SponsorshipEvidence }) {
  return (
    <blockquote className="border-l-2 border-white/20 pl-3 text-[14px] text-ink-soft">“{e.snippet}”
      <span className="block text-[12px] text-ink-faint">Visa type: {e.visas.length ? e.visas.join(' / ') : 'Visa sponsorship'} · matched phrase in the posting</span>
    </blockquote>
  );
}

function PeopleList({ title, list }: { title: string; list: JobFriend[] }) {
  return (
    <div className="grid gap-2">
      <h4 className="text-[13px] font-semibold text-ink-soft">{title}<span className="tabular-nums text-ink-faint"> · {list.length}</span></h4>
      <ul className="grid gap-2" aria-label={title}>
        {list.map((f, i) => (
          <li key={f.id ?? `${f.first_name}-${i}`} className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.06] px-3 py-2">
            <Avatar a={f} size={32} /><span className="text-[15px] text-ink">{f.first_name}{f.last_initial ? ` ${f.last_initial}.` : ''}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function JobDetail({ j, fr }: { j: Job; fr: JobMatch }) {
  const state = useCaravan(), toast = useToast(), session = useSession();
  const saved = state.savedJobs.includes(j.apply_url), track = state.jobTrack[j.apply_url], intro = !!state.peerIntros[j.apply_url];
  const quotes = ([['o1', 'On O-1 sponsorship'], ['transfer', 'On H-1B transfers'], ['gc', 'On green cards']] as const)
    .map(([k, t]) => [t, j[k]] as const).filter(([, q]) => q && q !== j.quote);
  const stage = async (k: JobStage) => {
    const now = await caravanStore.setJobStage(j.apply_url, track?.stage === k ? null : k);
    // Signed in: kept in the member's account too (the main app's job_track_stage), so connections they share with can see it.
    const kept = session ? await syncJobStage(j, now) : false;
    const where = session ? (kept ? 'in your account' : 'on this device. Caravan couldn’t reach your account, so try again later') : 'on this device';
    if (now && now !== 'closed' && kept) void askPlanShareIfDue(); // first application: who may see your plans (once)
    toast(now ? `Marked ${JOB_STAGES.find(x => x.k === now)!.label.toLowerCase()} ${where}.` : 'Stopped tracking this job.');
  };
  const wage = fmtWage(j.wage);
  return (
    <article className="grid gap-4" aria-label={`${j.title} at ${j.company}`}>
      <header className="grid gap-1">
        <h2 className="text-[22px] font-semibold leading-tight tracking-display text-ink">{j.title}</h2>
        <p className="text-[15px] text-ink-soft">{j.company} · {j.loc}{j.workplace ? ` · ${j.workplace}` : ''}</p>
        <p className="text-[13px] tabular-nums text-ink-faint">{j.type} · {j.cat} · {fmtPosted(j.posted)} · from {j.source}{j.live === 'unverified' ? ' · link not checked yet' : ''}</p>
      </header>
      <section aria-label="Visa sponsorship" className="glass-card grid gap-2 rounded-xl2 p-4">
        <h3 className="text-[15px] font-semibold text-ink">Visa sponsorship</h3>
        <VisaFacts j={j} />
        {j.evidence ? j.evidence.filter(e => e.kind === 'jd-phrase').map(e => <Evidence key={e.snippet} e={e} />) : <>
          {quotes.map(([t, q]) => <blockquote key={t} className="border-l-2 border-white/20 pl-3 text-[14px] text-ink-soft">“{q}”<span className="block text-[12px] text-ink-faint">From the job posting · {t}</span></blockquote>)}
          {j.ev === 'says' && j.quote && <blockquote className="border-l-2 border-white/20 pl-3 text-[14px] text-ink-soft">“{j.quote}”<span className="block text-[12px] text-ink-faint">From the job posting</span></blockquote>}
        </>}
        {j.filings > 0 && (
          <p className="text-[14px] text-ink-soft">
            {j.company} has <span className="tabular-nums text-ink">{j.filings.toLocaleString()}</span> certified H-1B labor condition applications in the last 2 years
            (<span className="tabular-nums">{j.ef.toLocaleString()}</span> at entry level){wage ? `, ${wage}` : ''}. Source: U.S. Department of Labor. Filings aren’t approvals.
          </p>
        )}
        {isUniversity(j.company) && <p className="text-[14px] text-ink-soft">Universities are usually exempt from the H-1B lottery cap. Confirm with the employer.</p>}
      </section>
      {j.fit && (
        <section aria-label="Fit" className="glass-card grid gap-2 rounded-xl2 p-4">
          <h3 className="flex items-baseline justify-between gap-3 text-[15px] font-semibold text-ink">Fit<span className="tabular-nums">{j.fit.score.toFixed(1)} / 5</span></h3>
          <p className="text-[13px] text-ink-faint">For {j.fit.profile.toLowerCase()}, not your own resume. Scored by {j.fit.by === 'career-ops' ? 'career-ops' : 'ApplyPilot'}.</p>
          {j.fit.highlights.length > 0 && <ul className="grid gap-1 text-[14px] text-ink-soft">{j.fit.highlights.map(h => <li key={h}>{h}</li>)}</ul>}
        </section>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <a href={j.apply_url} target="_blank" rel="noopener noreferrer" className="btn-primary h-11 justify-center sm:col-span-2">Apply<ExternalLink size={16} aria-hidden /></a>
        <button type="button" className="btn-secondary h-11 justify-center font-medium" aria-pressed={saved}
          onClick={async () => toast((await caravanStore.toggleSaveJob(j.apply_url)) ? 'Role saved on this device.' : 'Removed from saved roles.')}>
          {saved ? <BookmarkCheck size={18} aria-hidden /> : <Bookmark size={18} aria-hidden />}{saved ? 'Saved' : 'Save role'}
        </button>
        <button type="button" className="btn-secondary h-11 justify-center font-medium" aria-pressed={intro}
          onClick={async () => toast((await caravanStore.requestPeerIntro(j.apply_url))
            ? `Intro request saved on this device. Caravan doesn’t send intros yet, so nobody at ${j.company} is contacted.`
            : 'Intro request removed.')}>
          {intro ? <><Check size={18} aria-hidden />Intro requested</> : <><Handshake size={18} aria-hidden />Request peer intro</>}
        </button>
      </div>
      <p className="-mt-2 text-[12px] text-ink-faint">Apply opens the posting on {j.source}.</p>
      {(fr.friends.length > 0 || fr.others.length > 0) && (
        <section aria-labelledby="jd-conn" className="grid gap-3">
          <h3 id="jd-conn" className="text-[15px] font-semibold text-ink">Who applied from your network</h3>
          {fr.friends.length > 0 && <PeopleList title="Your connections" list={fr.friends} />}
          {fr.others.length > 0 && <PeopleList title="In your wider network" list={fr.others} />}
          <p className="text-[12px] text-ink-faint">Only people who chose to share their plans with you are shown.</p>
        </section>
      )}
      <section aria-label="Where you are with this job" className="grid gap-2">
        <h3 className="text-[15px] font-semibold text-ink">Where you are</h3>
        <div className="flex flex-wrap gap-2">
          {JOB_STAGES.map(x => <Chip key={x.k} on={track?.stage === x.k} onClick={() => stage(x.k)}>{x.label}</Chip>)}
        </div>
        {track?.at && <p className="text-[12px] tabular-nums text-ink-faint">Updated {new Date(track.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {session ? 'kept in your account' : 'kept on this device'}</p>}
      </section>
      <p className="text-[12px] text-ink-faint">Not legal advice. Ask your school’s international student office before you accept an offer.</p>
    </article>
  );
}

/**
 * Jobs (Dec 16, 2026, Caravan v3): Caravan's real F-1/H-1B job list (the prototype's link-checked jobs) in three views
 * (F-1 students, people on an H-1B, O-1; URL ?for=), visa filters, a split reader on desktop and a sheet on phones.
 * Saved jobs and where the member is with each one (applied → interviewing → offer / closed) stay on this device in
 * caravanStore, ready to move to Workers / D1.
 */
export function JobsBoard() {
  const jobsRef = useListMotion();
  const sp = useSearchParams(), router = useRouter(), path = usePathname(), lg = useLg();
  const [typed, setTyped] = useState(sp.get('q') ?? '');
  const on = useMemo(() => (sp.get('visa') ?? '').split(',').filter((k): k is JobFilter => JOB_FILTERS.some(f => f.k === k)), [sp]);
  const savedOnly = sp.get('saved') === '1', trackOnly = sp.get('mine') === '1';
  const aud: Audience = AUDIENCES.some(a => a.k === sp.get('for')) ? sp.get('for') as Audience : 'students';
  const visa: VisaPick = VISA_PICKS.find(v => v.k === sp.get('vt'))?.k ?? 'all';
  const work = useMemo(() => (sp.get('wm') ?? '').split(',').filter((k): k is WorkMode => WORK_PICKS.some(w => w.k === k)), [sp]);
  const minFit: FitPick = FIT_PICKS.find(f => String(f) === sp.get('fit')) ?? 0;
  const q = useDebounced(typed.trim());
  useAskSearch('jobs', setTyped);
  const setParams = useCallback((patch: Record<string, string>) => {
    const p = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    const s = p.toString(); router.replace(`${path}${s ? `?${s}` : ''}`, { scroll: false });
  }, [router, path]);
  useEffect(() => { if ((sp.get('q') ?? '') !== q) setParams({ q }); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const res = useAsync(() => loadJobs(), []);
  const state = useCaravan(), session = useSession();
  const pool = useMemo(() => {
    const all = (res.data?.jobs ?? []).filter(j => forAudience(j, aud));
    return aud === 'students' ? all : all.map((j, i) => [j, audienceScore(j, aud), i] as const).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(x => x[0]);
  }, [res.data, aud]);
  const list = useMemo(() => pool.filter(j => matchJob(j, on, q) && matchPicks(j, visa, work, minFit) && (!savedOnly || state.savedJobs.includes(j.apply_url)) && (!trackOnly || !!state.jobTrack[j.apply_url])),
    [pool, on, q, visa, work, minFit, savedOnly, trackOnly, state.savedJobs, state.jobTrack]);
  const tracked = Object.keys(state.jobTrack).length;
  const [limit, setLimit] = useState(30);
  const [sel, setSel] = useState<Job | null>(null);
  const onKey = on.join(',');
  const pickKey = `${visa}|${work.join(',')}|${minFit}`;
  useEffect(() => { setLimit(30); setSel(null); }, [onKey, pickKey, q, savedOnly, trackOnly, aud]);
  const shown = lg ? (sel && list.includes(sel) ? sel : list[0] ?? null) : sel;
  // Connections who applied, for the jobs on screen only (signed in; nothing is asked for when signed out).
  const onScreen = useMemo(() => list.slice(0, limit), [list, limit]);
  const conn = useJobConnections(onScreen, !!session);
  const filtered = !!(q || on.length || savedOnly || trackOnly || visa !== 'all' || work.length || minFit);
  const clear = () => { setTyped(''); setParams({ q: '', visa: '', saved: '', mine: '', vt: '', wm: '', fit: '' }); };
  const toggleWork = (k: WorkMode) => setParams({ wm: (work.includes(k) ? work.filter(x => x !== k) : [...work, k]).join(',') });
  const intro = AUDIENCES.find(a => a.k === aud)!;
  useEffect(() => {
    publishResults({ section: 'jobs', loading: res.loading, count: list.length, total: pool.length,
      items: list.slice(0, 5).map(j => ({ id: j.apply_url, title: j.title, sub: [j.company, j.loc, j.type].filter(Boolean).join(' · '), href: `/jobs/?q=${encodeURIComponent(j.title)}` })) });
  }, [list, pool.length, res.loading]);

  return (
    <div className="grid gap-5">
      <PageHeader title="Jobs" intro={intro.intro} />
      <div className="grid gap-3">
        <SearchField value={typed} onChange={setTyped} label="Search jobs" placeholder="Search a role, company or city" />
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="group" aria-label="Filter jobs">
          <span className="sr-only">Visa type</span>
          {VISA_PICKS.map(v => <Chip key={v.k} on={visa === v.k} onClick={() => setParams({ vt: v.k === 'all' ? '' : v.k })}>{v.label}</Chip>)}
          <span aria-hidden className="mx-1 w-px shrink-0 self-stretch bg-white/10" />
          <span className="sr-only">Work mode</span>
          {WORK_PICKS.map(w => <Chip key={w.k} on={work.includes(w.k)} onClick={() => toggleWork(w.k)}>{w.label}</Chip>)}
          <span aria-hidden className="mx-1 w-px shrink-0 self-stretch bg-white/10" />
          <span className="sr-only">Minimum fit score</span>
          {FIT_PICKS.map(f => <Chip key={f} on={minFit === f} title={f ? `Fit score ${f} or higher, for new-grad and intern international students in STEM` : 'Any fit score'}
            onClick={() => setParams({ fit: f ? String(f) : '' })}>{f ? `Fit ${f}+` : 'Any fit'}</Chip>)}
        </div>
      </div>
      {res.loading && !res.data ? <Skeleton /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : (
        <>
          <p className="text-sm text-ink-soft" aria-live="polite">
            <span className="tabular-nums">{list.length}</span> of <span className="tabular-nums">{pool.length}</span> jobs{aud !== 'students' && ` for ${intro.label}`}
            {on.length > 0 && ` · ${on.map(k => JOB_FILTERS.find(f => f.k === k)!.label).join(', ')}`}
            {visa !== 'all' && ` · ${VISA_PICKS.find(v => v.k === visa)!.label}`}{work.length > 0 && ` · ${work.map(k => WORK_PICKS.find(w => w.k === k)!.label).join(', ')}`}{minFit > 0 && ` · Fit ${minFit}+`}{savedOnly && ` · Saved (${state.savedJobs.length})`}{trackOnly && ` · Tracking (${tracked})`}
            {res.data!.updated ? ` · updated ${new Date(res.data!.updated + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}
            {filtered && <> · <button type="button" onClick={clear} className="min-h-11 font-medium text-ink underline decoration-white/30 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Clear filters</button></>}
          </p>
          {list.length ? (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
              <div className="grid content-start gap-3">
                <ul ref={jobsRef} className="grid gap-3" aria-label="Jobs">
                  {list.slice(0, limit).map(j => <li key={j.apply_url}><JobRow j={j} on={lg && shown === j} onOpen={() => setSel(j)} fr={conn.get(j)} /></li>)}
                </ul>
                {list.length > limit && <button type="button" onClick={() => setLimit(l => l + 30)} className="btn-secondary h-11 w-full justify-center font-medium">Show more jobs</button>}
              </div>
              {/* pb-20: the detail's last lines ("Not legal advice") stay clear of the Ask Caravan button (Dec 16, 2026 audit). */}
              {lg && shown && <div className="sticky top-4 max-h-[calc(100dvh-2rem)] self-start overflow-y-auto pb-20"><JobDetail j={shown} fr={conn.get(shown)} /></div>}
            </div>
          ) : <Empty action={filtered ? <LinkBtn onClick={clear}>Clear filters</LinkBtn> : undefined}>{filtered ? 'No jobs match these filters.' : 'No postings in this view right now.'}</Empty>}
          {!lg && <GlassSheet open={!!sel} onClose={() => setSel(null)} title={sel?.title ?? 'Job'}>{sel && <JobDetail j={sel} fr={conn.get(sel)} />}</GlassSheet>}
        </>
      )}
    </div>
  );
}
