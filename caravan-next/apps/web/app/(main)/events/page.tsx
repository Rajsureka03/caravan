'use client';
import { Suspense } from 'react';
import { serializeFacets } from '@caravan/shared';
import { api } from '@/lib/api';
import { labelMaps, useAsync, useCatalog, useFacets } from '@/lib/hooks';
import { FacetBar } from '@/components/FacetBar';
import { EventCard } from '@/components/EventCard';
import { RelaxationNotice } from '@/components/RelaxationNotice';
import { ErrorBox, Skeleton } from '@/components/States';

const QUICK = ['festival', 'food', 'transit', 'arrival', 'jobs', 'cpt', 'nightlife'];

function Events() {
  const [facets, setFacets, reset] = useFacets(), cat = useCatalog(), L = labelMaps(cat.data);
  const qs = serializeFacets(facets).toString();
  const res = useAsync(() => api.events(qs), [qs]);
  return (
    <>
      <h1 className="mt-4 text-2xl font-bold">Events near you</h1>
      <p className="text-sm text-ink-soft">Campus, neighborhood and city events, with transit time and cost up front.</p>
      <FacetBar view="events" facets={facets} onChange={setFacets} onReset={reset} catalog={cat.data} quickTopics={QUICK} />
      {res.data && <RelaxationNotice relaxations={res.data.relaxations} labels={L} onTighten={reset} />}
      {res.loading && !res.data ? <Skeleton /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : (
        <div className="mt-4 grid gap-3" aria-live="polite">
          {res.data?.items.map(r => <EventCard key={r.item.id} r={r} topicLabel={L.topic} />)}
          {res.data && !res.data.items.length && <p className="py-10 text-center text-ink-soft">No events in the next few weeks. Try a wider distance.</p>}
        </div>
      )}
    </>
  );
}
export default function Page() { return <Suspense fallback={<Skeleton />}><Events /></Suspense>; }
