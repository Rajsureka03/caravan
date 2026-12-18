'use client';
import { motion } from 'framer-motion';
import { apple, press } from '@/components/motion/primitives';
import { MotionLink } from '@/components/motion/MotionLink';
import { MESSAGES_TABS, type MessagesSubTab } from './navModel';

/**
 * Messages ↔ Marketplace (Dec 17, 2026, Raj): one two-segment pill in the page's title row, right-aligned. Same material as
 * `Segmented` (glass pill, orange-tinted indicator), but each segment is a link to its own page, so Back flips between them and
 * /market/ links keep working. Labels never wrap or truncate: at 14px both fit in 232px, under a 320px phone's 288px.
 * The indicator glides on the shared spring when both pages stay mounted; MotionConfig turns that into a fade for reduced motion.
 */
export function MessagesSwitch({ current }: { current: MessagesSubTab }) {
  return (
    <nav aria-label="Messages and Marketplace" className="glass flex shrink-0 gap-0.5 rounded-full p-1">
      {MESSAGES_TABS.map(t => {
        const on = t.id === current;
        return (
          <MotionLink key={t.id} href={t.href} aria-current={on ? 'page' : undefined} whileTap={press}
            className={`relative inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors duration-150 ease-snap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand ${on ? 'text-brand-ink' : 'text-ink-soft hover:text-ink'}`}>
            {on && <motion.span layoutId="messages-switch" aria-hidden transition={apple}
              className="absolute inset-0 rounded-[inherit] bg-brand-soft ring-1 ring-inset ring-brand/20 shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(0_0_0/0.12)]" />}
            <span className="relative">{t.label}</span>
          </MotionLink>
        );
      })}
    </nav>
  );
}
