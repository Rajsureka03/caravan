'use client';
import { Suspense } from 'react';
import { serializeFacets } from '@caravan/shared';
import { api } from '@/lib/api';
import { labelMaps, useAsync, useCatalog, useFacets } from '@/lib/hooks';
import { FacetBar } from '@/components/FacetBar';
import { FeedCard } from '@/components/FeedCard';
import { RelaxationNotice } from '@/components/RelaxationNotice';
import { ErrorBox, Skeleton } from '@/components/States';

const QUICK = ['housing', 'sublease', 'opt', 'h1b', 'immigration', 'arrival', 'food', 'jobs'];

function Feed() {
  const [facets, setFacets, reset] = useFacets(), cat = useCatalog(), L = labelMaps(cat.data);
  const qs = serializeFacets(facets).toString();
  const res = useAsync(() => api.feed(qs), [qs]);
  return (
    <>
      <h1 className="mt-4 text-2xl font-bold">Your feed</h1>
      <p className="text-sm text-ink-soft">Questions, guides and posts ranked for your stage, place and interests.</p>
      <FacetBar view="feed" facets={facets} onChange={setFacets} onReset={reset} catalog={cat.data} quickTopics={QUICK} />
      {res.data && <RelaxationNotice relaxations={res.data.relaxations} labels={L} onTighten={reset} />}
      {res.loading && !res.data ? <Skeleton /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : (
        <div className="mt-4 grid gap-3" aria-live="polite">
          {res.data?.items.map(r => <FeedCard key={r.item.id} r={r} topicLabel={L.topic} />)}
          {res.data && !res.data.items.length && <p className="py-10 text-center text-ink-soft">Nothing here yet. Try fewer filters.</p>}
        </div>
      )}
    </>
  );
}
export default function Page() { return <Suspense fallback={<Skeleton />}><Feed /></Suspense>; }
