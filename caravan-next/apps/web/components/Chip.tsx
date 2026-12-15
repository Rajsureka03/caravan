'use client';
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { apple, tap } from './motion/primitives';

export function Chip({ on, onClick, children, tone = 'brand', title }: { on: boolean; onClick: () => void; children: ReactNode; tone?: 'brand' | 'warm'; title?: string }) {
  const onCls = tone === 'warm' ? 'border-warm/60 bg-warm-soft text-warm' : 'border-brand bg-brand text-white';
  return (
    <motion.button type="button" aria-pressed={on} title={title} onClick={onClick} whileTap={tap}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-[background-color,border-color,color] duration-150 ease-snap
        focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand
        ${on ? onCls : 'border-white/45 bg-white/[0.18] text-ink-soft shadow-[inset_0_1px_0_rgb(255_255_255/0.5)] hover:border-white/65 hover:bg-white/[0.28] hover:text-ink'}`}>
      <AnimatePresence initial={false}>
        {on && <motion.span key="tick" aria-hidden initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }}
          transition={apple} className="-ml-0.5 text-xs">✓</motion.span>}
      </AnimatePresence>
      {children}
    </motion.button>
  );
}
