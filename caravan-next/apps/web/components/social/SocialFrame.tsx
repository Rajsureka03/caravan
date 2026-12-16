'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { HeaderActions } from '@/components/shell/HeaderActions';
import { useShell } from '@/components/shell/Shell';
import { useLg } from '@/components/shell/AskPanel';
import { SOCIAL_TABS, SocialNav, useRailCollapsed } from './SocialNav';

/** Page frame: room for the rail (desktop) or the dock (phones), a route title header, and room for a docked Ask AI panel. */
export function SocialFrame({ children }: { children: React.ReactNode }) {
  const path = usePathname() || '/', shell = useShell(), lg = useLg(), collapsed = useRailCollapsed();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const tab = SOCIAL_TABS.find(t => t.match.some(m => path.startsWith(m)));
  const docked = lg && shell.panel?.kind === 'ask';
  const rail = !mounted ? 'lg:pl-[240px]' : collapsed ? 'lg:pl-[72px]' : 'lg:pl-[240px]';
  return (
    <div className={`transition-[padding] duration-200 ease-snap motion-reduce:transition-none ${rail} ${docked ? 'lg:pr-[440px]' : ''}`}>
      <SocialNav />
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col overflow-x-clip">
        <header className="flex items-center justify-between gap-2 px-4 pb-1 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <p className="inline-flex min-h-11 items-center text-lg font-semibold tracking-display text-ink lg:invisible">{tab ? `Caravan · ${tab.label}` : 'Caravan'}</p>
          <HeaderActions />
        </header>
        <main className="flex-1 px-4 pb-[calc(9rem+env(safe-area-inset-bottom))] lg:pb-16">{children}</main>
      </div>
    </div>
  );
}
