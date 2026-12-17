'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { HeaderActions } from '@/components/shell/HeaderActions';
import { useShell } from '@/components/shell/Shell';
import { ASK_DRAWER_ROOM, ASK_RAIL_ROOM, railPage } from '@/components/shell/AskPanel';
import { PrimaryNav, useRailCollapsed } from '@/components/nav/PrimaryNav';
import { SubHeaderTabs } from '@/components/nav/SubHeaderTabs';
import { DISCOVER_TABS, discoverSubTabOf, pageTitleOf, primaryTabOf } from '@/components/nav/navModel';

/**
 * Page frame (Dec 16, 2026): the one primary navigation (rail on desktop, 5-item dock on phones), a title header and the
 * Discover sub-tabs (Events · Jobs · People · Q&A). Content keeps 9rem + safe area of bottom padding on phones so the dock and
 * the Ask Caravan button never cover it, and more while the Ask Caravan drawer is open. Community (the conversation at /) has
 * no Ask button, sizes itself to the screen and only leaves room for the dock.
 */
export function SocialFrame({ children }: { children: React.ReactNode }) {
  const path = usePathname() || '/', shell = useShell(), collapsed = useRailCollapsed();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const primary = primaryTabOf(path);
  const rail = !mounted ? 'lg:pl-[240px]' : collapsed ? 'lg:pl-[72px]' : 'lg:pl-[240px]';
  return (
    <div className={`transition-[padding-left] duration-200 ease-snap motion-reduce:transition-none ${rail} ${railPage(path) ? ASK_RAIL_ROOM : ''}`}>
      {/* First tab stop on every page: jump past the rail and header straight to the page (Dec 16, 2026 audit). */}
      <a href="#content" className="sr-only z-[60] rounded-full bg-white px-4 py-2 text-[15px] font-semibold text-black focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-white">Skip to content</a>
      <PrimaryNav />
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col overflow-x-clip">
        <header className="flex items-center justify-between gap-2 px-4 pb-1 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <p className="inline-flex min-h-11 items-center text-lg font-semibold tracking-display text-ink lg:invisible">{`Caravan · ${pageTitleOf(path)}`}</p>
          <HeaderActions />
        </header>
        <main id="content" tabIndex={-1} className={`flex-1 px-4 focus:outline-none ${primary === 'community' ? 'pb-[calc(5.75rem+env(safe-area-inset-bottom)+var(--kb,0px))] lg:pb-4' : shell.isAskCaravanOpen ? ASK_DRAWER_ROOM : 'pb-[calc(7.5rem+env(safe-area-inset-bottom))] lg:pb-24'}`}>
          {primary === 'discover' && <SubHeaderTabs label="Discover" group="discover" tabs={DISCOVER_TABS} current={discoverSubTabOf(path)} />}
          {children}
        </main>
      </div>
    </div>
  );
}
