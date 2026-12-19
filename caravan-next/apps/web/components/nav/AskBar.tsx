'use client';
import { forwardRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowUp, Maximize2, Sparkles } from 'lucide-react';
import { apple } from '@/components/motion/primitives';
import { SECTION_LABEL, sectionOf } from '@/lib/askFilter';

/**
 * The persistent Ask Caravan bar (Dec 16, 2026, replaces the floating button): always there above the phone dock and at
 * the bottom of the content on computers. Type and press Enter to filter the page you're on (the drawer opens with the
 * answer), or tap the expand button for the full conversation. Clears the phone's home indicator.
 */
export const AskBar = forwardRef<HTMLButtonElement, { onOpen: (q?: string) => void }>(function AskBar({ onOpen }, ref) {
  const path = usePathname() || '/', section = sectionOf(path);
  const [q, setQ] = useState('');
  const ph = section === 'other' ? 'Ask Caravan anything…' : `Ask Caravan to filter ${SECTION_LABEL[section]}…`;
  return (
    // The outer strip centres the bar (over the content column on computers, right of the 240px sidebar); the form animates
    // its own transform, so centring never depends on a translate that the animation would overwrite.
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-3 lg:bottom-5 lg:left-[240px]">
    <motion.form role="search" aria-label="Ask Caravan" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={apple}
      onSubmit={e => { e.preventDefault(); const t = q.trim(); setQ(''); onOpen(t || undefined); }}
      className="glass-float pointer-events-auto flex h-12 w-full max-w-[560px] items-center gap-1 rounded-full pl-3 pr-1">
      <Sparkles size={18} aria-hidden className="shrink-0 text-brand" />
      <input value={q} onChange={e => setQ(e.target.value)} aria-label={ph} placeholder={ph} enterKeyHint="send"
        className="h-full min-w-0 flex-1 bg-transparent px-2 text-[16px] text-ink placeholder:text-ink-faint focus:outline-none sm:text-[15px]" />
      {q.trim()
        ? <button type="submit" aria-label="Ask" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-on-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"><ArrowUp size={18} aria-hidden /></button>
        : <button ref={ref} type="button" onClick={() => onOpen()} aria-haspopup="dialog" aria-label="Open Ask Caravan" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-tint/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"><Maximize2 size={17} aria-hidden /></button>}
    </motion.form>
    </div>
  );
});
