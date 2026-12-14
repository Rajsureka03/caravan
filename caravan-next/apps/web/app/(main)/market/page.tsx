'use client';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { LayoutGrid, Search } from 'lucide-react';
import { LISTINGS, LISTING_CATEGORY_LABEL, type ListingCategory } from '@/lib/samples/listings';
import { CATEGORY_ICON, ListingCard } from '@/components/market/ListingCard';
import { ListingSheet } from '@/components/market/ListingSheet';
import { Segmented, type SegOption } from '@/components/ui/Segmented';
import { Chip } from '@/components/Chip';
import { Skeleton } from '@/components/States';
import { apple } from '@/components/motion/primitives';

type Cat = ListingCategory | 'all';
type Sort = 'new' | 'low' | 'high';
const CATS = Object.keys(LISTING_CATEGORY_LABEL) as ListingCategory[];
const SORTS: [Sort, string][] = [['new', 'Newest'], ['low', 'Price: low to high'], ['high', 'Price: high to low']];
const norm = (s: string) => ' ' + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';

function Market() {
  const sp = useSearchParams(), router = useRouter(), path = usePathname();
  const cat = (CATS.includes(sp.get('category') as ListingCategory) ? sp.get('category') : 'all') as Cat;
  const sort = (SORTS.some(([v]) => v === sp.get('sort')) ? sp.get('sort') : 'new') as Sort;
  const free = sp.get('free') === '1', verified = sp.get('verified') === '1', hideSold = sp.get('sold') !== '1';
  const q = sp.get('q') ?? '';
  const [query, setQuery] = useState(q);
  const openId = sp.get('item'), [lastId, setLastId] = useState<string | null>(openId);
  useEffect(() => { if (openId) setLastId(openId); }, [openId]);

  const setParams = useCallback((patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) v ? next.set(k, v) : next.delete(k);
    const s = next.toString(); router.replace(s ? `${path}?${s}` : path, { scroll: false });
  }, [sp, router, path]);
  useEffect(() => { const t = setTimeout(() => { if (query !== q) setParams({ q: query.trim() || null }); }, 250); return () => clearTimeout(t); }, [query, q, setParams]);

  const words = useMemo(() => norm(q).trim().split(' ').filter(w => w.length > 1), [q]);
  const visible = useMemo(() => {
    const list = LISTINGS.filter(l => (cat === 'all' || l.category === cat) && (!free || l.price === 0) && (!verified || l.verified) && (!hideSold || l.status !== 'sold')
      && words.every(w => norm(`${l.title} ${l.description} ${l.area} ${LISTING_CATEGORY_LABEL[l.category]}`).includes(' ' + w)));
    return [...list].sort((a, b) => sort === 'low' ? a.price - b.price : sort === 'high' ? b.price - a.price : a.postedDaysAgo - b.postedDaysAgo);
  }, [cat, free, verified, hideSold, words, sort]);
  const options: SegOption<Cat>[] = [{ value: 'all', label: 'All', icon: LayoutGrid }, ...CATS.map(c => ({ value: c, label: LISTING_CATEGORY_LABEL[c], icon: CATEGORY_ICON[c] }))];
  const filtered = cat !== 'all' || free || verified || !hideSold || words.length > 0;
  const clear = () => { setQuery(''); setParams({ category: null, free: null, verified: null, sold: null, q: null }); };

  return (
    <>
      <h1 className="mt-5 text-[28px] font-semibold leading-tight tracking-display">Marketplace</h1>
      <p className="mt-1 max-w-prose text-[15px] leading-relaxed text-ink-soft">Furniture, kitchen basics, bikes and rooms from students moving in and out. Every listing here is a sample for the preview.</p>

      <div className="glass-bar sticky top-0 z-10 -mx-4 mt-4 grid gap-2 border-b px-4 py-3 lg:mx-0 lg:rounded-xl2 lg:border">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1 basis-56">
            <span className="sr-only">Search listings</span>
            <Search size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search listings, like “desk” or “room”" maxLength={80}
              className="field h-11 w-full rounded-full pl-11 pr-4 text-base md:text-[15px]" />
          </label>
          <label className="shrink-0">
            <span className="sr-only">Sort</span>
            <select value={sort} onChange={e => setParams({ sort: e.target.value === 'new' ? null : e.target.value })} className="field h-11 rounded-full px-4 text-sm font-medium">
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>
        <Segmented label="Category" value={cat} options={options} onChange={v => setParams({ category: v === 'all' ? null : v })} />
        <div className="flex flex-wrap items-center gap-2">
          <Chip on={verified} onClick={() => setParams({ verified: verified ? null : '1' })}>Verified students only</Chip>
          <Chip on={free} onClick={() => setParams({ free: free ? null : '1' })}>Free</Chip>
          <Chip on={!hideSold} onClick={() => setParams({ sold: hideSold ? '1' : null })}>Show sold</Chip>
          <p className="ml-auto text-sm tabular-nums text-ink-soft" aria-live="polite">{visible.length} listing{visible.length === 1 ? '' : 's'}</p>
          <AnimatePresence initial={false}>
            {filtered && <motion.button key="c" type="button" onClick={clear} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={apple}
              className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-brand hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Clear</motion.button>}
          </AnimatePresence>
        </div>
      </div>

      {visible.length ? (
        <motion.ul layout className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Listings">
          <AnimatePresence initial={false} mode="popLayout">
            {visible.map(l => <ListingCard key={l.id} listing={l} onOpen={id => setParams({ item: id })} />)}
          </AnimatePresence>
        </motion.ul>
      ) : (
        <div className="glass mt-4 grid justify-items-center gap-3 rounded-xl2 p-8 text-center">
          <p className="text-[15px] text-ink-soft">No listings match these filters.</p>
          <button type="button" className="btn-secondary" onClick={clear}>Clear filters</button>
        </div>
      )}

      <ListingSheet open={!!openId} listing={LISTINGS.find(l => l.id === (openId ?? lastId)) ?? null} onClose={() => setParams({ item: null })} />
    </>
  );
}

export default function Page() { return <Suspense fallback={<Skeleton />}><Market /></Suspense>; }
