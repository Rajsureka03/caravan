'use client';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Archive } from 'lucide-react';
import { VIEWS, useWorkspace, workspace, type View } from '@/lib/workspace';
import { apple } from '@/components/motion/primitives';
import { AskSection } from '@/components/sections/AskSection';
import { MapLayout } from '@/components/map/MapLayout';
import { PeoplePage } from '@/components/features/PeoplePage';
import { EventsPage } from '@/components/features/EventsPage';
import { DiscoverPage } from '@/components/features/DiscoverPage';
import { MarketPage } from '@/components/features/MarketPage';
import { FeedPage } from '@/components/features/FeedPage';
import { ArchiveView } from './ArchiveView';

/**
 * The /chat workspace (Dec 15, 2026, Raj's spec). A pill row switches what fills the main area; only the active view is
 * mounted (keyed), so leaving People unmounts its results, filters and selection. Archive replaces the whole workspace.
 * Ask keeps the map split drawer; every other view has no map (workspace.setView hides and clears it).
 */
export function Workspace() {
  const { view } = useWorkspace();
  return (
    <div className="grid gap-3">
      <WorkspaceTabs />
      <div key={view} className="min-w-0">
        {view === 'ask' && <MapLayout><AskSection withMap /></MapLayout>}
        {view === 'people' && <PeoplePage />}
        {view === 'events' && <EventsPage />}
        {view === 'discover' && <DiscoverPage />}
        {view === 'market' && <MarketPage />}
        {view === 'feed' && <FeedPage />}
        {view === 'archive' && <ArchiveView />}
      </div>
    </div>
  );
}

/** One row of pills. Phones: the row scrolls sideways. Switching also drops the old view's URL filters (?q=, ?when=). */
export function WorkspaceTabs() {
  const { view } = useWorkspace(), router = useRouter();
  const go = (v: View) => {
    if (v === view) return;
    workspace.setView(v);
    if (location.search) router.replace('/chat/', { scroll: false });
    window.scrollTo({ top: 0 });
  };
  return (
    <nav aria-label="Workspace" className="-mx-4 min-w-0">
      <ul className="flex min-w-0 gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {VIEWS.map(v => {
          const on = v.id === view;
          return (
            <li key={v.id} className={`relative shrink-0 ${v.id === 'archive' ? 'ml-auto pl-2' : ''}`}>
              {on && <motion.span layoutId="ws-on" transition={apple} aria-hidden className="absolute inset-0 rounded-full glass-pill [background-color:var(--gp-fill-on)] [border-color:var(--gp-edge-on)]" />}
              <button type="button" onClick={() => go(v.id)} aria-current={on ? 'page' : undefined}
                className={`relative inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${on ? 'text-zinc-100' : 'text-ink-soft hover:text-ink'} ${v.id === 'archive' && !on ? 'glass-chip' : ''}`}>
                {v.id === 'archive' && <Archive size={16} aria-hidden />}{v.label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
