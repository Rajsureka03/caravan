'use client';
import { Suspense } from 'react';
import { serializeFacets } from '@caravan/shared';
import { api } from '@/lib/api';
import { labelMaps, useAsync, useCatalog, useFacets } from '@/lib/hooks';
import { useItemFocus } from '@/lib/useItemFocus';
import { FacetBar } from '@/components/FacetBar';
import { EventCard } from '@/components/EventCard';
import { RelaxationNotice } from '@/components/RelaxationNotice';
import { ErrorBox, Skeleton } from '@/components/States';
import { Stagger, StaggerItem } from '@/components/motion/primitives';

const QUICK = ['festival', 'food', 'transit', 'arrival', 'jobs', 'cpt', 'nightlife'];

function Events() {
  const [facets, setFacets, reset] = useFacets(), cat = useCatalog(), L = labelMaps(cat.data);
  const qs = serializeFacets(facets).toString();
  const res = useAsync(() => api.events(qs), [qs]);
  const focusId = useItemFocus(!!res.data);
  return (
    <>
      <h1 className="mt-5 text-[28px] font-semibold leading-tight tracking-display">Events near you</h1>
      <p className="mt-1 max-w-prose text-[15px] leading-relaxed text-ink-soft">Campus, neighborhood and city events, with transit time and cost up front.</p>
      <FacetBar view="events" facets={facets} onChange={setFacets} onReset={reset} catalog={cat.data} quickTopics={QUICK} />
      {res.data && <RelaxationNotice relaxations={res.data.relaxations} labels={L} onTighten={reset} />}
      {res.loading && !res.data ? <Skeleton /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : (
        <Stagger key={qs} className="mt-4 grid gap-3" aria-live="polite">
          {res.data?.items.map(r => <StaggerItem key={r.item.id} id={`item-${r.item.id}`} tabIndex={-1} className={`scroll-mt-32 rounded-xl2 outline-none ${focusId === r.item.id ? 'shadow-[0_0_0_2px_#1D4ED8]' : ''}`}><EventCard r={r} topicLabel={L.topic} /></StaggerItem>)}
          {res.data && !res.data.items.length && <p className="py-12 text-center text-[15px] text-ink-soft">No events in the next few weeks. Try a wider distance.</p>}
        </Stagger>
      )}
    </>
  );
}
export default function Page() { return <Suspense fallback={<Skeleton />}><Events /></Suspense>; }
