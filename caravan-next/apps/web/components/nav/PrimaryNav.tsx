'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CircleUserRound, Compass, House, MessageCircle, PanelLeftClose, PanelLeftOpen, UsersRound, type LucideIcon } from 'lucide-react';
import { apple, press } from '@/components/motion/primitives';
import { MotionLink } from '@/components/motion/MotionLink';
import { createLocalStore } from '@/lib/localStore';
import { PersonaPill } from '@/components/social/PersonaPill';
import { InviteButton } from '@/components/social/people/InviteSheet';
import { PRIMARY_TABS, primaryTabOf, type PrimaryNavTab } from './navModel';

const ICONS: Record<PrimaryNavTab, LucideIcon> = { community: UsersRound, feed: House, discover: Compass, messages: MessageCircle, account: CircleUserRound };

const railStore = createLocalStore<boolean>('caravan_v3_rail_collapsed', false);
export const useRailCollapsed = () => railStore.use();

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

/**
 * The one primary navigation (Dec 16, 2026, Raj): Community · Feed · Discover · Messages · Account. Community is the Ask
 * Caravan conversation and Caravan's home page. Desktop (1024px and up): a left rail, 240px or 72px collapsed. Phones and
 * tablets: a 5-item bottom dock (z-30; the Ask Caravan button sits above it at z-40 on the other pages).
 */
export function PrimaryNav() {
  const path = usePathname() || '/';
  const collapsed = useRailCollapsed();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const cur = primaryTabOf(path);
  return (
    <>
      <nav aria-label="Caravan" className={`glass-drawer fixed inset-y-0 left-0 z-30 hidden flex-col gap-1 border-y-0 border-l-0 px-3 pb-4 pt-[max(1rem,env(safe-area-inset-top))] transition-[width] duration-200 ease-snap motion-reduce:transition-none lg:flex ${collapsed ? 'w-[72px]' : 'w-[240px]'}`}>
        <div className={`flex items-center gap-1 pb-3 ${collapsed ? 'flex-col' : 'justify-between'}`}>
          <Link href="/" className={`inline-flex min-h-11 items-center rounded-full px-2 text-lg font-semibold tracking-display text-ink ${FOCUS}`}>
            {collapsed ? <span aria-label="Caravan">C</span> : 'Caravan'}
          </Link>
          <button type="button" className="btn-icon" onClick={() => railStore.set(!collapsed)} aria-label={collapsed ? 'Expand the sidebar' : 'Collapse the sidebar'} aria-pressed={collapsed}>
            {collapsed ? <PanelLeftOpen size={20} aria-hidden /> : <PanelLeftClose size={20} aria-hidden />}
          </button>
        </div>
        <ul className="grid gap-1">
          {PRIMARY_TABS.map(t => {
            const on = cur === t.id, Icon = ICONS[t.id];
            return (
              <li key={t.id} className="relative">
                {on && mounted && <motion.span layoutId="primary-rail-on" transition={apple} aria-hidden className="absolute inset-0 rounded-xl glass-pill [background-color:var(--gp-fill-on)] [border-color:var(--gp-edge-on)]" />}
                <MotionLink href={t.href} aria-current={on ? 'page' : undefined} title={collapsed ? t.label : undefined} whileTap={press}
                  className={`relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors duration-150 ${on ? 'text-ink' : 'text-ink-soft hover:text-ink'} ${collapsed ? 'justify-center' : ''} ${FOCUS}`}>
                  <Icon size={20} aria-hidden />{collapsed ? <span className="sr-only">{t.label}</span> : t.label}
                </MotionLink>
              </li>
            );
          })}
        </ul>
        <div className="mt-auto grid gap-2">
          <InviteButton compact={collapsed} />
          <PersonaPill compact={collapsed} />
        </div>
      </nav>
      <nav aria-label="Caravan" className="glass-float fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 rounded-full p-1 lg:hidden">
        <ul className="grid grid-cols-5">
          {PRIMARY_TABS.map(t => {
            const on = cur === t.id, Icon = ICONS[t.id];
            return (
              <li key={t.id} className="relative">
                {on && mounted && <motion.span layoutId="primary-dock-on" transition={apple} aria-hidden className="absolute inset-0 rounded-full glass-pill [background-color:var(--gp-fill-on)] [border-color:var(--gp-edge-on)]" />}
                <MotionLink href={t.href} aria-current={on ? 'page' : undefined} whileTap={press}
                  className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium leading-none ${on ? 'text-ink' : 'text-ink-soft'} ${FOCUS}`}>
                  <Icon size={20} aria-hidden />{t.label}
                </MotionLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
