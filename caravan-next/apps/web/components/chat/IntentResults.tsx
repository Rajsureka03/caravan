'use client';
import { ArrowRight, MapPin } from 'lucide-react';
import type { FeedItem } from '@caravan/shared';
import { api, ApiError } from '@/lib/api';
import { labelMaps, useAsync, useCatalog } from '@/lib/hooks';
import { CATEGORY_LABEL, type Category, type Intent } from '@/lib/intent';
import { rankByText } from '@/lib/match';
import { EventCard } from '@/components/EventCard';
import { FeedCard } from '@/components/FeedCard';
import { MatchCard } from '@/components/MatchCard';
import { PodCard } from '@/components/PodCard';
import { Skeleton } from '@/components/States';
import type { ModuleKind } from './ChatModules';

/**
 * Search results for one classified query (Dec 14, 2026 intent engine). Renders exactly the modules the `Intent` asks for,
 * in its order: the primary category first, then secondary ones. Ambiguous queries get a blended view (the top two items of
 * each close category) instead of an empty state. International-student queries lead with connection cards for students in
 * the U.S. and abroad.
 *
 * Every section reads the Caravan API, re-ranked by the query text: events (api.events), posts (api.feed), people and
 * small groups (api.matches). There is no listings API yet, so Marketplace says so in one line instead of showing cards.
 */

const MODULE_OF: Record<Category, ModuleKind> = { events: 'events', feed: 'feed', marketplace: 'market', people: 'people', groups: 'people' };

export function IntentResults({ intent, uid, onOpen, onAsk }: {
  intent: Intent; uid: string;
  /** Opens the full screen for a category ("See all"). */
  onOpen: (m: ModuleKind) => void;
  /** Runs a follow-up search. */
  onAsk: (q: string) => void;
}) {
  // Marketplace has no data source yet: it answers in one line when it was asked for, and is left out of blends.
  const order: Category[] = [intent.primary_category, ...intent.secondary_categories.filter(c => c !== 'marketplace')];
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
            {c !== 'marketplace' && <button type="button" onClick={() => onOpen(MODULE_OF[c])} className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-[14px] font-medium text-brand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
              See all<span className="sr-only"> {CATEGORY_LABEL[c]}</span><ArrowRight size={15} aria-hidden />
            </button>}
          </header>
          {c === 'events' && <ApiEvents q={intent.query} free={intent.extracted_entities.price_max === 0} per={per} />}
          {c === 'feed' && <ApiFeed q={intent.query} per={per} />}
          {c === 'marketplace' && <p className="text-[15px] text-ink-soft">No listings yet.</p>}
          {c === 'people' && <ApiPeople q={intent.query} per={intent.ambiguous ? 2 : 4} />}
          {c === 'groups' && <ApiGroups q={intent.query} per={per} />}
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

/* ---------- The Caravan API, re-ranked by the query ---------- */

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

/** People and small groups share one request: api.matches() (the People screen's source). Signed out: a sign-in line. */
function useMatches() { return useAsync(() => api.matches(), []); }
const signedOut = (e: unknown) => e instanceof ApiError && e.status === 401;

function ApiPeople({ q, per }: { q: string; per: number }) {
  const cat = useCatalog(), L = labelMaps(cat.data), res = useMatches();
  if (res.loading && !res.data) return <Skeleton />;
  if (signedOut(res.error)) return <p className="text-[15px] text-ink-soft">Sign in to see people you might click with.</p>;
  const items = rankByText(q, res.data?.matches ?? [], m => `${m.candidate.displayName} ${m.candidate.languages.join(' ')} ${m.shared.interests.map(L.interest).join(' ')} ${m.reasons.join(' ')}`).slice(0, per);
  if (!items.length) return <p className="text-[15px] text-ink-soft">No matches yet.</p>;
  return <ul className="grid gap-3 sm:grid-cols-2" aria-label="People">{items.map(m => <li key={m.candidate.userId} className="min-w-0"><MatchCard m={m} interestLabel={L.interest} campusLabel={L.campus} /></li>)}</ul>;
}

function ApiGroups({ q, per }: { q: string; per: number }) {
  const cat = useCatalog(), L = labelMaps(cat.data), res = useMatches();
  if (res.loading && !res.data) return <Skeleton />;
  if (signedOut(res.error)) return <p className="text-[15px] text-ink-soft">Sign in to see small groups near you.</p>;
  const items = rankByText(q, res.data?.pods.existing ?? [], p => `${p.name} ${p.anchorInterest ? L.interest(p.anchorInterest) : ''}`).slice(0, per);
  if (!items.length) return <p className="text-[15px] text-ink-soft">No groups yet.</p>;
  return <ul className="grid gap-3" aria-label="Groups">{items.map(p => <li key={p.id} className="min-w-0"><PodCard pod={p} campusLabel={L.campus} /></li>)}</ul>;
}
