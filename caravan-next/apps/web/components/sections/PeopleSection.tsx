'use client';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import { labelMaps, useAsync, useCatalog } from '@/lib/hooks';
import { MatchCard } from '@/components/MatchCard';
import { PodCard } from '@/components/PodCard';
import { ErrorBox, Skeleton } from '@/components/States';
import { Stagger, StaggerItem } from '@/components/motion/primitives';

export function PeopleSection() {
  const cat = useCatalog(), L = labelMaps(cat.data), res = useAsync(() => api.matches(), []);
  if (res.error instanceof ApiError && res.error.status === 401) {
    return <div className="glass mt-4 grid justify-items-center gap-3 rounded-xl2 p-6 text-center text-ink-soft"><p>Sign in to meet people.</p><Link href="/onboarding" className="btn-primary">Get started</Link></div>;
  }
  return (
    <>
      <h2 className="text-[22px] font-semibold leading-tight tracking-display">People</h2>
      <p className="mt-1 max-w-prose text-[15px] leading-relaxed text-ink-soft">Matched on hobbies, habits and languages first. Cultural lenses only count when both people choose to share them.</p>
      {res.loading ? <Skeleton /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : res.data && (
        <>
          <section aria-labelledby="pods-h" className="mt-6">
            <h3 id="pods-h" className="text-lg font-semibold">Small groups</h3>
            <p className="text-sm text-ink-soft">Low-pressure: a few people, one shared thing.</p>
            <Stagger className="mt-3 grid gap-3">
              {res.data.pods.existing.map(p => <StaggerItem key={p.id}><PodCard pod={p} campusLabel={L.campus} /></StaggerItem>)}
              {res.data.pods.proposed.map(p => (
                <StaggerItem key={p.interestId} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl2 border border-dashed border-brand/40 p-4 text-sm">
                  <p className="min-w-0 flex-1 text-ink-soft"><b className="font-semibold text-ink">Start a {p.label} group?</b> <span className="tabular-nums">{p.memberIds.length}</span> people you match with are into it too.</p>
                  <button type="button" className="btn-secondary border-brand/40 text-brand">Start it</button>
                </StaggerItem>
              ))}
            </Stagger>
          </section>
          <section aria-labelledby="people-h" className="mt-8">
            <h3 id="people-h" className="text-lg font-semibold">People you might click with</h3>
            <Stagger className="mt-3 grid gap-3 sm:grid-cols-2">
              {res.data.matches.map(m => <StaggerItem key={m.candidate.userId}><MatchCard m={m} interestLabel={L.interest} campusLabel={L.campus} /></StaggerItem>)}
            </Stagger>
          </section>
        </>
      )}
    </>
  );
}
