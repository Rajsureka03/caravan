'use client';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown } from 'lucide-react';
import { apple } from '@/components/motion/primitives';

/** "Jump to latest" pill shown only when the member has scrolled up; carries the count of newer items. */
export function JumpToLatest({ show, unseen, onJump }: { show: boolean; unseen: number; onJump: () => void }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.button type="button" onClick={onJump} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={apple}
          className="absolute bottom-2 left-1/2 z-10 inline-flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/[0.14] bg-[#1C1C1F] px-3 text-[13px] font-medium text-ink shadow-[0_8px_24px_-12px_rgba(0,0,0,0.8)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          <ArrowDown size={14} aria-hidden />{unseen > 0 ? <>Jump to latest · <span className="tabular-nums">{unseen}</span> new</> : 'Jump to latest'}
        </motion.button>
      )}
    </AnimatePresence>
  );
}
