'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Bookmark, BookmarkCheck, ExternalLink, GraduationCap, Sparkles, BadgeCheck, Check, Handshake } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { ErrorBox, Skeleton } from '@/components/States';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useLg } from '@/components/shell/AskPanel';
import { useToast } from '@/components/shell/Toast';
import { Empty, LinkBtn, PageHeader, SearchField, useDebounced } from '@/components/features/common';
import { Segmented } from '@/components/ui/Segmented';
import { useAsync } from '@/lib/hooks';
import { JOB_STAGES, caravanStore, useCaravan, type JobStage } from '@/lib/caravanStore';
import { AUDIENCES, JOB_FILTERS, VISA_PILLS, audienceScore, fmtWage, forAudience, isUniversity, loadJobs, matchJob, type Audience, type Job, type JobFilter } from '@/lib/jobs';

const BADGE = 'inline-flex h-6 items-center rounded-md px-2 text-[12px] font-semibold';
const fmtPosted = (d: string | null) => d ? new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Date not listed';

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

function JobRow({ j, on, onOpen }: { j: Job; on: boolean; onOpen: () => void }) {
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
      <span className="text-[12px] tabular-nums text-ink-faint">{j.type} · {j.cat}{fmtWage(j.wage) ? ` · ${fmtWage(j.wage)}` : ''} · posted {fmtPosted(j.posted)}</span>
    </button>
  );
}

function JobDetail({ j }: { j: Job }) {
  const state = useCaravan(), toast = useToast();
  const saved = state.savedJobs.includes(j.apply_url), track = state.jobTrack[j.apply_url], intro = !!state.peerIntros[j.apply_url];
  const quotes = ([['o1', 'On O-1 sponsorship'], ['transfer', 'On H-1B transfers'], ['gc', 'On green cards']] as const)
    .map(([k, t]) => [t, j[k]] as const).filter(([, q]) => q && q !== j.quote);
  const stage = async (k: JobStage) => {
    const now = await caravanStore.setJobStage(j.apply_url, track?.stage === k ? null : k);
    toast(now ? `Marked ${JOB_STAGES.find(x => x.k === now)!.label.toLowerCase()} on this device.` : 'Stopped tracking this job.');
  };
  const wage = fmtWage(j.wage);
  return (
    <article className="grid gap-4" aria-label={`${j.title} at ${j.company}`}>
      <header className="grid gap-1">
        <h2 className="text-[22px] font-semibold leading-tight tracking-display text-ink">{j.title}</h2>
        <p className="text-[15px] text-ink-soft">{j.company} · {j.loc}{j.workplace ? ` · ${j.workplace}` : ''}</p>
        <p className="text-[13px] tabular-nums text-ink-faint">{j.type} · {j.cat} · posted {fmtPosted(j.posted)} · from {j.source}{j.live === 'unverified' ? ' · link not checked yet' : ''}</p>
      </header>
      <section aria-label="Visa sponsorship" className="glass-card grid gap-2 rounded-xl2 p-4">
        <h3 className="text-[15px] font-semibold text-ink">Visa sponsorship</h3>
        <VisaFacts j={j} />
        {quotes.map(([t, q]) => <blockquote key={t} className="border-l-2 border-white/20 pl-3 text-[14px] text-ink-soft">“{q}”<span className="block text-[12px] text-ink-faint">From the job posting · {t}</span></blockquote>)}
        {j.ev === 'says' && j.quote && <blockquote className="border-l-2 border-white/20 pl-3 text-[14px] text-ink-soft">“{j.quote}”<span className="block text-[12px] text-ink-faint">From the job posting</span></blockquote>}
        {j.filings > 0 && (
          <p className="text-[14px] text-ink-soft">
            {j.company} has <span className="tabular-nums text-ink">{j.filings.toLocaleString()}</span> certified H-1B labor condition applications in the last 2 years
            (<span className="tabular-nums">{j.ef.toLocaleString()}</span> at entry level){wage ? `, ${wage}` : ''}. Source: U.S. Department of Labor. Filings aren’t approvals.
          </p>
        )}
        {isUniversity(j.company) && <p className="text-[14px] text-ink-soft">Universities are usually exempt from the H-1B lottery cap. Confirm with the employer.</p>}
      </section>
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
      <section aria-label="Where you are with this job" className="grid gap-2">
        <h3 className="text-[15px] font-semibold text-ink">Where you are</h3>
        <div className="flex flex-wrap gap-2">
          {JOB_STAGES.map(x => <Chip key={x.k} on={track?.stage === x.k} onClick={() => stage(x.k)}>{x.label}</Chip>)}
        </div>
        {track?.at && <p className="text-[12px] tabular-nums text-ink-faint">Updated {new Date(track.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · kept on this device</p>}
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
  const sp = useSearchParams(), router = useRouter(), path = usePathname(), lg = useLg();
  const [typed, setTyped] = useState(sp.get('q') ?? '');
  const on = useMemo(() => (sp.get('visa') ?? '').split(',').filter((k): k is JobFilter => JOB_FILTERS.some(f => f.k === k)), [sp]);
  const savedOnly = sp.get('saved') === '1', trackOnly = sp.get('mine') === '1';
  const aud: Audience = AUDIENCES.some(a => a.k === sp.get('for')) ? sp.get('for') as Audience : 'students';
  const q = useDebounced(typed.trim());
  const setParams = useCallback((patch: Record<string, string>) => {
    const p = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    const s = p.toString(); router.replace(`${path}${s ? `?${s}` : ''}`, { scroll: false });
  }, [router, path]);
  useEffect(() => { if ((sp.get('q') ?? '') !== q) setParams({ q }); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const res = useAsync(() => loadJobs(), []);
  const state = useCaravan();
  const pool = useMemo(() => {
    const all = (res.data?.jobs ?? []).filter(j => forAudience(j, aud));
    return aud === 'students' ? all : all.map((j, i) => [j, audienceScore(j, aud), i] as const).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(x => x[0]);
  }, [res.data, aud]);
  const counts = useMemo(() => Object.fromEntries(AUDIENCES.map(a => [a.k, (res.data?.jobs ?? []).filter(j => forAudience(j, a.k)).length])) as Record<Audience, number>, [res.data]);
  const list = useMemo(() => pool.filter(j => matchJob(j, on, q) && (!savedOnly || state.savedJobs.includes(j.apply_url)) && (!trackOnly || !!state.jobTrack[j.apply_url])),
    [pool, on, q, savedOnly, trackOnly, state.savedJobs, state.jobTrack]);
  const tracked = Object.keys(state.jobTrack).length;
  const [limit, setLimit] = useState(30);
  const [sel, setSel] = useState<Job | null>(null);
  const onKey = on.join(',');
  useEffect(() => { setLimit(30); setSel(null); }, [onKey, q, savedOnly, trackOnly, aud]);
  const shown = lg ? (sel && list.includes(sel) ? sel : list[0] ?? null) : sel;
  const toggle = (k: JobFilter) => setParams({ visa: (on.includes(k) ? on.filter(x => x !== k) : [...on, k]).join(',') });
  const filtered = !!(q || on.length || savedOnly || trackOnly);
  const clear = () => { setTyped(''); setParams({ q: '', visa: '', saved: '', mine: '' }); };
  const intro = AUDIENCES.find(a => a.k === aud)!;

  return (
    <div className="grid gap-5">
      <PageHeader title="Jobs" intro={intro.intro} />
      <div className="grid gap-3">
        <Segmented label="Jobs for" fill value={aud} onChange={v => setParams({ for: v === 'students' ? '' : v })}
          options={AUDIENCES.map(a => ({ value: a.k, label: a.label, icon: a.k === 'students' ? GraduationCap : a.k === 'h1b' ? BadgeCheck : Sparkles, count: res.data ? counts[a.k] : undefined }))} />
        <SearchField value={typed} onChange={setTyped} label="Search jobs" placeholder="Search a role, company or city" />
        <div role="group" aria-label="Visa and work authorization" className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {VISA_PILLS.map(k => { const f = JOB_FILTERS.find(x => x.k === k)!; return <Chip key={k} on={on.includes(k)} title={f.title} onClick={() => toggle(k)}>{f.label}</Chip>; })}
        </div>
        <div role="group" aria-label="More filters" className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Chip on={on.includes('remote')} title={JOB_FILTERS.find(x => x.k === 'remote')!.title} onClick={() => toggle('remote')}>Remote</Chip>
          <Chip on={savedOnly} onClick={() => setParams({ saved: savedOnly ? '' : '1' })}>Saved ({state.savedJobs.length})</Chip>
          <Chip on={trackOnly} onClick={() => setParams({ mine: trackOnly ? '' : '1' })}>Tracking ({tracked})</Chip>
        </div>
      </div>
      {res.loading && !res.data ? <Skeleton /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : (
        <>
          <p className="text-sm text-ink-soft" aria-live="polite">
            <span className="tabular-nums">{list.length}</span> of <span className="tabular-nums">{pool.length}</span> jobs
            {res.data!.updated ? ` · updated ${new Date(res.data!.updated + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}
            {filtered && <> · <button type="button" onClick={clear} className="min-h-11 font-medium text-ink underline decoration-white/30 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Clear filters</button></>}
          </p>
          {list.length ? (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
              <div className="grid content-start gap-3">
                <ul className="grid gap-3" aria-label="Jobs">
                  {list.slice(0, limit).map(j => <li key={j.apply_url}><JobRow j={j} on={lg && shown === j} onOpen={() => setSel(j)} /></li>)}
                </ul>
                {list.length > limit && <button type="button" onClick={() => setLimit(l => l + 30)} className="btn-secondary h-11 w-full justify-center font-medium">Show more jobs</button>}
              </div>
              {/* pb-20: the detail's last lines ("Not legal advice") stay clear of the Ask Caravan button (Dec 16, 2026 audit). */}
              {lg && shown && <div className="sticky top-4 max-h-[calc(100dvh-2rem)] self-start overflow-y-auto pb-20"><JobDetail j={shown} /></div>}
            </div>
          ) : <Empty action={filtered ? <LinkBtn onClick={clear}>Clear filters</LinkBtn> : undefined}>{filtered ? 'No jobs match these filters.' : 'No postings in this view right now.'}</Empty>}
          {!lg && <GlassSheet open={!!sel} onClose={() => setSel(null)} title={sel?.title ?? 'Job'}>{sel && <JobDetail j={sel} />}</GlassSheet>}
        </>
      )}
    </div>
  );
}
