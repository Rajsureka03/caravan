'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CalendarDays, House, MessageCircle, Sparkles, UsersRound, type LucideIcon } from 'lucide-react';
import { apple, press } from '@/components/motion/primitives';
import { MotionLink } from '@/components/motion/MotionLink';
import { createLocalStore } from '@/lib/localStore';
import { PRIMARY_TABS, primaryTabOf, type PrimaryNavTab } from './navModel';

const ICONS: Partial<Record<PrimaryNavTab, LucideIcon>> = { community: UsersRound, feed: House, ai: Sparkles, discover: CalendarDays, messages: MessageCircle };

/** The desktop rail's collapsed state (Dec 16, 2026). The rail is gone since Dec 19, 2026; the store stays so old reads work. */
const railStore = createLocalStore<boolean>('caravan_v3_rail_collapsed', false);
export const useRailCollapsed = () => railStore.use();

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

/**
 * The bottom tab bar (Dec 19, 2026 brief, revised the same day): Community · Feed · [Ask Caravan] · Events · Messages. It
 * spans the app's full width (the whole screen on phones; the 430px column on computers), attached to the bottom edge over
 * the safe area. Five equal cells, each an icon over a short upper-case label, so nothing wraps at 375px. The active tab
 * sits on a violet pill that slides between cells; Ask Caravan is the raised round button in the middle cell. Every cell
 * is at least 60px tall and 75px wide.
 */
export function PrimaryNav() {
  const path = usePathname() || '/';
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const cur = primaryTabOf(path);
  return (
    <nav aria-label="Caravan" className="glass-dock bar-light fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[430px] rounded-b-none rounded-t-[24px] border-b-0 px-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5">
      <ul className="grid grid-cols-5">
        {PRIMARY_TABS.map(t => {
          const on = cur === t.id, Icon = ICONS[t.id] ?? Sparkles;
          const label = <span className="font-display max-w-full truncate whitespace-nowrap text-[12px] font-semibold uppercase leading-none tracking-[0.05em]">{t.short ?? t.label}</span>;
          if (t.id === 'ai') return (
            <li key={t.id} className="flex min-w-0 justify-center">
              <MotionLink href={t.href} aria-current={on ? 'page' : undefined} aria-label={t.label} whileTap={press}
                className={`group flex min-h-[60px] w-full flex-col items-center justify-end gap-1 rounded-2xl pb-2 ${on ? 'text-ink' : 'text-ink-soft hover:text-ink'} ${FOCUS}`}>
                <span className={`dock-ai -mt-6 grid h-14 w-14 place-items-center rounded-full text-white ${on ? 'dock-ai-on' : ''}`}><Icon size={24} aria-hidden /></span>
                {label}
              </MotionLink>
            </li>
          );
          return (
            <li key={t.id} className="relative min-w-0">
              {on && <motion.span layoutId={mounted ? 'primary-dock-on' : undefined} transition={apple} aria-hidden className="dock-on absolute inset-0.5 rounded-2xl" />}
              <MotionLink href={t.href} aria-current={on ? 'page' : undefined} whileTap={press}
                className={`relative flex min-h-[60px] w-full flex-col items-center justify-end gap-1 rounded-2xl px-1 pb-2 ${on ? 'text-white' : 'text-ink-soft hover:text-ink'} ${FOCUS}`}>
                <Icon size={22} aria-hidden className="shrink-0" />
                {label}
              </MotionLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
