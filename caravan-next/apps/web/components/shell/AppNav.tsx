'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { CalendarDays, Compass, Newspaper, ShoppingBag, Sparkles, Users, type LucideIcon } from 'lucide-react';
import { apple } from '../motion/primitives';

/** The app's sections (Dec 14, 2026 migration). Ask stays first: it is the home of the app and searches everything at once. */
export const NAV: { href: string; label: string; icon: LucideIcon; match: string[] }[] = [
  { href: '/chat/', label: 'Ask', icon: Sparkles, match: ['/chat', '/ask'] },
  { href: '/discover/', label: 'Discover', icon: Compass, match: ['/discover'] },
  { href: '/events/', label: 'Events', icon: CalendarDays, match: ['/events'] },
  { href: '/market/', label: 'Marketplace', icon: ShoppingBag, match: ['/market'] },
  { href: '/feed/', label: 'Feed', icon: Newspaper, match: ['/feed'] },
  { href: '/people/', label: 'People', icon: Users, match: ['/people', '/connect'] },
];

/**
 * One row of section links under the brand. Desktop: a quiet pill row with a sliding glass indicator. Phones: the same row
 * scrolls sideways (icons stay, labels stay readable); the current section is announced with aria-current.
 */
export function AppNav() {
  const path = usePathname() || '/';
  return (
    <nav aria-label="Sections" className="min-w-0">
      <ul className="flex min-w-0 gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {NAV.map(n => {
          const on = n.match.some(m => path.startsWith(m));
          return (
            <li key={n.href} className="relative shrink-0">
              {on && <motion.span layoutId="nav-on" transition={apple} aria-hidden className="absolute inset-0 rounded-full glass-pill [background-color:var(--gp-fill-on)] [border-color:var(--gp-edge-on)]" />}
              <Link href={n.href} aria-current={on ? 'page' : undefined}
                className={`relative inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${on ? 'text-zinc-100' : 'text-ink-soft hover:text-ink'}`}>
                <n.icon size={17} aria-hidden />{n.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
