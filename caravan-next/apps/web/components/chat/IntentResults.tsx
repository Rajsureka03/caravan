'use client';
import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Hand, MapPin, MessageCircle, UserPlus, Users } from 'lucide-react';
import type { FeedItem } from '@caravan/shared';
import { api, isPreview } from '@/lib/api';
import { labelMaps, useAsync, useCatalog } from '@/lib/hooks';
import { CATEGORY_LABEL, type Category, type Intent } from '@/lib/intent';
import { rankByText, rankGroups, rankListings, rankPeers, type Hit } from '@/lib/match';
import { hubById, type Circle } from '@/lib/samples/hubs';
import type { Listing } from '@/lib/samples/listings';
import type { Peer } from '@/lib/samples/peers';
import { EventCard } from '@/components/EventCard';
import { FeedCard } from '@/components/FeedCard';
import { Skeleton } from '@/components/States';
import { useToast } from '@/components/shell/Toast';
import { tap } from '@/components/motion/primitives';
import { SampleTag } from './GenCards';
import type { ModuleKind } from './ChatModules';

/**
 * Search results for one classified query (Dec 14, 2026 intent engine). Renders exactly the modules the `Intent` asks for,
 * in its order: the primary category first, then secondary ones. Ambiguous queries get a blended view (the top two items of
 * each close category) instead of an empty state. International-student queries lead with connection cards for students in
 * the U.S. and abroad.
 *
 * Where real data hooks in: events and posts already come from the Caravan API (api.events / api.feed, re-ranked by the
 * query text); people, groups and listings come from lib/match.ts rankers over sample data. Swap those rankers' data
 * source for Supabase or Worker results and this component does not change.
 */

const MODULE_OF: Record<Category, ModuleKind> = { events: 'events', feed: 'feed', marketplace: 'market', people: 'people', groups: 'circles' };

export function IntentResults({ intent, uid, onOpen, onAsk }: {
  intent: Intent; uid: string;
  /** Opens the full screen for a category ("See all"). */
  onOpen: (m: ModuleKind) => void;
  /** Runs a follow-up search. */
  onAsk: (q: string) => void;
}) {
  const order: Category[] = [intent.primary_category, ...intent.secondary_categories];
  // Blended view: fewer items per section so three categories still fit one phone screen or so.
  const per = intent.ambiguous ? 2 : 3;
  const loc = intent.location_scope;
  return (
    <div className="grid min-w-0 gap-5" data-intent={intent.primary_category}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-faint">
        <span>{intent.ambiguous ? 'Top matches across' : 'Showing'} {order.map(c => CATEGORY_LABEL[c]).join(', ')}</span>
        <span className="inline-flex items-center gap-1"><MapPin size={13} aria-hidden />{loc.region === 'us' ? 'U.S.' : 'Abroad'} · {loc.place}</span>
      </p>
      {order.map(c => (
        <section key={c} aria-labelledby={`${uid}-${c}`} className="grid min-w-0 gap-3">
          <header className="flex items-center justify-between gap-2">
            <h3 id={`${uid}-${c}`} className="text-[17px] font-semibold tracking-tight text-ink">
              {c === 'people' && intent.is_international_student_query ? 'International students' : CATEGORY_LABEL[c]}
            </h3>
            <button type="button" onClick={() => onOpen(MODULE_OF[c])} className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-[14px] font-medium text-brand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
              See all<span className="sr-only"> {CATEGORY_LABEL[c]}</span><ArrowRight size={15} aria-hidden />
            </button>
          </header>
          {c === 'events' && <ApiEvents q={intent.query} free={intent.extracted_entities.price_max === 0} per={per} />}
          {c === 'feed' && <ApiFeed q={intent.query} per={per} />}
          {c === 'marketplace' && <Grid hits={rankListings(intent).slice(0, per)} empty="No listings match yet." render={h => <ListingHit h={h} />} />}
          {c === 'people' && <Grid hits={rankPeers(intent).slice(0, intent.ambiguous ? 2 : 4)} empty="No students match yet." render={h => <PeerCard h={h} />} />}
          {c === 'groups' && <Grid hits={rankGroups(intent).slice(0, per)} empty="No groups match yet." render={h => <GroupCard h={h} />} />}
        </section>
      ))}
      {intent.suggested_followups.length > 0 && (
        <nav aria-label="Related searches" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px]">
          <span className="text-ink-faint">Try</span>
          {intent.suggested_followups.map(f => (
            <button key={f} type="button" onClick={() => onAsk(f)} className="min-h-11 text-left font-medium text-ink underline decoration-white/30 underline-offset-4 hover:decoration-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{f}</button>
          ))}
        </nav>
      )}
    </div>
  );
}

function Grid<T>({ hits, empty, render }: { hits: Hit<T>[]; empty: string; render: (h: Hit<T>) => ReactNode }) {
  if (!hits.length) return <p className="text-[15px] text-ink-soft">{empty}</p>;
  return <ul className="grid gap-3 sm:grid-cols-2">{hits.map((h, i) => <li key={i} className="min-w-0">{render(h)}</li>)}</ul>;
}

/* ---------- Events and posts: the Caravan API, re-ranked by the query ---------- */

function ApiEvents({ q, free, per }: { q: string; free: boolean; per: number }) {
  const cat = useCatalog(), L = labelMaps(cat.data);
  const res = useAsync(() => api.events(free ? 'free=1' : ''), [free]);
  if (res.loading && !res.data) return <Skeleton />;
  const items = rankByText(q, res.data?.items ?? [], r => `${r.item.title} ${r.item.description ?? ''} ${r.item.venueName ?? ''} ${r.item.topics.join(' ')}`).slice(0, per);
  if (!items.length) return <p className="text-[15px] text-ink-soft">No events in the next few weeks.</p>;
  return <ul className="grid gap-3" aria-label="Events">{items.map(r => <li key={r.item.id}><EventCard r={r as never} topicLabel={L.topic} /></li>)}</ul>;
}

function ApiFeed({ q, per }: { q: string; per: number }) {
  const cat = useCatalog(), L = labelMaps(cat.data);
  const res = useAsync(() => api.feed(''), []);
  if (res.loading && !res.data) return <Skeleton />;
  const items = rankByText(q, res.data?.items ?? [], r => `${(r.item as FeedItem).title} ${(r.item as FeedItem).body ?? ''} ${(r.item as FeedItem).topics.join(' ')}`).slice(0, per);
  if (!items.length) return <p className="text-[15px] text-ink-soft">No posts yet.</p>;
  return <ul className="grid gap-3" aria-label="Posts">{items.map(r => <li key={r.item.id}><FeedCard r={r as never} topicLabel={L.topic} /></li>)}</ul>;
}

/* ---------- Cards ---------- */

const card = 'glass-card glass-card-lift grid h-full min-w-0 content-start gap-3 rounded-xl2 p-4';
const reasonLine = (r: string[]) => r.length ? <p className="text-[13px] font-medium text-ink">{r.slice(0, 3).join(' · ')}</p> : null;

/** Connection card: a student in the U.S. or abroad. Connect sends a request (it is never accepted automatically). */
export function PeerCard({ h }: { h: Hit<Peer> }) {
  const p = h.item, toast = useToast();
  const [sent, setSent] = useState(false);
  const sample = 'This is a sample profile, so nothing is sent.';
  return (
    <article className={card} aria-label={`${p.name}, ${p.university}`}>
      <div className="flex items-start gap-3">
        <span aria-hidden className="glass-pill grid h-11 w-11 shrink-0 place-items-center rounded-full text-[20px]">{p.flag}</span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2"><span className="text-[16px] font-semibold text-ink">{p.name}</span><SampleTag /></p>
          <p className="text-[13px] text-ink-soft [overflow-wrap:anywhere]">{p.university} · {p.major}</p>
        </div>
      </div>
      <p className="flex flex-wrap gap-1.5 text-[12px] font-medium">
        <span className="glass-pill rounded-full px-2.5 py-1 !text-zinc-100">{p.region === 'us' ? 'U.S.' : 'Abroad'} • {p.city}</span>
        <span className="glass-pill rounded-full px-2.5 py-1">From {p.home}</span>
        <span className="glass-pill rounded-full px-2.5 py-1">{p.status}</span>
      </p>
      <p className="text-[13px] text-ink-soft">Speaks {p.languages.join(', ')} · Into {p.interests.slice(0, 2).join(', ')}</p>
      {reasonLine(h.reasons)}
      <div className="mt-auto flex items-center gap-2">
        <motion.button type="button" whileTap={tap} aria-pressed={sent} disabled={sent}
          onClick={() => { setSent(true); toast(`Request sent to ${p.name}. ${isPreview ? sample : 'They’ll see it next time they open Caravan.'}`); }}
          className="btn-tonal h-11 flex-1 px-4">
          {sent ? <><Check size={16} aria-hidden />Requested</> : <><UserPlus size={16} aria-hidden />Connect</>}
        </motion.button>
        <motion.button type="button" whileTap={tap} onClick={() => toast(`You waved at ${p.name}. ${isPreview ? sample : ''}`.trim())} aria-label={`Wave at ${p.name}`} className="btn-secondary h-11 w-11 p-0"><Hand size={17} aria-hidden /></motion.button>
        <motion.button type="button" whileTap={tap} onClick={() => toast(isPreview ? `${p.name}: ${sample} In the full app this opens a chat.` : `Opening a chat with ${p.name}.`)} aria-label={`Message ${p.name}`} className="btn-secondary h-11 w-11 p-0"><MessageCircle size={17} aria-hidden /></motion.button>
      </div>
    </article>
  );
}

function GroupCard({ h }: { h: Hit<Circle> }) {
  const c = h.item, hub = hubById(c.hub), toast = useToast();
  const [joined, setJoined] = useState(false);
  return (
    <article className={card} aria-label={c.name}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-[16px] font-semibold text-ink [overflow-wrap:anywhere]">{c.name}</h4>
          <p className="text-[13px] text-ink-soft">{hub ? `${hub.country === 'United States' ? 'U.S.' : 'Abroad'} • ${hub.city}` : ''} · {c.place}</p>
        </div>
        <SampleTag />
      </div>
      <p className="flex items-center gap-1.5 text-[13px] text-ink-soft"><Users size={14} aria-hidden /><span className="tabular-nums">{c.members + (joined ? 1 : 0)} members</span> · Next: {c.next}</p>
      {reasonLine(h.reasons)}
      <motion.button type="button" whileTap={tap} aria-pressed={joined}
        onClick={() => { setJoined(!joined); toast(joined ? `Left ${c.name}.` : `Joined ${c.name}.${isPreview ? ' This is a sample group, so nothing is sent.' : ''}`); }}
        className="btn-tonal mt-auto h-11 px-4">
        {joined ? <><Check size={16} aria-hidden />Joined</> : 'Join group'}
      </motion.button>
    </article>
  );
}

function ListingHit({ h }: { h: Hit<Listing> }) {
  const l = h.item, toast = useToast();
  return (
    <article className={card} aria-label={l.title}>
      <div className="flex items-start justify-between gap-2">
        <h4 className="min-w-0 text-[16px] font-semibold text-ink [overflow-wrap:anywhere]">{l.title}</h4>
        <span className="glass-pill shrink-0 rounded-full px-2.5 py-0.5 text-[15px] font-semibold tabular-nums !text-zinc-100">{l.price === 0 ? 'Free' : `$${l.price}${l.per ? '/mo' : ''}`}</span>
      </div>
      <p className="text-[13px] text-ink-soft">{l.condition} · {l.area} · {l.seller}</p>
      {reasonLine(h.reasons)}
      <motion.button type="button" whileTap={tap} onClick={() => toast(isPreview ? `${l.seller}: every listing here is a sample, so nothing is sent.` : `Opening a chat with ${l.seller}.`)}
        className="btn-tonal mt-auto h-11 px-4"><MessageCircle size={16} aria-hidden />Message seller</motion.button>
    </article>
  );
}
