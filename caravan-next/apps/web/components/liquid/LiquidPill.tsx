'use client';
import { motion } from 'framer-motion';
import type { ComponentProps, ReactNode } from 'react';
import { tap } from '../motion/primitives';

export interface LiquidPillProps extends Omit<ComponentProps<typeof motion.button>, 'children'> {
  /** Toggle pills pass true/false (sets aria-pressed); plain action pills leave it out. */
  pressed?: boolean;
  children: ReactNode;
}

/**
 * Pill on the control tier: tinted, 44px tall, no blur of its own (it sits on chrome that is already frosted).
 * Pressed = solid brand fill with white text, so the state never relies on the tint alone.
 */
export function LiquidPill({ pressed, className, children, type = 'button', ...rest }: LiquidPillProps) {
  const on = pressed === true;
  return (
    <motion.button type={type} whileTap={tap} aria-pressed={pressed} {...rest}
      className={['inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-colors duration-150',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50',
        on ? 'border border-brand bg-brand-fill text-on-accent' : 'lg-control text-ink-soft hover:text-ink', className].filter(Boolean).join(' ')}>
      {children}
    </motion.button>
  );
}
