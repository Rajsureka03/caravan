'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowUp, House, ShieldAlert, X } from 'lucide-react';
import { useWorkspace, workspace } from '@/lib/workspace';
import { intentLabel, routeQuery, searchWords, type PrimaryIntent } from '@/lib/router';
import { findSensitive } from '@/lib/sensitive';
import { archive } from '@/lib/archive';
import { tap } from '@/components/motion/primitives';
import { AskSection } from '@/components/sections/AskSection';
import { MapLayout } from '@/components/map/MapLayout';
import { EventsPage } from '@/components/features/EventsPage';
import { MarketPage } from '@/components/features/MarketPage';
import { BuyFlow, SellFlow } from '@/components/chat/IntentFlows';
import { PeopleFeed } from './PeopleFeed';
import { HubView } from './HubView';
import { HistoryView } from './HistoryView';
import { DiscoverView } from './DiscoverView';
import { Welcome } from './Welcome';
import { AgentCards } from '@/components/search/AgentCards';
import { useFlag } from '@/lib/flags';

/** Old /chat#section links (Dec 14 migration) open the matching view. Ask-only sections are answered by Ask itself. */
const HASH_INTENT: Record<string, PrimaryIntent> = { events: 'events', market: 'market', people: 'people', connect: 'people', feed: 'discover', discover: 'ask', places: 'ask', ask: 'ask', checklist: 'ask', saved: 'history' };

/**
 * The /chat workspace (Dec 15, 2026, "unified prompt-driven experience"). One prompt bar replaces the tab row. The exact
 * text typed is routed (lib/router.ts) and passed to the view that answers it. No tabs: each view's layout says what it is,
 * the box empties after anything but an item search (the prompt is repeated above the results), and Home returns to the
 * prompt bar alone. The Primary Hub for International Students (physical items only) opens when items are searched for. No Archive and no Feed tab: the member's own
 * past opens when a prompt asks for it (My history), member posts appear in Discover.
 */
export function Workspace() {
  const ws = useWorkspace(), router = useRouter(), path = usePathname();
  // Old links: /chat#events and the like, or /chat?q=… from elsewhere.
  useEffect(() => {
    const h = decodeURIComponent(location.hash.slice(1)), q = new URLSearchParams(location.search).get('q');
    if (h && HASH_INTENT[h]) { if (HASH_INTENT[h] !== 'ask') history.replaceState(null, '', location.pathname); workspace.setIntent(HASH_INTENT[h]!, { keepChat: true }); }
    else if (q && !ws.seq) workspace.submit(q);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A new view starts from a clean address (Events keeps its filters in ?q=&when=; they belong to the view that set them).
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (location.search) router.replace(path || '/chat/', { scroll: false }); }, [ws.intent]); // eslint-disable-line react-hooks/exhaustive-deps

  const { query, route, intent } = ws, words = searchWords(query).join(' ');
  const cards = useFlag('actionCards') && !!query;   // Search action cards (Dec 18, 2026): beside the results, never blocking them
  const viewKey = intent === 'ask' ? 'ask' : `${intent}-${ws.seq}`;
  // Home (Dec 15, 2026, Raj): the prompt bar and a welcome line, nothing else. The Hub's items show only when searched for.
  if (!query && intent === 'physical_hub') return (
    <div className="mx-auto grid min-h-[calc(100dvh-11rem)] w-full max-w-2xl content-center gap-2 pt-2">
      <Welcome />
      <PromptBar />
    </div>
  );
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-4 pt-2">
      <PromptBar />
      {query && <ResultsFor />}
      <div className={cards ? 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start' : 'contents'}>
      {cards && <div className="min-w-0 lg:order-2"><AgentCards query={query} /></div>}
      <div key={viewKey} className="min-w-0">
        {intent === 'physical_hub' && <HubView query={query} />}
        {intent === 'people' && <section aria-label="People" className="grid gap-3"><h1 className="text-[26px] font-semibold tracking-display text-ink">People</h1><PeopleFeed query={query} /></section>}
        {intent === 'events' && <EventsPage initialQuery={words} bare />}
        {intent === 'market' && <MarketView />}
        {intent === 'history' && <HistoryView query={query} />}
        {intent === 'discover' && <DiscoverView lowConfidence={route.confidence === 'low' && !ws.overridden} share={route.legacy?.kind === 'feed' && route.legacy.mode === 'share'} />}
        {intent === 'ask' && <>
          {/* Each written answer ends with the disclaimer (UniversalResults DISCLAIMER); Caravan's own guides carry theirs. */}
          <MapLayout><AskSection withMap bar={false} /></MapLayout>
        </>}
      </div>
      </div>
    </div>
  );
}

/** Market answers: sell → the listing flow seeded with the prompt; buy → the shopping flow; anything else → all listings. */
function MarketView() {
  const { route, query } = useWorkspace();
  const a = route.primaryIntent === 'market' ? route.marketAction : 'browse';
  const service = /\b(tutor|tutoring|service|services|lessons|moving help|airport pickup|cleaning|information|info)\b/i.test(query);
  return (
    <section aria-labelledby="mkt-h" className="grid gap-4">
      <div className="grid gap-1">
        <h1 id="mkt-h" className="text-[26px] font-semibold tracking-display text-ink">{a === 'sell' ? 'Sell or offer something' : a === 'buy' ? 'Buy something' : a === 'rent' ? 'Rooms and subleases' : a === 'trade' ? 'Trade with members' : 'Market'}</h1>
        {service && <p className="text-[15px] text-ink-soft">{a === 'sell' ? 'Offering services and information isn’t open on Caravan yet, so there’s nothing to publish. To pass on a physical item, type “sell” and what it is, like “sell my desk”.' : 'Services and information aren’t listed on Caravan yet. For now the Market has items and rooms from members.'}</p>}
      </div>
      {a === 'sell' && service ? null : a === 'sell' ? <SellFlow item={route.item ?? ''} />
        : a === 'buy' ? <BuyFlow item={route.item ?? ''} />
        : <MarketPage bare initialQuery={a === 'rent' || a === 'trade' || service ? '' : searchWords(query).join(' ')} />}
    </section>
  );
}

/**
 * What is showing and what for, with one tap home. Not tabs (Dec 15, 2026 spec "zero visible tabs"): the search box is the
 * only way to change view. The search box is emptied after anything but an item search, so the prompt is repeated here.
 */
function ResultsFor() {
  const { intent, route, query } = useWorkspace();
  const what = intent === 'market' && route.marketAction && route.marketAction !== 'browse'
    ? { buy: 'Buying', sell: 'Selling', rent: 'Rooms and subleases', trade: 'Trading', browse: 'Market' }[route.marketAction] : intentLabel(intent);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <p className="min-w-0 text-[14px] text-ink-soft [overflow-wrap:anywhere]" aria-live="polite">
        <span className="font-medium text-ink">{what}</span> for “{query}”{route.confidence === 'low' ? '. Not sure what you meant, so here’s a mix.' : ''}
      </p>
      <button type="button" onClick={() => workspace.home()} className="btn-secondary h-11 shrink-0 gap-1.5 px-3.5"><House size={16} aria-hidden />Home</button>
    </div>
  );
}

/** The one prompt bar. Keeps the submitted text so it can be edited and sent again; Escape clears it and goes home. */
function PromptBar() {
  const { query, seq, route } = useWorkspace();
  const [draft, setDraft] = useState(route.clearInput ? '' : query), [warn, setWarn] = useState<string | null>(null);
  // Item searches keep their text (it is the Hub's filter); every other prompt empties the box, ready for the next one.
  useEffect(() => { setDraft(route.clearInput ? '' : query); }, [query, seq, route.clearInput]);
  const send = () => {
    const q = draft.trim(); if (!q) { workspace.home(); return; }
    const bad = findSensitive(q); if (bad) { setWarn(bad); return; }
    setWarn(null);
    // Asking for your history isn't itself history.
    if (routeQuery(q).primaryIntent !== 'history') try { archive.addSearch(q); } catch { /* not saved */ }
    workspace.submit(q);
  };
  return (
    <form role="search" onSubmit={e => { e.preventDefault(); send(); }} className="grid gap-2">
      {warn && (
        <p role="alert" className="flex items-start gap-2 rounded-2xl border border-warm/25 bg-warm-soft px-3 py-2 text-sm text-warm">
          <ShieldAlert size={18} aria-hidden className="mt-0.5 shrink-0" />
          <span>That looks like {warn}. Caravan never needs it. Remove it and try again.</span>
        </p>
      )}
      <div className="glass-input flex min-w-0 items-center gap-1.5 rounded-[28px] p-1.5">
        <label htmlFor="cv-q" className="sr-only">Ask Caravan</label>
        <input id="cv-q" value={draft} maxLength={400} autoComplete="off" enterKeyHint="search"
          placeholder="Find items, people, events, or ask…"
          onChange={e => { setDraft(e.target.value); if (warn) setWarn(null); }}
          onKeyDown={e => { if (e.key === 'Escape' && draft) { e.preventDefault(); setDraft(''); workspace.home(); } }}
          className="h-11 min-w-0 flex-1 rounded-3xl bg-transparent px-4 text-base text-ink placeholder:text-ink-faint focus:outline-none" />
        {draft && <button type="button" aria-label="Clear and go home" onClick={() => { setDraft(''); workspace.home(); }} className="btn-icon"><X size={18} aria-hidden /></button>}
        <motion.button type="submit" whileTap={tap} aria-label="Search" disabled={!draft.trim()}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-on-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.22)] transition-colors duration-150 hover:bg-brand-hover disabled:bg-paper-line disabled:text-ink-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          <ArrowUp size={20} aria-hidden />
        </motion.button>
      </div>
    </form>
  );
}
