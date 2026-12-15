'use client';
import { serializeFacets } from '@caravan/shared';
import { api } from '@/lib/api';
import { labelMaps, useAsync, useCatalog, useFacets } from '@/lib/hooks';
import { useItemFocus } from '@/lib/useItemFocus';
import { FacetBar } from '@/components/FacetBar';
import { FeedCard } from '@/components/FeedCard';
import { RelaxationNotice } from '@/components/RelaxationNotice';
import { ErrorBox, Skeleton } from '@/components/States';
import { Stagger, StaggerItem } from '@/components/motion/primitives';

const QUICK = ['housing', 'sublease', 'opt', 'h1b', 'immigration', 'arrival', 'food', 'jobs'];

export function FeedSection() {
  const [facets, setFacets, reset] = useFacets('f_'), cat = useCatalog(), L = labelMaps(cat.data);
  const qs = serializeFacets(facets).toString();
  const res = useAsync(() => api.feed(qs), [qs]);
  const focusId = useItemFocus(!!res.data, 'f_item');
  return (
    <>
      <h2 className="text-[22px] font-semibold leading-tight tracking-display">Your feed</h2>
      <p className="mt-1 max-w-prose text-[15px] leading-relaxed text-ink-soft">Questions, guides and posts ranked for your stage, place and interests.</p>
      <FacetBar view="feed" facets={facets} onChange={setFacets} onReset={reset} catalog={cat.data} quickTopics={QUICK} />
      {res.data && <RelaxationNotice relaxations={res.data.relaxations} labels={L} onTighten={reset} />}
      {res.loading && !res.data ? <Skeleton /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : (
        <Stagger key={qs} className="mt-4 grid gap-3" aria-live="polite">
          {res.data?.items.map(r => <StaggerItem key={r.item.id} id={`item-${r.item.id}`} tabIndex={-1} className={`scroll-mt-32 rounded-xl2 outline-none ${focusId === r.item.id ? 'shadow-[0_0_0_2px_#1D4ED8]' : ''}`}><FeedCard r={r} topicLabel={L.topic} /></StaggerItem>)}
          {res.data && !res.data.items.length && <p className="py-12 text-center text-[15px] text-ink-soft">Nothing here yet. Try fewer filters.</p>}
        </Stagger>
      )}
    </>
  );
}
