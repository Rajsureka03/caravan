'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BriefcaseBusiness, CalendarDays, MessageCircleQuestion, CircleUserRound, PanelLeftClose, PanelLeftOpen, Sparkles, UsersRound, type LucideIcon } from 'lucide-react';
import { apple } from '@/components/motion/primitives';
import { createLocalStore } from '@/lib/localStore';
import { PersonaPill } from './PersonaPill';
import { InviteButton } from './people/InviteSheet';

/** The six tabs of the Caravan v3 shell (Dec 16, 2026). Chat is a plain link to the existing, unchanged /chat page. */
export const SOCIAL_TABS: { href: string; label: string; icon: LucideIcon; match: string[] }[] = [
  { href: '/events/', label: 'Events', icon: CalendarDays, match: ['/events'] },
  { href: '/jobs/', label: 'Jobs', icon: BriefcaseBusiness, match: ['/jobs'] },
  { href: '/people/', label: 'People', icon: UsersRound, match: ['/people', '/connect'] },
  { href: '/questions/', label: 'Questions', icon: MessageCircleQuestion, match: ['/questions'] },
  { href: '/chat/', label: 'Chat', icon: Sparkles, match: ['/chat'] },
  { href: '/profile/', label: 'Profile', icon: CircleUserRound, match: ['/profile'] },
];

const railStore = createLocalStore<boolean>('caravan_v3_rail_collapsed', false);
export const useRailCollapsed = () => railStore.use();

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

/** Desktop (1024px and up): a left rail, 240px or 72px collapsed. Phones and tablets: a floating bottom dock. */
export function SocialNav() {
  const path = usePathname() || '/';
  const collapsed = useRailCollapsed();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const on = (m: string[]) => m.some(x => path.startsWith(x));
  return (
    <>
      <nav aria-label="Caravan sections" className={`glass-drawer fixed inset-y-0 left-0 z-30 hidden flex-col gap-1 border-y-0 border-l-0 px-3 pb-4 pt-[max(1rem,env(safe-area-inset-top))] transition-[width] duration-200 ease-snap motion-reduce:transition-none lg:flex ${collapsed ? 'w-[72px]' : 'w-[240px]'}`}>
        <div className={`flex items-center gap-1 pb-3 ${collapsed ? 'flex-col' : 'justify-between'}`}>
          <Link href="/events/" className={`inline-flex min-h-11 items-center rounded-full px-2 text-lg font-semibold tracking-display text-ink ${FOCUS}`}>
            {collapsed ? <span aria-label="Caravan">C</span> : 'Caravan'}
          </Link>
          <button type="button" className="btn-icon" onClick={() => railStore.set(!collapsed)} aria-label={collapsed ? 'Expand the sidebar' : 'Collapse the sidebar'} aria-pressed={collapsed}>
            {collapsed ? <PanelLeftOpen size={20} aria-hidden /> : <PanelLeftClose size={20} aria-hidden />}
          </button>
        </div>
        <ul className="grid gap-1">
          {SOCIAL_TABS.map(t => {
            const cur = on(t.match), Icon = t.icon;
            return (
              <li key={t.href} className="relative">
                {cur && mounted && <motion.span layoutId="social-rail-on" transition={apple} aria-hidden className="absolute inset-0 rounded-xl glass-pill [background-color:var(--gp-fill-on)] [border-color:var(--gp-edge-on)]" />}
                <Link href={t.href} aria-current={cur ? 'page' : undefined} title={collapsed ? t.label : undefined}
                  className={`relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors duration-150 ${cur ? 'text-ink' : 'text-ink-soft hover:text-ink'} ${collapsed ? 'justify-center' : ''} ${FOCUS}`}>
                  <Icon size={20} aria-hidden />{collapsed ? <span className="sr-only">{t.label}</span> : t.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="mt-auto grid gap-2">
          <InviteButton compact={collapsed} />
          <PersonaPill compact={collapsed} />
        </div>
      </nav>
      <nav aria-label="Caravan sections" className="glass-float fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 rounded-full p-1 lg:hidden">
        <ul className="grid grid-cols-6">
          {SOCIAL_TABS.map(t => {
            const cur = on(t.match), Icon = t.icon;
            return (
              <li key={t.href} className="relative">
                {cur && mounted && <motion.span layoutId="social-dock-on" transition={apple} aria-hidden className="absolute inset-0 rounded-full glass-pill [background-color:var(--gp-fill-on)] [border-color:var(--gp-edge-on)]" />}
                <Link href={t.href} aria-current={cur ? 'page' : undefined}
                  className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium leading-none ${cur ? 'text-ink' : 'text-ink-soft'} ${FOCUS}`}>
                  <Icon size={20} aria-hidden />{t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
