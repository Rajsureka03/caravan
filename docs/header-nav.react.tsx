/**
 * Caravan header navigation: React 18 + Tailwind 3 + lucide-react reference (Nov 10, 2026).
 * The live prototype implements the same design in caravan-nav.css + the header template in index.html.
 *
 * One top header, no secondary "Quick links" row:
 *   >= lg (1024px): logo left · round icon badges with the label under each · Checklist / Notifications / Profile right.
 *                   Header 76px tall; everything vertically centred.
 *   <  lg:          compact header (logo + Checklist + Notifications + Profile) and the same badges as a fixed bottom bar.
 *
 * Contrast on the dark header (#070A0F): idle label/icon gray-400 7.8:1, idle outline gray-500 4.1:1,
 * current label white 19.8:1, current ring amber-200 15.9:1. (Text >= 4.5:1, outlines >= 3:1.)
 *
 * <AppHeader items={NAV} current="events" onNavigate={setTab} right={<><ChecklistButton/><Bell/><ProfileMenu/></>} compactRight={...} />
 */
import type { ReactNode } from 'react';
import { BookOpen, Briefcase, Calendar, MessageSquare, Newspaper, ShoppingBag, Users, type LucideIcon } from 'lucide-react';

export type NavKey = 'community' | 'feed' | 'events' | 'ask' | 'jobs' | 'marketplace' | 'academics';
export interface NavItem { key: NavKey; label: string; short?: string; icon: LucideIcon }

export const NAV: NavItem[] = [
  { key: 'community', label: 'Community', icon: Users },
  { key: 'feed', label: 'Feed', icon: Newspaper },
  { key: 'events', label: 'Events', icon: Calendar },
  { key: 'ask', label: 'Ask Caravan', short: 'Ask', icon: MessageSquare },
  { key: 'jobs', label: 'Job board', short: 'Jobs', icon: Briefcase },
  { key: 'marketplace', label: 'Marketplace', short: 'Market', icon: ShoppingBag },
  { key: 'academics', label: 'Academics', icon: BookOpen },
];

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

/** One destination: round outlined badge with the icon centred, label stacked underneath. */
function NavBadge({ item, active, compact, onClick }: { item: NavItem; active: boolean; compact?: boolean; onClick: () => void }) {
  const Icon = item.icon;
  return (
    <button type="button" onClick={onClick} aria-current={active ? 'page' : undefined} aria-label={item.label}
      className={cx('group flex flex-col items-center rounded-xl px-0.5 py-1 focus-visible:outline-none',
        compact ? 'min-w-[48px] max-w-[84px] flex-1' : 'w-[66px] xl:w-[76px]')}>
      <span aria-hidden="true"
        className={cx('flex items-center justify-center rounded-full border transition-colors duration-150 motion-safe:group-active:scale-95',
          compact ? 'h-9 w-9' : 'h-10 w-10',
          'group-focus-visible:outline group-focus-visible:outline-2 group-focus-visible:outline-offset-[3px] group-focus-visible:outline-amber-200',
          active ? 'border-2 border-amber-200 bg-white/10 text-white'
                 : 'border-gray-500 text-gray-400 group-hover:border-white group-hover:text-white')}>
        <Icon size={compact ? 17 : 19} strokeWidth={2} />
      </span>
      <span aria-hidden="true"
        className={cx('mt-1 whitespace-nowrap', compact ? 'text-[10.5px]' : 'text-xs',
          active ? 'font-bold text-white' : 'font-medium text-gray-400 group-hover:text-white')}>
        {compact ? item.short ?? item.label : item.label}
      </span>
    </button>
  );
}

export function AppHeader({ items = NAV, current, onNavigate, logo, right, compactRight }: {
  items?: NavItem[]; current: NavKey; onNavigate: (key: NavKey) => void;
  logo?: ReactNode;
  right: ReactNode;          // desktop utilities: Checklist, Notifications, Profile (and Feedback)
  compactRight?: ReactNode;  // small screens: Checklist, Notifications, Profile (defaults to `right`)
}) {
  const brand = logo ?? (
    <span className="flex items-center gap-2.5">
      <svg width="28" height="28" viewBox="0 0 34 34" fill="none" aria-hidden="true"><circle cx="17" cy="17" r="15" stroke="currentColor" strokeWidth="2.5" /><path d="M6 21c4-6 8-9 11-9s7 3 11 9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
      <span className="font-serif text-[23px] font-bold tracking-tight text-white">Caravan</span>
    </span>
  );
  return (
    <>
      <header className="sticky top-0 z-50 flex h-[60px] items-center justify-between gap-4 border-b border-gray-800 bg-[#07090E]/95 px-4 text-amber-200 lg:h-[76px] lg:px-6">
        <div className="flex flex-none items-center">{brand}</div>
        {/* desktop: the only navigation row */}
        <nav aria-label="Main" className="hidden min-w-0 flex-1 items-start justify-center gap-0.5 lg:flex">
          {items.map((it) => <NavBadge key={it.key} item={it} active={it.key === current} onClick={() => onNavigate(it.key)} />)}
        </nav>
        <div className="hidden flex-none items-center gap-2.5 lg:flex">{right}</div>
        <div className="flex flex-none items-center gap-2 lg:hidden">{compactRight ?? right}</div>
      </header>
      {/* small screens: same items as a fixed bottom bar; pad the page so content clears it */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex justify-around overflow-x-auto border-t border-gray-800 bg-[#07090E]/95 px-1 pb-[calc(6px+env(safe-area-inset-bottom))] pt-1.5 backdrop-blur lg:hidden">
        {items.map((it) => <NavBadge key={it.key} item={it} compact active={it.key === current} onClick={() => onNavigate(it.key)} />)}
      </nav>
      <div aria-hidden="true" className="h-[calc(70px+env(safe-area-inset-bottom))] lg:hidden" />
    </>
  );
}
