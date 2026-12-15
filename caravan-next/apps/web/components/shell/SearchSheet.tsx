'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, MapPin, Newspaper, Search, ShoppingBag, type LucideIcon } from 'lucide-react';
import type { CaravanEvent, FeedItem } from '@caravan/shared';
import { api } from '@/lib/api';
import { PLACES, PLACE_KIND_ONE } from '@/lib/samples/places';
import { LISTINGS, LISTING_CATEGORY_LABEL } from '@/lib/samples/listings';
import { GlassSheet } from '@/components/glass/GlassSheet';

interface Hit { key: string; title: string; meta: string; href: string; text: string }
type Group = { id: string; label: string; icon: LucideIcon; hits: Hit[] };

const norm = (s: string) => ' ' + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
const words = (q: string) => [...new Set(norm(q).trim().split(' ').filter(w => w.length > 1))].slice(0, 6);
/** Every typed word must start a word somewhere in the item; title hits rank first. */
function search(list: Hit[], q: string) {
  const ws = words(q); if (!ws.length) return [];
  return list.map(h => {
    const t = norm(h.title), all = norm(`${h.title} ${h.meta} ${h.text}`);
    if (!ws.every(w => all.includes(' ' + w))) return null;
    return { h, s: ws.filter(w => t.includes(' ' + w)).length };
  }).filter((x): x is { h: Hit; s: number } => !!x).sort((a, b) => b.s - a.s).slice(0, 5).map(x => x.h);
}

/** Global search across Discover, Market, the feed and events. Feed and events load once when search first opens. */
export function SearchSheet({ open, initial, onClose }: { open: boolean; initial?: string; onClose: () => void }) {
  const [q, setQ] = useState(''), [remote, setRemote] = useState<{ feed: FeedItem[]; events: CaravanEvent[] } | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => { if (open) setQ(initial ?? ''); }, [open, initial]);
  useEffect(() => {
    if (!open || remote) return;
    let live = true; setErr(false);
    Promise.all([api.feed(''), api.events('')])
      .then(([f, e]) => { if (live) setRemote({ feed: f.items.map(r => r.item), events: e.items.map(r => r.item) }); })
      .catch(() => { if (live) setErr(true); });
    return () => { live = false; };
  }, [open, remote]);

  const groups = useMemo<Group[]>(() => {
    if (q.trim().length < 2) return [];
    const places: Hit[] = PLACES.map(p => ({ key: p.id, title: p.name, meta: `${PLACE_KIND_ONE[p.kind]} · ${p.area}`, href: `/chat/?place=${p.id}#discover`, text: `${p.blurb} ${p.transit} ${p.tags.join(' ')}` }));
    const listings: Hit[] = LISTINGS.map(l => ({ key: l.id, title: l.title, meta: `${l.price === 0 ? 'Free' : `$${l.price}${l.per ? '/mo' : ''}`} · ${LISTING_CATEGORY_LABEL[l.category]} · Sample`, href: `/chat/?m_item=${l.id}#market`, text: `${l.description} ${l.area} ${l.category}` }));
    const feed: Hit[] = (remote?.feed ?? []).map(f => ({ key: f.id, title: f.title, meta: f.authorName ?? f.sourceName ?? 'Caravan', href: `/chat/?f_item=${f.id}#feed`, text: `${f.body ?? ''} ${f.topics.join(' ')}` }));
    const events: Hit[] = (remote?.events ?? []).map(e => ({ key: e.id, title: e.title, meta: new Date(e.startsAt).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + (e.venueName ? ` · ${e.venueName}` : ''), href: `/chat/?e_item=${e.id}#events`, text: `${e.description ?? ''} ${e.topics.join(' ')}` }));
    return ([
      { id: 'places', label: 'Places', icon: MapPin, hits: search(places, q) },
      { id: 'events', label: 'Events', icon: CalendarDays, hits: search(events, q) },
      { id: 'feed', label: 'Feed', icon: Newspaper, hits: search(feed, q) },
      { id: 'market', label: 'Market', icon: ShoppingBag, hits: search(listings, q) },
    ] satisfies Group[]).filter(g => g.hits.length);
  }, [q, remote]);
  const total = groups.reduce((n, g) => n + g.hits.length, 0);

  return (
    <GlassSheet open={open} onClose={onClose} title="Search Caravan" initialFocus="#search-q">
      <div role="search" className="sticky top-0 z-10 -mx-5 bg-white/[0.18] px-5 pb-3 pt-1 backdrop-blur-xl">
        <label htmlFor="search-q" className="sr-only">Search places, events, posts and listings</label>
        <div className="relative">
          <Search size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input id="search-q" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Places, events, posts, listings" autoComplete="off" enterKeyHint="search" maxLength={120}
            className="field h-12 w-full rounded-full pl-11 pr-4 text-base md:text-[15px]" />
        </div>
      </div>
      <div aria-live="polite" className="grid gap-5">
        {q.trim().length < 2 ? <p className="text-[15px] text-ink-soft">Try “halal”, “MARTA”, “desk” or “housing”.</p>
          : !total ? <p className="text-[15px] text-ink-soft">Nothing matches “{q.trim()}”. Try a shorter word{err ? ', or check your connection: posts and events didn’t load' : ''}.</p>
          : <p className="sr-only">{total} results</p>}
        {groups.map(g => (
          <section key={g.id} aria-labelledby={`sg-${g.id}`}>
            <h3 id={`sg-${g.id}`} className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-ink-soft"><g.icon size={16} aria-hidden />{g.label}</h3>
            <ul className="grid gap-2">
              {g.hits.map(h => (
                <li key={h.key}>
                  <Link href={h.href} onClick={onClose} className="glass glass-hover grid min-h-14 gap-0.5 rounded-2xl px-4 py-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                    <span className="truncate text-[15px] font-semibold text-ink">{h.title}</span>
                    <span className="truncate text-[13px] text-ink-faint">{h.meta}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </GlassSheet>
  );
}
