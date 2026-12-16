'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { HeaderActions } from '@/components/shell/HeaderActions';
import { useShell } from '@/components/shell/Shell';
import { useLg } from '@/components/shell/AskPanel';
import { PrimaryNav, useRailCollapsed } from '@/components/nav/PrimaryNav';
import { SubHeaderTabs } from '@/components/nav/SubHeaderTabs';
import { DISCOVER_TABS, OPTIONS_TABS, discoverSubTabOf, optionsSubTabOf, pageTitleOf, primaryTabOf } from '@/components/nav/navModel';

/**
 * Page frame (Dec 16, 2026): the one primary navigation (rail on desktop, 4-item dock on phones), a title header, the
 * sub-tabs for Discover (Events · Jobs) and Options (People · Questions · Chat), and room for a docked Ask Caravan panel.
 * Content keeps 9rem + safe area of bottom padding on phones so the dock and the Ask Caravan button never cover it.
 */
export function SocialFrame({ children }: { children: React.ReactNode }) {
  const path = usePathname() || '/', shell = useShell(), lg = useLg(), collapsed = useRailCollapsed();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const primary = primaryTabOf(path);
  const docked = lg && shell.panel?.kind === 'ask';
  const rail = !mounted ? 'lg:pl-[240px]' : collapsed ? 'lg:pl-[72px]' : 'lg:pl-[240px]';
  return (
    <div className={`transition-[padding] duration-200 ease-snap motion-reduce:transition-none ${rail} ${docked ? 'lg:pr-[440px]' : ''}`}>
      <PrimaryNav />
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col overflow-x-clip">
        <header className="flex items-center justify-between gap-2 px-4 pb-1 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <p className="inline-flex min-h-11 items-center text-lg font-semibold tracking-display text-ink lg:invisible">{`Caravan · ${pageTitleOf(path)}`}</p>
          <HeaderActions />
        </header>
        <main className="flex-1 px-4 pb-[calc(9rem+env(safe-area-inset-bottom))] lg:pb-24">
          {primary === 'discover' && <SubHeaderTabs label="Discover" group="discover" tabs={DISCOVER_TABS} current={discoverSubTabOf(path)} />}
          {primary === 'options' && <SubHeaderTabs label="Options" group="options" tabs={OPTIONS_TABS} current={optionsSubTabOf(path)} />}
          {children}
        </main>
      </div>
    </div>
  );
}
