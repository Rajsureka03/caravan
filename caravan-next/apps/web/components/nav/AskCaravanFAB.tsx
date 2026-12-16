'use client';
import { forwardRef } from 'react';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { apple, tap } from '@/components/motion/primitives';

/**
 * Ask Caravan (Dec 16, 2026, Raj): the one entry point to the assistant, floating above the bottom dock on phones
 * (bottom-24 + safe area, z-40 over the dock's z-30) and bottom-right on desktop. Opens the Ask panel (useShell().openAsk).
 */
export const AskCaravanFAB = forwardRef<HTMLButtonElement, { onOpen: () => void }>(function AskCaravanFAB({ onOpen }, ref) {
  return (
    <motion.button ref={ref} type="button" onClick={onOpen} aria-haspopup="dialog" aria-label="Ask Caravan"
      initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={apple} whileTap={tap}
      className="glass-float fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-12 items-center gap-2 rounded-full pl-4 pr-5 text-[15px] font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand lg:bottom-6 lg:right-6">
      <Sparkles size={18} aria-hidden className="text-brand" />Ask Caravan
    </motion.button>
  );
});
