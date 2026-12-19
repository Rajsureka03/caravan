'use client';
import { motion } from 'framer-motion';
import { apple, press } from '@/components/motion/primitives';
import { MotionLink } from '@/components/motion/MotionLink';
import type { SubTab, SubTabDef } from './navModel';

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

/**
 * Sub-tabs under a primary tab (Discover: Events · Jobs; Options: People · Questions · Chat). Each tab is a link to its own
 * route, so Back steps through sub-tabs and deep links work.
 * Sticky, one row, no helper text. The sliding indicator is shared per group (layoutId) and moves on the shared spring.
 */
export function SubHeaderTabs<T extends SubTab>({ label, tabs, current, group }: { label: string; tabs: readonly SubTabDef<T>[]; current: T | null; group: string }) {
  return (
    <nav aria-label={label} className="cv-chipbar sticky top-0 z-20 -mx-4 bg-[#08080A]/80 px-4 py-2 backdrop-blur-xl">
      <ul className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map(t => {
          const on = current === t.id;
          return (
            <li key={t.id} className="relative shrink-0">
              {on && <motion.span layoutId={`sub-${group}`} transition={apple} aria-hidden className="absolute inset-0 rounded-full glass-pill [background-color:var(--gp-fill-on)] [border-color:var(--gp-edge-on)]" />}
              <MotionLink href={t.href} aria-current={on ? 'page' : undefined} whileTap={press}
                className={`relative inline-flex min-h-11 items-center rounded-full px-4 text-[14px] font-medium transition-colors duration-150 ${on ? 'text-ink' : 'text-ink-soft hover:text-ink'} ${FOCUS}`}>
                {t.label}
              </MotionLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
