'use client';
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { tap } from './motion/primitives';

export function Chip({ on, onClick, children, tone = 'brand', title }: { on: boolean; onClick: () => void; children: ReactNode; tone?: 'brand' | 'warm'; title?: string }) {
  const onCls = tone === 'warm' ? 'border-warm/60 bg-warm-soft text-warm' : 'border-brand/50 bg-brand-fill text-ink';
  return (
    <motion.button type="button" aria-pressed={on} title={title} onClick={onClick} whileTap={tap}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-[background-color,border-color,color] duration-150 ease-snap
        focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand
        ${on ? onCls : 'border-white/[0.12] bg-paper-card/70 text-ink-soft hover:border-white/25 hover:text-ink'}`}>
      <AnimatePresence initial={false}>
        {on && <motion.span key="tick" aria-hidden initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 22 }} className="-ml-0.5 text-xs">✓</motion.span>}
      </AnimatePresence>
      {children}
    </motion.button>
  );
}
