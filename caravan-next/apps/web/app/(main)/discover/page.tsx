'use client';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { LayoutGrid, Search } from 'lucide-react';
import { PLACES, PLACE_KIND_LABEL, PLACE_TAG_LABEL, type PlaceKind, type PlaceTag } from '@/lib/samples/places';
import { CampusMap } from '@/components/discover/CampusMap';
import { KIND_ICON, PlaceCard } from '@/components/discover/PlaceCard';
import { ArrivalChecklist } from '@/components/discover/ArrivalChecklist';
import { Segmented, type SegOption } from '@/components/ui/Segmented';
import { Chip } from '@/components/Chip';
import { Skeleton } from '@/components/States';
import { apple } from '@/components/motion/primitives';

type KindFilter = PlaceKind | 'all';
const KINDS = Object.keys(PLACE_KIND_LABEL) as PlaceKind[];
const TAGS: PlaceTag[] = ['budget', 'near_transit', 'late', 'quiet', 'vegetarian', 'halal', 'groceries', 'shared_housing'];
const norm = (s: string) => ' ' + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';

function Discover() {
  const sp = useSearchParams(), router = useRouter(), path = usePathname();
  const kind = (KINDS.includes(sp.get('kind') as PlaceKind) ? sp.get('kind') : 'all') as KindFilter;
  const tags = (sp.get('tags')?.split(',').filter(t => TAGS.includes(t as PlaceTag)) ?? []) as PlaceTag[];
  const q = sp.get('q') ?? '';
  const [query, setQuery] = useState(q);
  const [selected, setSelected] = useState<string | null>(sp.get('place'));
  const [hovered, setHovered] = useState<string | null>(null);
  const cards = useRef(new Map<string, HTMLLIElement>()), mapBox = useRef<HTMLDivElement>(null);

  /** The URL is the source of truth for filters: shareable and back-button friendly. */
  const setParams = useCallback((patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) v ? next.set(k, v) : next.delete(k);
    const s = next.toString(); router.replace(s ? `${path}?${s}` : path, { scroll: false });
  }, [sp, router, path]);
  useEffect(() => { const t = setTimeout(() => { if (query !== q) setParams({ q: query.trim() || null }); }, 250); return () => clearTimeout(t); }, [query, q, setParams]);

  const words = useMemo(() => norm(q).trim().split(' ').filter(w => w.length > 1), [q]);
  const visible = useMemo(() => PLACES.filter(p =>
    (kind === 'all' || p.kind === kind) && tags.every(t => p.tags.includes(t)) &&
    words.every(w => norm(`${p.name} ${p.area} ${p.blurb} ${p.transit} ${p.tags.map(t => PLACE_TAG_LABEL[t]).join(' ')}`).includes(' ' + w))), [kind, tags, words]);
  const counts = useMemo(() => Object.fromEntries(KINDS.map(k => [k, PLACES.filter(p => p.kind === k).length])) as Record<PlaceKind, number>, []);
  const options: SegOption<KindFilter>[] = [{ value: 'all', label: 'All', icon: LayoutGrid, count: PLACES.length }, ...KINDS.map(k => ({ value: k, label: PLACE_KIND_LABEL[k], icon: KIND_ICON[k], count: counts[k] }))];
  const filtered = kind !== 'all' || tags.length > 0 || words.length > 0;

  const wide = () => matchMedia('(min-width: 1024px)').matches;
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const showCard = useCallback((id: string) => {
    const el = cards.current.get(id); if (!el) return;
    el.scrollIntoView({ block: wide() ? 'nearest' : 'start', behavior: reduce() ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
  }, []);
  const selectFromMap = (id: string) => { setSelected(id); if (wide()) requestAnimationFrame(() => showCard(id)); };
  const showOnMap = (id: string) => { setSelected(id); if (!wide()) mapBox.current?.scrollIntoView({ block: 'start', behavior: reduce() ? 'auto' : 'smooth' }); };
  // Arriving from search or Saved with ?place=…: select it and bring its card into view once.
  useEffect(() => { const id = sp.get('place'); if (id) { setSelected(id); requestAnimationFrame(() => showCard(id)); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(() => { if (selected && !visible.some(p => p.id === selected)) setSelected(null); }, [visible, selected]);

  return (
    <>
      <h1 className="mt-5 text-[28px] font-semibold leading-tight tracking-display">Discover Atlanta</h1>
      <p className="mt-1 max-w-prose text-[15px] leading-relaxed text-ink-soft">Neighborhoods, transit, study spots and food near campus. Places marked Sample are examples, not real businesses.</p>

      <div className="glass-bar sticky top-0 z-10 -mx-4 mt-4 grid gap-2 border-b px-4 py-3 lg:static lg:mx-0 lg:rounded-xl2 lg:border">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1 basis-56">
            <span className="sr-only">Search places</span>
            <Search size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search places, like “halal” or “MARTA”" maxLength={80}
              className="field h-11 w-full rounded-full pl-11 pr-4 text-base md:text-[15px]" />
          </label>
          <p className="shrink-0 text-sm tabular-nums text-ink-soft" aria-live="polite">{visible.length} place{visible.length === 1 ? '' : 's'}</p>
          <AnimatePresence initial={false}>
            {filtered && (
              <motion.button key="clear" type="button" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={apple}
                onClick={() => { setQuery(''); setParams({ kind: null, tags: null, q: null }); }}
                className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-brand hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Clear</motion.button>
            )}
          </AnimatePresence>
        </div>
        <Segmented label="Kind of place" value={kind} options={options} onChange={v => setParams({ kind: v === 'all' ? null : v })} />
        <div role="group" aria-label="Good for" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
          {TAGS.map(t => (
            <Chip key={t} on={tags.includes(t)} onClick={() => setParams({ tags: (tags.includes(t) ? tags.filter(x => x !== t) : [...tags, t]).join(',') || null })}>{PLACE_TAG_LABEL[t]}</Chip>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
        <div ref={mapBox} className="h-72 scroll-mt-4 sm:h-80 lg:sticky lg:top-4 lg:order-2 lg:h-[min(640px,calc(100dvh-8rem))]">
          <CampusMap places={visible} selected={selected} hovered={hovered} onSelect={selectFromMap} onShowCard={showCard} />
        </div>
        <div className="grid gap-4 lg:order-1">
          {visible.length ? (
            <motion.ul layout className="grid gap-3" aria-label="Places">
              <AnimatePresence initial={false} mode="popLayout">
                {visible.map(p => (
                  <PlaceCard key={p.id} ref={el => { if (el) cards.current.set(p.id, el); else cards.current.delete(p.id); }} place={p} selected={selected === p.id} onHover={setHovered} onShowOnMap={showOnMap} />
                ))}
              </AnimatePresence>
            </motion.ul>
          ) : (
            <div className="glass grid justify-items-center gap-3 rounded-xl2 p-8 text-center">
              <p className="text-[15px] text-ink-soft">No places match these filters.</p>
              <button type="button" className="btn-secondary" onClick={() => { setQuery(''); setParams({ kind: null, tags: null, q: null }); }}>Clear filters</button>
            </div>
          )}
          <ArrivalChecklist />
        </div>
      </div>
    </>
  );
}

export default function Page() { return <Suspense fallback={<Skeleton />}><Discover /></Suspense>; }
