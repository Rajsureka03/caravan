'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [['/feed', 'Feed'], ['/events', 'Events'], ['/connect', 'People']] as const;

export function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-paper-line bg-paper-card/95 backdrop-blur">
      <ul className="mx-auto flex max-w-2xl">
        {TABS.map(([href, label]) => {
          const on = path.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link href={href} aria-current={on ? 'page' : undefined}
                className={`flex h-14 items-center justify-center text-sm font-semibold ${on ? 'text-brand' : 'text-ink-soft hover:text-ink'}`}>{label}</Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
