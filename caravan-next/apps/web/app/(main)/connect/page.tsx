'use client';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import { labelMaps, useAsync, useCatalog } from '@/lib/hooks';
import { MatchCard } from '@/components/MatchCard';
import { PodCard } from '@/components/PodCard';
import { ErrorBox, Skeleton } from '@/components/States';

export default function Connect() {
  const cat = useCatalog(), L = labelMaps(cat.data), res = useAsync(() => api.matches(), []);
  if (res.error instanceof ApiError && res.error.status === 401) {
    return <p className="mt-10 text-center text-ink-soft">Sign in to meet people. <Link href="/onboarding" className="font-semibold text-brand underline">Get started</Link></p>;
  }
  return (
    <>
      <h1 className="mt-4 text-2xl font-bold">People</h1>
      <p className="text-sm text-ink-soft">Matched on hobbies, habits and languages first. Cultural lenses only count when both people choose to share them.</p>
      {res.loading ? <Skeleton /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : res.data && (
        <>
          <section aria-labelledby="pods-h" className="mt-6">
            <h2 id="pods-h" className="text-lg font-semibold">Small groups</h2>
            <p className="text-sm text-ink-soft">Low-pressure: a few people, one shared thing.</p>
            <div className="mt-3 grid gap-3">
              {res.data.pods.existing.map(p => <PodCard key={p.id} pod={p} campusLabel={L.campus} />)}
              {res.data.pods.proposed.map(p => (
                <div key={p.interestId} className="rounded-xl2 border border-dashed border-brand/40 p-4 text-sm">
                  <b>Start a {p.label} group?</b> {p.memberIds.length} people you match with are into it too.
                  <button type="button" className="ml-2 font-semibold text-brand underline">Start it</button>
                </div>
              ))}
            </div>
          </section>
          <section aria-labelledby="people-h" className="mt-8">
            <h2 id="people-h" className="text-lg font-semibold">People you might click with</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {res.data.matches.map(m => <MatchCard key={m.candidate.userId} m={m} interestLabel={L.interest} campusLabel={L.campus} />)}
            </div>
          </section>
        </>
      )}
    </>
  );
}
