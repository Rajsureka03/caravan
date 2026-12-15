'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarDays, CheckSquare, Compass, Map as MapIcon, Newspaper, Search, ShoppingBag, Users, type LucideIcon,
} from 'lucide-react';
import { useAsync } from '@/lib/hooks';
import Link from 'next/link';
import { listEvents } from '@/lib/search';
import { EventHitCard } from '@/components/search/UniversalResults';
import { EventActions, useRegistrations } from '@/components/features/EventsPage';
import { FeedPage } from '@/components/features/FeedPage';
import { MarketPage } from '@/components/features/MarketPage';
import { PeoplePage } from '@/components/features/PeoplePage';
import { PLACES, PLACE_KIND_LABEL, PLACE_TAG_LABEL, type PlaceKind, type PlaceTag } from '@/lib/samples/places';
import { CampusMap } from '@/components/discover/CampusMap';
import { PlaceCard } from '@/components/discover/PlaceCard';
import { ArrivalChecklist } from '@/components/discover/ArrivalChecklist';
import { Chip } from '@/components/Chip';
import { ErrorBox, Skeleton } from '@/components/States';
import { apple, tap } from '@/components/motion/primitives';

/**
 * Every Caravan screen as an Ask Caravan answer (Dec 14, 2026, Raj: "everything inside the AI chat, less scrolling").
 * Each block keeps its screen's full content and filters, but opens short: the first few items, with "Show all" in place.
 * Filters live in the answer (local state), so two answers never fight over the URL. Old links seed the first answer.
 */
export type ModuleKind = 'places' | 'feed' | 'events' | 'market' | 'people' | 'checklist';

export const MODULES: { kind: ModuleKind; label: string; icon: LucideIcon; intro: string }[] = [
  { kind: 'places', label: 'Places near campus', icon: Compass, intro: 'Neighborhoods, transit and campus resources near Georgia Tech.' },
  { kind: 'events', label: 'Events near me', icon: CalendarDays, intro: 'Upcoming events from campus calendars, Eventbrite, Meetup and Luma.' },
  { kind: 'feed', label: 'My feed', icon: Newspaper, intro: 'Posts from Caravan members.' },
  { kind: 'market', label: 'Marketplace', icon: ShoppingBag, intro: 'Furniture, kitchen basics, bikes and rooms from students moving in and out.' },
  { kind: 'people', label: 'People & groups', icon: Users, intro: 'Caravan members who chose to be shown to other members.' },
  { kind: 'checklist', label: 'Arrival checklist', icon: CheckSquare, intro: 'Ticks stay on this device.' },
];
export const moduleByKind = (k: ModuleKind) => MODULES.find(m => m.kind === k)!;

/** Old screen addresses (#events, #market …) and their section names map to answers. #hubs and #circles (removed with
    their sample data) open People & groups, the real groups screen, so old links never dead-end. */
export const HASH_MODULE: Record<string, ModuleKind> = {
  discover: 'places', places: 'places', arrival: 'checklist', feed: 'feed', events: 'events', market: 'market', people: 'people', hubs: 'people', circles: 'people',
};

const norm = (s: string) => ' ' + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
const KEYS: [ModuleKind, string[]][] = [
  ['checklist', ['checklist', 'first week', 'errands']],
  ['market', ['marketplace', 'market', 'buy', 'sell', 'selling', 'for sale', 'furniture', 'desk', 'bike', 'listing', 'listings', 'textbook', 'monitor', 'fridge']],
  ['events', ['events', 'event', 'meetup', 'meetups', 'happening', 'this weekend', 'tonight', 'workshop', 'things to do', 'what s on']],
  ['feed', ['feed', 'posts', 'my feed']],
  ['places', ['places', 'discover', 'transit', 'marta', 'station', 'study spot', 'study spots', 'library', 'groceries', 'grocery', 'halal', 'vegetarian', 'pharmacy', 'food near', 'map']],
  ['people', ['small groups', 'groups', 'matches', 'click with', 'people and groups', 'circles', 'circle', 'my circles', 'hubs', 'live hubs']],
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
  return { limit: all ? Infinity : first, all, first, toggle: () => setAll(a => !a), extra: Math.max(0, n - first) };
}
function MoreButton({ more, noun }: { more: ReturnType<typeof useMore>; noun: string }) {
  if (!more.extra) return null;
  return (
    <motion.button type="button" whileTap={tap} onClick={more.toggle} aria-expanded={more.all}
      className="btn-secondary h-11 w-full justify-center font-medium">
      {more.all ? 'Show fewer' : `Show all ${more.extra + more.first} ${noun}`}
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

export function ModuleBlock({ kind, uid, seed }: { kind: ModuleKind; uid: string; seed: boolean }) {
  switch (kind) {
    case 'places': return <Places uid={uid} seed={seed} />;
    case 'feed': return <Feed />;
    case 'events': return <Events seed={seed} />;
    case 'market': return <Market />;
    case 'people': return <People />;
    case 'checklist': return <ArrivalChecklist anchor={`arrival-${uid}`} />;
  }
}

const KINDS = Object.keys(PLACE_KIND_LABEL) as PlaceKind[];
const TAGS: PlaceTag[] = ['budget', 'near_transit', 'late', 'quiet', 'vegetarian', 'halal', 'groceries', 'shared_housing'];

/** `first`: how many places show before "Show all" (the Discover page shows them all). */
/** `preset` + `controls={false}`: Ask Caravan's tailored answer (the places the question asked for, no filter rows). */
export function Places({ uid, seed, first: shownFirst = 3, preset, controls = true }: { uid: string; seed: boolean; first?: number; preset?: { place?: PlaceKind; tags: PlaceTag[] }; controls?: boolean }) {
  const sp = useSearchParams() ?? new URLSearchParams();
  const first = seed ? sp : new URLSearchParams();
  const [kind, setKind] = useState<PlaceKind | 'all'>(preset ? preset.place ?? 'all' : KINDS.includes(first.get('kind') as PlaceKind) ? first.get('kind') as PlaceKind : 'all');
  const [tags, setTags] = useState<PlaceTag[]>(() => preset ? (PLACES.some(p => (!preset.place || p.kind === preset.place) && preset.tags.every(t => p.tags.includes(t))) ? preset.tags : []) : (first.get('tags')?.split(',').filter(t => TAGS.includes(t as PlaceTag)) ?? []) as PlaceTag[]);
  const [q, setQ] = useState(first.get('q') ?? '');
  const [selected, setSelected] = useState<string | null>(first.get('place')), [hovered, setHovered] = useState<string | null>(null);
  const [map, setMap] = useState(false);
  const cards = useRef(new Map<string, HTMLLIElement>()), mapBox = useRef<HTMLDivElement>(null);
  const words = norm(q).trim().split(' ').filter(w => w.length > 1);
  const visible = PLACES.filter(p => (kind === 'all' || p.kind === kind) && tags.every(t => p.tags.includes(t)) &&
    words.every(w => norm(`${p.name} ${p.area} ${p.blurb} ${p.transit} ${p.tags.map(t => PLACE_TAG_LABEL[t]).join(' ')}`).includes(' ' + w)));
  const more = useMore(visible.length, shownFirst);
  // A linked place (from search or Saved) is always shown, even past the first three.
  const shown = visible.filter((p, i) => i < more.limit || p.id === selected);
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const showCard = (id: string) => { if (!more.all && visible.findIndex(p => p.id === id) >= shownFirst) more.toggle(); requestAnimationFrame(() => { const el = cards.current.get(id); el?.scrollIntoView({ block: 'center', behavior: reduce() as ScrollBehavior }); el?.focus({ preventScroll: true }); }); };
  const showOnMap = (id: string) => { setSelected(id); setMap(true); requestAnimationFrame(() => mapBox.current?.scrollIntoView({ block: 'center', behavior: reduce() as ScrollBehavior })); };
  useEffect(() => { if (seed && selected) requestAnimationFrame(() => showCard(selected)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const filtered = kind !== 'all' || tags.length > 0 || words.length > 0;
  return (
    <div className="grid min-w-0 gap-3">
      {controls && <>
      <SearchBox value={q} onChange={setQ} label="Search places" placeholder="Search places, like “halal” or “MARTA”" />
      <Row label="Kind of place">
        <Chip on={kind === 'all'} onClick={() => setKind('all')}>All <span className="tabular-nums">{PLACES.length}</span></Chip>
        {KINDS.map(k => <Chip key={k} on={kind === k} onClick={() => setKind(kind === k ? 'all' : k)}>{PLACE_KIND_LABEL[k]} <span className="tabular-nums">{PLACES.filter(p => p.kind === k).length}</span></Chip>)}
      </Row>
      <Row label="Good for" secondary active={tags.length > 0}>{TAGS.map(t => <Chip key={t} on={tags.includes(t)} onClick={() => setTags(tags.includes(t) ? tags.filter(x => x !== t) : [...tags, t])}>{PLACE_TAG_LABEL[t]}</Chip>)}</Row>
      </>}
      <div className="flex items-center justify-between gap-2">
        <Count n={visible.length} noun="place" />
        <div className="flex gap-1">
          {controls && filtered && <button type="button" onClick={() => { setKind('all'); setTags([]); setQ(''); }} className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-brand hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Clear</button>}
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

/** Events: the next upcoming events from Caravan's event sources, near the member's school when signed in. */
function Events({ seed }: { seed: boolean }) {
  const sp = useSearchParams() ?? new URLSearchParams();
  const first = seed ? (sp.get('e_q') ?? '') : '';
  const [q, setQ] = useState(first), [free, setFree] = useState(seed && sp.get('e_free') === '1');
  const [typed, setTyped] = useState(first);
  useEffect(() => { const t = window.setTimeout(() => setQ(typed.trim()), 300); return () => clearTimeout(t); }, [typed]);
  const res = useAsync(() => listEvents(q, free), [q, free]);
  const items = res.data?.exact ?? [], more = useMore(items.length), reg = useRegistrations();
  return (
    <div className="grid min-w-0 gap-3">
      <SearchBox value={typed} onChange={setTyped} label="Search events" placeholder="Search events, like “career fair” or “Diwali”" />
      <Row label="Event filters"><Chip on={free} onClick={() => setFree(f => !f)}>Free</Chip></Row>
      {res.loading && !res.data ? <Skeleton /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : (
        <>
          {res.data?.filters.length ? <p className="text-[13px] text-ink-faint">{res.data.filters.join(' · ')}</p> : null}
          <ul className="grid gap-3" aria-label="Events">{items.slice(0, more.limit).map(e => <li key={e.id}><EventHitCard e={e} actions={<EventActions e={e} reg={reg} />} /></li>)}</ul>
          {!items.length && <p className="py-4 text-center text-[15px] text-ink-soft">No upcoming events match.</p>}
          <MoreButton more={more} noun="events" />
        </>
      )}
    </div>
  );
}

/** Feed, Marketplace and People answers are the real pages in a short form, with the way to the full page. */
const Open = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="btn-secondary h-11 w-full justify-center font-medium">{children}</Link>
);
function Feed() { return <FeedPage compact />; }
function Market() { return <MarketPage compact />; }
function People() { return <PeoplePage compact />; }
