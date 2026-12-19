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
 * The floating dock (Dec 19, 2026, violet glass shell): Community · Feed · [Ask Caravan] · Events · Messages, on every screen
 * (the app is a centred phone-width column, so there is no desktop rail). A frosted pill 16px above the safe area. The
 * active tab grows into a violet pill with its icon and an upper-case label; the others are 48px icon buttons with their
 * name for screen readers. Ask Caravan is the raised round button in the middle. Every target is at least 44 × 44.
 */
export function PrimaryNav() {
  const path = usePathname() || '/';
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const cur = primaryTabOf(path);
  return (
    <nav aria-label="Caravan" className="glass-dock bar-light fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 mx-auto w-[calc(100%-1.5rem)] max-w-[406px] rounded-full p-1.5">
      <ul className="flex items-center gap-1">
        {PRIMARY_TABS.map(t => {
          const on = cur === t.id, Icon = ICONS[t.id] ?? Sparkles;
          if (t.id === 'ai') return (
            <li key={t.id} className="shrink-0">
              <MotionLink href={t.href} aria-current={on ? 'page' : undefined} aria-label={t.label} whileTap={press}
                className={`dock-ai relative -my-3 grid h-14 w-14 place-items-center rounded-full text-white ${on ? 'dock-ai-on' : ''} ${FOCUS}`}>
                <Icon size={24} aria-hidden />
              </MotionLink>
            </li>
          );
          return (
            <motion.li key={t.id} layout={mounted} transition={apple} className={`relative ${on ? 'min-w-0 flex-1' : 'shrink-0'}`}>
              {on && mounted && <motion.span layoutId="primary-dock-on" transition={apple} aria-hidden className="dock-on absolute inset-0 rounded-full" />}
              <MotionLink href={t.href} aria-current={on ? 'page' : undefined} aria-label={on ? undefined : t.label} whileTap={press}
                className={`relative flex h-12 items-center justify-center gap-1.5 rounded-full ${on ? 'px-3 text-white' : 'w-12 text-ink-soft hover:text-ink'} ${FOCUS}`}>
                <Icon size={20} aria-hidden className="shrink-0" />
                {on && <span className="font-display truncate text-[15px] font-semibold uppercase leading-none tracking-[0.06em]">{t.label}</span>}
              </MotionLink>
            </motion.li>
          );
        })}
      </ul>
    </nav>
  );
}
