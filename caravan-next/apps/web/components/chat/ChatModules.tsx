'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarDays, CheckSquare, Compass, Globe2, Map as MapIcon, MessagesSquare, Newspaper, Search, ShoppingBag, Users, type LucideIcon,
} from 'lucide-react';
import { emptyFacets, parseFacets, serializeFacets, type Facets } from '@caravan/shared';
import { api, ApiError, isPreview } from '@/lib/api';
import { labelMaps, useAsync, useCatalog } from '@/lib/hooks';
import { PLACES, PLACE_KIND_LABEL, PLACE_TAG_LABEL, type PlaceKind, type PlaceTag } from '@/lib/samples/places';
import { LISTINGS, LISTING_CATEGORY_LABEL, type ListingCategory } from '@/lib/samples/listings';
import { CIRCLES, HUBS, THREAD, type Hub } from '@/lib/samples/hubs';
import { CampusMap } from '@/components/discover/CampusMap';
import { PlaceCard } from '@/components/discover/PlaceCard';
import { ArrivalChecklist } from '@/components/discover/ArrivalChecklist';
import { ListingCard } from '@/components/market/ListingCard';
import { ListingSheet } from '@/components/market/ListingSheet';
import { FeedCard } from '@/components/FeedCard';
import { EventCard } from '@/components/EventCard';
import { MatchCard } from '@/components/MatchCard';
import { PodCard } from '@/components/PodCard';
import { FacetBar } from '@/components/FacetBar';
import { RelaxationNotice } from '@/components/RelaxationNotice';
import { Chip } from '@/components/Chip';
import { ErrorBox, Skeleton } from '@/components/States';
import { apple, tap } from '@/components/motion/primitives';
import { CircleCard, SampleTag, TranslatedMessage } from './GenCards';
import { GlobeCanvas } from './GlobeCanvas';
import { PulseButton } from './ContextPanel';

/**
 * Every Caravan screen as an Ask Caravan answer (Dec 14, 2026, Raj: "everything inside the AI chat, less scrolling").
 * Each block keeps its screen's full content and filters, but opens short: the first few items, with "Show all" in place.
 * Filters live in the answer (local state), so two answers never fight over the URL. Old links seed the first answer.
 */
export type ModuleKind = 'places' | 'feed' | 'events' | 'market' | 'people' | 'checklist' | 'hubs' | 'circles';

export const MODULES: { kind: ModuleKind; label: string; icon: LucideIcon; intro: string }[] = [
  { kind: 'places', label: 'Places near campus', icon: Compass, intro: `Neighborhoods, transit, study spots and food near campus.${isPreview ? '' : ' Places marked Sample are examples, not real businesses.'}` },
  { kind: 'events', label: 'Events near me', icon: CalendarDays, intro: 'Campus, neighborhood and city events, with transit time and cost up front.' },
  { kind: 'feed', label: 'My feed', icon: Newspaper, intro: 'Questions, guides and posts ranked for your stage, place and interests.' },
  { kind: 'market', label: 'Marketplace', icon: ShoppingBag, intro: 'Furniture, kitchen basics, bikes and rooms from students moving in and out. Every listing here is a sample for the preview.' },
  { kind: 'people', label: 'People & groups', icon: Users, intro: 'Matched on hobbies, habits and languages first. Cultural lenses only count when both people choose to share them.' },
  { kind: 'checklist', label: 'Arrival checklist', icon: CheckSquare, intro: 'Ticks stay on this device.' },
  { kind: 'hubs', label: 'Live hubs', icon: Globe2, intro: 'Student hubs around the world. Tap a dot or a hub and I’ll answer for that city.' },
  { kind: 'circles', label: 'My circles', icon: MessagesSquare, intro: 'Peer groups you can join, and a sample thread with translation.' },
];
export const moduleByKind = (k: ModuleKind) => MODULES.find(m => m.kind === k)!;

/** Old screen addresses (#events, #market …) and their section names map to answers. */
export const HASH_MODULE: Record<string, ModuleKind> = {
  discover: 'places', places: 'places', arrival: 'checklist', feed: 'feed', events: 'events', market: 'market', people: 'people', hubs: 'hubs', circles: 'circles',
};

const norm = (s: string) => ' ' + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
const KEYS: [ModuleKind, string[]][] = [
  ['checklist', ['checklist', 'first week', 'errands']],
  ['market', ['marketplace', 'market', 'buy', 'sell', 'selling', 'for sale', 'furniture', 'desk', 'bike', 'listing', 'listings', 'textbook', 'monitor', 'fridge']],
  ['events', ['events', 'event', 'meetup', 'meetups', 'happening', 'this weekend', 'tonight', 'workshop', 'things to do', 'what s on']],
  ['feed', ['feed', 'posts', 'my feed']],
  ['places', ['places', 'discover', 'transit', 'marta', 'station', 'study spot', 'study spots', 'library', 'groceries', 'grocery', 'halal', 'vegetarian', 'pharmacy', 'food near', 'map']],
  ['hubs', ['hubs', 'live hubs', 'globe']],
  ['circles', ['circles', 'circle', 'my circles']],
  ['people', ['small groups', 'groups', 'matches', 'click with', 'people and groups']],
];

/** A tap on a shortcut, or a question about one of the screens, opens that screen as the answer. */
export function moduleFor(q: string): ModuleKind | null {
  const exact = MODULES.find(m => m.label.toLowerCase() === q.trim().toLowerCase());
  if (exact) return exact.kind;
  const t = norm(q);
  for (const [k, keys] of KEYS) if (keys.some(w => t.includes(` ${w} `))) return k;
  return null;
}

/** First few, then all of them in place: the answer stays short until asked. */
function useMore(n: number, first = 3) {
  const [all, setAll] = useState(false);
  return { limit: all ? Infinity : first, all, toggle: () => setAll(a => !a), extra: Math.max(0, n - first) };
}
function MoreButton({ more, noun }: { more: ReturnType<typeof useMore>; noun: string }) {
  if (!more.extra) return null;
  return (
    <motion.button type="button" whileTap={tap} onClick={more.toggle} aria-expanded={more.all}
      className="btn-secondary h-11 w-full justify-center font-medium">
      {more.all ? 'Show fewer' : `Show all ${more.extra + 3} ${noun}`}
    </motion.button>
  );
}

function SearchBox({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  return (
    <label className="relative block min-w-0">
      <span className="sr-only">{label}</span>
      <Search size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint" />
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} maxLength={80}
        className="field h-11 w-full rounded-full pl-11 pr-4 text-base" />
    </label>
  );
}
/** A sideways chip row. `secondary` rows are left off phones (under 640px) unless one of their chips is on, so a small
    screen shows search plus one row of filters; the same choices stay reachable through search or "More filters". */
const Row = ({ label, children, secondary = false, active = false }: { label: string; children: ReactNode; secondary?: boolean; active?: boolean }) => (
  <div role="group" aria-label={label} className={`flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${secondary && !active ? 'max-sm:hidden' : ''}`}>{children}</div>
);
const Count = ({ n, noun }: { n: number; noun: string }) => <p className="text-sm tabular-nums text-ink-soft" aria-live="polite">{n} {noun}{n === 1 ? '' : 's'}</p>;

/** Reads an old link's filters (e_topics=…, m_category=…) so a forwarded address opens the answer it pointed at. */
function useSeed(prefix: string) {
  const sp = useSearchParams() ?? new URLSearchParams();
  return useMemo(() => { const o = new URLSearchParams(); sp.forEach((v, k) => { if (k.startsWith(prefix)) o.set(k.slice(prefix.length), v); }); return o; }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

export function ModuleBlock({ kind, uid, seed, hubId, onPickHub }: { kind: ModuleKind; uid: string; seed: boolean; hubId: string | null; onPickHub: (h: Hub) => void }) {
  switch (kind) {
    case 'places': return <Places uid={uid} seed={seed} />;
    case 'feed': return <Ranked view="feed" uid={uid} seed={seed} />;
    case 'events': return <Ranked view="events" uid={uid} seed={seed} />;
    case 'market': return <Market seed={seed} />;
    case 'people': return <People />;
    case 'checklist': return <ArrivalChecklist anchor={`arrival-${uid}`} />;
    case 'hubs': return (
      <div className="grid gap-3">
        <div className="glass relative overflow-hidden rounded-[28px]">
          <GlobeCanvas selected={hubId} onSelect={onPickHub} className="aspect-square max-h-[22rem] w-full" />
          <p className="pointer-events-none absolute bottom-3 left-4 text-[13px] font-medium text-ink-soft">Drag to turn. Tap a dot, or pick a hub.</p>
        </div>
        <h3 className="px-1 text-[14px] font-semibold text-ink">Hubs <SampleTag /></h3>
        <ul className="grid gap-0.5">{HUBS.map(h => <li key={h.id}><PulseButton hub={h} on={h.id === hubId} onSelect={onPickHub} /></li>)}</ul>
      </div>
    );
    case 'circles': return (
      <div className="grid gap-4">
        <div className="grid gap-3">{CIRCLES.map(c => <CircleCard key={c.id} c={c} />)}</div>
        <section aria-labelledby={`thread-${uid}`} className="glass grid gap-4 rounded-[28px] p-4">
          <header className="grid gap-0.5">
            <h3 id={`thread-${uid}`} className="text-[17px] font-semibold text-ink">Diwali night crew <SampleTag /></h3>
            <p className="text-[13px] text-ink-faint">Messages show in the language they were written in.</p>
          </header>
          {THREAD.map(m => <TranslatedMessage key={m.id} m={m} />)}
        </section>
      </div>
    );
  }
}

const KINDS = Object.keys(PLACE_KIND_LABEL) as PlaceKind[];
const TAGS: PlaceTag[] = ['budget', 'near_transit', 'late', 'quiet', 'vegetarian', 'halal', 'groceries', 'shared_housing'];

function Places({ uid, seed }: { uid: string; seed: boolean }) {
  const sp = useSearchParams() ?? new URLSearchParams();
  const first = seed ? sp : new URLSearchParams();
  const [kind, setKind] = useState<PlaceKind | 'all'>(KINDS.includes(first.get('kind') as PlaceKind) ? first.get('kind') as PlaceKind : 'all');
  const [tags, setTags] = useState<PlaceTag[]>(() => (first.get('tags')?.split(',').filter(t => TAGS.includes(t as PlaceTag)) ?? []) as PlaceTag[]);
  const [q, setQ] = useState(first.get('q') ?? '');
  const [selected, setSelected] = useState<string | null>(first.get('place')), [hovered, setHovered] = useState<string | null>(null);
  const [map, setMap] = useState(false);
  const cards = useRef(new Map<string, HTMLLIElement>()), mapBox = useRef<HTMLDivElement>(null);
  const words = norm(q).trim().split(' ').filter(w => w.length > 1);
  const visible = PLACES.filter(p => (kind === 'all' || p.kind === kind) && tags.every(t => p.tags.includes(t)) &&
    words.every(w => norm(`${p.name} ${p.area} ${p.blurb} ${p.transit} ${p.tags.map(t => PLACE_TAG_LABEL[t]).join(' ')}`).includes(' ' + w)));
  const more = useMore(visible.length);
  // A linked place (from search or Saved) is always shown, even past the first three.
  const shown = visible.filter((p, i) => i < more.limit || p.id === selected);
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const showCard = (id: string) => { if (!more.all && visible.findIndex(p => p.id === id) >= 3) more.toggle(); requestAnimationFrame(() => { const el = cards.current.get(id); el?.scrollIntoView({ block: 'center', behavior: reduce() as ScrollBehavior }); el?.focus({ preventScroll: true }); }); };
  const showOnMap = (id: string) => { setSelected(id); setMap(true); requestAnimationFrame(() => mapBox.current?.scrollIntoView({ block: 'center', behavior: reduce() as ScrollBehavior })); };
  useEffect(() => { if (seed && selected) requestAnimationFrame(() => showCard(selected)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const filtered = kind !== 'all' || tags.length > 0 || words.length > 0;
  return (
    <div className="grid min-w-0 gap-3">
      <SearchBox value={q} onChange={setQ} label="Search places" placeholder="Search places, like “halal” or “MARTA”" />
      <Row label="Kind of place">
        <Chip on={kind === 'all'} onClick={() => setKind('all')}>All <span className="tabular-nums">{PLACES.length}</span></Chip>
        {KINDS.map(k => <Chip key={k} on={kind === k} onClick={() => setKind(kind === k ? 'all' : k)}>{PLACE_KIND_LABEL[k]} <span className="tabular-nums">{PLACES.filter(p => p.kind === k).length}</span></Chip>)}
      </Row>
      <Row label="Good for" secondary active={tags.length > 0}>{TAGS.map(t => <Chip key={t} on={tags.includes(t)} onClick={() => setTags(tags.includes(t) ? tags.filter(x => x !== t) : [...tags, t])}>{PLACE_TAG_LABEL[t]}</Chip>)}</Row>
      <div className="flex items-center justify-between gap-2">
        <Count n={visible.length} noun="place" />
        <div className="flex gap-1">
          {filtered && <button type="button" onClick={() => { setKind('all'); setTags([]); setQ(''); }} className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-brand hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Clear</button>}
          <button type="button" onClick={() => setMap(m => !m)} aria-expanded={map} aria-controls={`map-${uid}`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-brand hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
            <MapIcon size={16} aria-hidden />{map ? 'Hide map' : 'Show map'}
          </button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {map && (
          <motion.div key="map" id={`map-${uid}`} ref={mapBox} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={apple} className="overflow-hidden">
            <div className="h-72"><CampusMap places={visible} selected={selected} hovered={hovered} onSelect={setSelected} onShowCard={showCard} /></div>
          </motion.div>
        )}
      </AnimatePresence>
      {visible.length ? (
        <ul className="grid gap-3" aria-label="Places">
          {shown.map(p => <PlaceCard key={p.id} ref={el => { if (el) cards.current.set(p.id, el); else cards.current.delete(p.id); }} place={p} selected={selected === p.id} onHover={setHovered} onShowOnMap={showOnMap} />)}
        </ul>
      ) : <p className="py-4 text-center text-[15px] text-ink-soft">No places match these filters.</p>}
      <MoreButton more={more} noun="places" />
    </div>
  );
}

const QUICK = { feed: ['housing', 'sublease', 'opt', 'h1b', 'immigration', 'arrival', 'food', 'jobs'], events: ['festival', 'food', 'transit', 'arrival', 'jobs', 'cpt', 'nightlife'] };

/** Feed and Events: ranked lists with the full filter bar, opened short. */
function Ranked({ view, uid, seed }: { view: 'feed' | 'events'; uid: string; seed: boolean }) {
  const seeded = useSeed(view === 'feed' ? 'f_' : 'e_');
  const [facets, setFacets] = useState<Facets>(() => (seed ? parseFacets(seeded) : emptyFacets()));
  const cat = useCatalog(), L = labelMaps(cat.data), qs = serializeFacets(facets).toString();
  const res = useAsync<{ items: { item: { id: string } }[]; relaxations: Parameters<typeof RelaxationNotice>[0]['relaxations'] }>(() => (view === 'feed' ? api.feed(qs) : api.events(qs)), [qs, view]);
  const focus = seed ? seeded.get('item') : null;
  const items = res.data?.items ?? [], more = useMore(items.length);
  const shown = items.filter((r, i) => i < more.limit || r.item.id === focus);
  useEffect(() => {
    if (!focus || !res.data) return;
    const el = document.getElementById(`item-${uid}-${focus}`); if (!el) return;
    requestAnimationFrame(() => { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); });
  }, [focus, res.data, uid]);
  return (
    <div className="grid min-w-0 gap-3">
      <FacetBar view={view} idBase={`${view}-${uid}`} sticky={false} facets={facets} onChange={setFacets} onReset={() => setFacets(emptyFacets())} catalog={cat.data} quickTopics={QUICK[view]} />
      {res.data && <RelaxationNotice relaxations={res.data.relaxations} labels={L} onTighten={() => setFacets(emptyFacets())} />}
      {res.loading && !res.data ? <Skeleton /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : (
        <>
          <ul className="grid gap-3" aria-label={view === 'feed' ? 'Posts' : 'Events'}>
            {shown.map(r => (
              <li key={r.item.id} id={`item-${uid}-${r.item.id}`} tabIndex={-1} className={`rounded-xl2 outline-none ${focus === r.item.id ? 'shadow-[0_0_0_2px_#F4F4F5]' : ''}`}>
                {view === 'feed' ? <FeedCard r={r as never} topicLabel={L.topic} /> : <EventCard r={r as never} topicLabel={L.topic} />}
              </li>
            ))}
          </ul>
          {!items.length && <p className="py-4 text-center text-[15px] text-ink-soft">{view === 'feed' ? 'Nothing here yet. Try fewer filters.' : 'No events in the next few weeks. Try a wider distance.'}</p>}
          <MoreButton more={more} noun={view === 'feed' ? 'posts' : 'events'} />
        </>
      )}
    </div>
  );
}

type Cat = ListingCategory | 'all';
type Sort = 'new' | 'low' | 'high';
const CATS = Object.keys(LISTING_CATEGORY_LABEL) as ListingCategory[];
const SORTS: [Sort, string][] = [['new', 'Newest'], ['low', 'Price: low to high'], ['high', 'Price: high to low']];

function Market({ seed }: { seed: boolean }) {
  const s = useSeed('m_'), first = seed ? s : new URLSearchParams();
  const [cat, setCat] = useState<Cat>(CATS.includes(first.get('category') as ListingCategory) ? first.get('category') as ListingCategory : 'all');
  const [sort, setSort] = useState<Sort>(SORTS.some(([v]) => v === first.get('sort')) ? first.get('sort') as Sort : 'new');
  const [free, setFree] = useState(first.get('free') === '1'), [verified, setVerified] = useState(first.get('verified') === '1'), [showSold, setShowSold] = useState(first.get('sold') === '1');
  const [q, setQ] = useState(first.get('q') ?? '');
  const [openId, setOpenId] = useState<string | null>(first.get('item')), [lastId, setLastId] = useState<string | null>(openId);
  const words = norm(q).trim().split(' ').filter(w => w.length > 1);
  const visible = useMemo(() => {
    const list = LISTINGS.filter(l => (cat === 'all' || l.category === cat) && (!free || l.price === 0) && (!verified || l.verified) && (showSold || l.status !== 'sold')
      && words.every(w => norm(`${l.title} ${l.description} ${l.area} ${LISTING_CATEGORY_LABEL[l.category]}`).includes(' ' + w)));
    return [...list].sort((a, b) => sort === 'low' ? a.price - b.price : sort === 'high' ? b.price - a.price : a.postedDaysAgo - b.postedDaysAgo);
  }, [cat, free, verified, showSold, words.join(' '), sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const more = useMore(visible.length);
  const open = (id: string | null) => { setOpenId(id); if (id) setLastId(id); };
  return (
    <div className="grid min-w-0 gap-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <SearchBox value={q} onChange={setQ} label="Search listings" placeholder="Search listings" />
        <label><span className="sr-only">Sort</span>
          <select value={sort} onChange={e => setSort(e.target.value as Sort)} className="field h-11 max-w-[9.5rem] rounded-full px-3 text-sm font-medium">
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      <Row label="Category">
        <Chip on={cat === 'all'} onClick={() => setCat('all')}>All</Chip>
        {CATS.map(c => <Chip key={c} on={cat === c} onClick={() => setCat(cat === c ? 'all' : c)}>{LISTING_CATEGORY_LABEL[c]}</Chip>)}
      </Row>
      <Row label="Show" secondary active={verified || free || showSold}>
        <Chip on={verified} onClick={() => setVerified(v => !v)}>Verified students only</Chip>
        <Chip on={free} onClick={() => setFree(v => !v)}>Free</Chip>
        <Chip on={showSold} onClick={() => setShowSold(v => !v)}>Show sold</Chip>
      </Row>
      <Count n={visible.length} noun="listing" />
      {visible.length ? (
        <ul className="grid gap-3" aria-label="Listings">
          {visible.filter((l, i) => i < more.limit || l.id === openId).map(l => <ListingCard key={l.id} listing={l} onOpen={open} />)}
        </ul>
      ) : <p className="py-4 text-center text-[15px] text-ink-soft">No listings match. Try another category.</p>}
      <MoreButton more={more} noun="listings" />
      <ListingSheet open={!!openId} listing={LISTINGS.find(l => l.id === (openId ?? lastId)) ?? null} onClose={() => setOpenId(null)} />
    </div>
  );
}

function People() {
  const cat = useCatalog(), L = labelMaps(cat.data), res = useAsync(() => api.matches(), []);
  const n = res.data?.matches.length ?? 0, more = useMore(n);
  if (res.error instanceof ApiError && res.error.status === 401) {
    return <div className="glass grid justify-items-center gap-3 rounded-xl2 p-6 text-center text-ink-soft"><p>Sign in to meet people.</p><a href="/onboarding" className="btn-primary">Get started</a></div>;
  }
  if (res.loading) return <Skeleton />;
  if (res.error) return <ErrorBox error={res.error} retry={res.reload} />;
  if (!res.data) return null;
  return (
    <div className="grid min-w-0 gap-5">
      <section className="grid gap-3">
        <div><h3 className="text-[17px] font-semibold text-ink">Small groups</h3><p className="text-sm text-ink-soft">Low-pressure: a few people, one shared thing.</p></div>
        {res.data.pods.existing.map(p => <PodCard key={p.id} pod={p} campusLabel={L.campus} />)}
        {res.data.pods.proposed.map(p => (
          <div key={p.interestId} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl2 border border-dashed border-brand/40 p-4 text-sm">
            <p className="min-w-0 flex-1 text-ink-soft"><b className="font-semibold text-ink">Start a {p.label} group?</b> <span className="tabular-nums">{p.memberIds.length}</span> people you match with are into it too.</p>
            <button type="button" className="btn-secondary border-brand/40 text-brand">Start it</button>
          </div>
        ))}
      </section>
      <section className="grid gap-3">
        <h3 className="text-[17px] font-semibold text-ink">People you might click with</h3>
        {res.data.matches.slice(0, more.limit).map(m => <MatchCard key={m.candidate.userId} m={m} interestLabel={L.interest} campusLabel={L.campus} />)}
        <MoreButton more={more} noun="people" />
      </section>
    </div>
  );
}
