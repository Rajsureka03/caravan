'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { CalendarDays, Compass, Newspaper, ShoppingBag, Sparkles, Users, type LucideIcon } from 'lucide-react';
import { apple } from '../motion/primitives';
import { useShell } from '../shell/Shell';

const TABS: [string, string, LucideIcon][] = [
  ['/discover', 'Discover', Compass], ['/feed', 'Feed', Newspaper], ['/events', 'Events', CalendarDays],
  ['/market', 'Marketplace', ShoppingBag], ['/connect', 'People', Users],
];

/** Phone labels that would not fit six across at 320px. */
const SHORT: Record<string, string> = { Marketplace: 'Market' };

const item = 'relative flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[11px] font-semibold transition-colors duration-150 ease-snap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand md:h-11 md:flex-none md:flex-row md:gap-2 md:px-4 md:text-sm';
const pill = <motion.span layoutId="dock-pill" aria-hidden className="absolute inset-0 rounded-full bg-brand-soft ring-1 ring-inset ring-brand/15 shadow-[inset_0_1px_0_rgb(255_255_255/0.9)]" transition={apple} />;

/**
 * Floating glass navigation dock: centred, pill-shaped, above the home indicator. The active pill glides between views
 * on the Apple spring (layoutId). Ask AI opens the assistant drawer instead of navigating, so it marks itself active while open.
 */
export function GlassFloatingDock() {
  const path = usePathname(), shell = useShell();
  const askOpen = shell.panel?.kind === 'ask';
  return (
    <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 z-30 flex justify-center px-2" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 0.75rem)' }}>
      <ul className="glass-float pointer-events-auto flex w-full max-w-[34rem] items-center gap-0.5 rounded-full p-1 md:w-auto md:max-w-none">
        {TABS.map(([href, label, Icon]) => {
          const on = !askOpen && path.startsWith(href);
          return (
            <li key={href} className="flex min-w-0 flex-1 md:flex-none">
              <Link href={href} aria-current={on ? 'page' : undefined} className={`${item} w-full ${on ? 'text-brand-ink' : 'text-ink-soft hover:text-ink'}`}>
                {on && pill}
                <Icon aria-hidden size={20} strokeWidth={on ? 2.2 : 1.9} className="relative shrink-0" />
                <span className="relative max-w-full truncate pb-px leading-[1.25]">{SHORT[label] ? <><span className="md:hidden">{SHORT[label]}</span><span className="hidden md:inline">{label}</span></> : label}</span>
              </Link>
            </li>
          );
        })}
        <li className="flex min-w-0 flex-1 md:flex-none md:border-l md:border-ink/[0.08] md:pl-0.5">
          <button type="button" onClick={() => (askOpen ? shell.close() : shell.openAsk())} aria-haspopup="dialog" aria-expanded={askOpen}
            className={`${item} w-full ${askOpen ? 'text-brand-ink' : 'text-brand hover:text-brand-hover'}`}>
            {askOpen && pill}
            <Sparkles aria-hidden size={20} strokeWidth={2} className="relative shrink-0" />
            <span className="relative max-w-full truncate pb-px leading-[1.25]">Ask AI</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
