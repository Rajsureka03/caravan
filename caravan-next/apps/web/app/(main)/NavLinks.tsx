'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';

const TABS = [['/feed', 'Feed'], ['/events', 'Events'], ['/connect', 'People']] as const;

/** Bottom tab bar: glass, safe-area aware; the active pill glides between tabs (shared layoutId). */
export function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="glass-bar fixed inset-x-0 bottom-0 z-20 border-t pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-2xl gap-1 px-2 py-1.5">
        {TABS.map(([href, label]) => {
          const on = path.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link href={href} aria-current={on ? 'page' : undefined}
                className={`relative flex h-12 items-center justify-center rounded-full text-sm font-semibold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand ${on ? 'text-ink' : 'text-ink-soft hover:text-ink'}`}>
                {on && <motion.span layoutId="nav-pill" aria-hidden className="absolute inset-0 rounded-full border border-white/10 bg-brand-fill/70" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                <span className="relative">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
