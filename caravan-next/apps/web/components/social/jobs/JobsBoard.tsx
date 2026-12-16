'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Bookmark, BookmarkCheck, Check, ExternalLink } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { ErrorBox, Skeleton } from '@/components/States';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useLg } from '@/components/shell/AskPanel';
import { useToast } from '@/components/shell/Toast';
import { Empty, LinkBtn, PageHeader, SearchField, useDebounced } from '@/components/features/common';
import { useAsync } from '@/lib/hooks';
import { caravanStore, useCaravan } from '@/lib/caravanStore';
import { JOB_FILTERS, fmtWage, isUniversity, loadJobs, matchJob, type Job, type JobFilter } from '@/lib/jobs';

const BADGE = 'inline-flex h-6 items-center rounded-md px-2 text-[12px] font-semibold';
const fmtPosted = (d: string | null) => d ? new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Date not listed';

/** What Caravan knows about the employer's sponsorship: DOL filings, or the posting's own words. Never an approval rate. */
function VisaFacts({ j }: { j: Job }) {
  return (
    <p className="flex flex-wrap gap-1.5">
      {j.ev === 'says' && <span className={`${BADGE} bg-white/[0.12] text-ink`}>Posting says it sponsors</span>}
      {j.filings > 0 && <span className={`${BADGE} bg-white/[0.08] text-ink tabular-nums`}>{j.filings.toLocaleString()} H-1B filings · {j.ef.toLocaleString()} entry-level</span>}
      {j.f1 && <span className={`${BADGE} border border-white/20 text-ink`}>Mentions F-1 / OPT / CPT</span>}
      {isUniversity(j.company) && <span className={`${BADGE} border border-white/20 text-ink`}>University (often cap-exempt)</span>}
    </p>
  );
}

function JobRow({ j, on, onOpen }: { j: Job; on: boolean; onOpen: () => void }) {
  const state = useCaravan(), saved = state.savedJobs.includes(j.apply_url);
  return (
    <button type="button" onClick={onOpen} aria-current={on ? 'true' : undefined}
      className={`glass-card grid w-full gap-1.5 rounded-xl2 p-4 text-left transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${on ? '!border-white/40' : 'glass-card-lift'}`}>
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-[16px] font-semibold text-ink">{j.title}</span>
          <span className="block text-[14px] text-ink-soft">{j.company} · {j.loc}{j.workplace ? ` · ${j.workplace}` : ''}</span>
        </span>
        {saved && <BookmarkCheck size={18} aria-label="Saved" className="shrink-0 text-ink" />}
      </span>
      <VisaFacts j={j} />
      <span className="text-[12px] tabular-nums text-ink-faint">{j.type} · {j.cat} · posted {fmtPosted(j.posted)}</span>
    </button>
  );
}

function JobDetail({ j }: { j: Job }) {
  const state = useCaravan(), toast = useToast();
  const saved = state.savedJobs.includes(j.apply_url), applied = state.appliedJobs.includes(j.apply_url);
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
        <a href={j.apply_url} target="_blank" rel="noopener noreferrer" className="btn-primary h-11 justify-center">Apply on {j.source}<ExternalLink size={16} aria-hidden /></a>
        <button type="button" className="btn-secondary h-11 justify-center font-medium" aria-pressed={saved}
          onClick={async () => toast((await caravanStore.toggleSaveJob(j.apply_url)) ? 'Job saved on this device.' : 'Removed from saved jobs.')}>
          {saved ? <BookmarkCheck size={18} aria-hidden /> : <Bookmark size={18} aria-hidden />}{saved ? 'Saved' : 'Save job'}
        </button>
      </div>
      <LinkBtn pressed={applied} onClick={async () => toast((await caravanStore.toggleAppliedJob(j.apply_url)) ? 'Marked as applied.' : 'Unmarked.')}>
        {applied && <Check size={16} aria-hidden />}{applied ? 'You applied' : 'I applied'}
      </LinkBtn>
      <p className="text-[12px] text-ink-faint">Not legal advice. Ask your school’s international student office before you accept an offer.</p>
    </article>
  );
}

/**
 * Jobs (Dec 16, 2026, Caravan v3): Caravan's real F-1/H-1B job list (the prototype's link-checked jobs), with visa filters,
 * a split reader on desktop and a sheet on phones. Saved / applied marks stay on this device.
 */
export function JobsBoard() {
  const sp = useSearchParams(), router = useRouter(), path = usePathname(), lg = useLg();
  const [typed, setTyped] = useState(sp.get('q') ?? '');
  const on = useMemo(() => (sp.get('visa') ?? '').split(',').filter((k): k is JobFilter => JOB_FILTERS.some(f => f.k === k)), [sp]);
  const savedOnly = sp.get('saved') === '1';
  const q = useDebounced(typed.trim());
  const setParams = useCallback((patch: Record<string, string>) => {
    const p = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    const s = p.toString(); router.replace(`${path}${s ? `?${s}` : ''}`, { scroll: false });
  }, [router, path]);
  useEffect(() => { if ((sp.get('q') ?? '') !== q) setParams({ q }); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const res = useAsync(() => loadJobs(), []);
  const state = useCaravan();
  const list = useMemo(() => (res.data?.jobs ?? []).filter(j => matchJob(j, on, q) && (!savedOnly || state.savedJobs.includes(j.apply_url))), [res.data, on, q, savedOnly, state.savedJobs]);
  const [limit, setLimit] = useState(30);
  const [sel, setSel] = useState<Job | null>(null);
  useEffect(() => setLimit(30), [on, q, savedOnly]);
  const shown = lg ? (sel && list.includes(sel) ? sel : list[0] ?? null) : sel;
  const toggle = (k: JobFilter) => setParams({ visa: (on.includes(k) ? on.filter(x => x !== k) : [...on, k]).join(',') });
  const filtered = !!(q || on.length || savedOnly);
  const clear = () => { setTyped(''); router.replace(path, { scroll: false }); };

  return (
    <div className="grid gap-5">
      <PageHeader title="Jobs" intro="Internships and full-time roles open to F-1 students, each with its employer’s H-1B record or the posting’s own sponsorship words." />
      <div className="grid gap-3">
        <SearchField value={typed} onChange={setTyped} label="Search jobs" placeholder="Search a role, company or city" />
        <div role="group" aria-label="Visa and work authorization" className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {JOB_FILTERS.map(f => <Chip key={f.k} on={on.includes(f.k)} title={f.title} onClick={() => toggle(f.k)}>{f.label}</Chip>)}
          <Chip on={savedOnly} onClick={() => setParams({ saved: savedOnly ? '' : '1' })}>Saved ({state.savedJobs.length})</Chip>
        </div>
      </div>
      {res.loading && !res.data ? <Skeleton /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : (
        <>
          <p className="text-sm text-ink-soft" aria-live="polite">
            <span className="tabular-nums">{list.length}</span> of <span className="tabular-nums">{res.data!.jobs.length}</span> jobs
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
              {lg && shown && <div className="sticky top-4 max-h-[calc(100dvh-2rem)] self-start overflow-y-auto"><JobDetail j={shown} /></div>}
            </div>
          ) : <Empty action={filtered ? <LinkBtn onClick={clear}>Clear filters</LinkBtn> : undefined}>No jobs match these filters.</Empty>}
          {!lg && <GlassSheet open={!!sel} onClose={() => setSel(null)} title={sel?.title ?? 'Job'}>{sel && <JobDetail j={sel} />}</GlassSheet>}
        </>
      )}
    </div>
  );
}
