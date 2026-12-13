'use client';
import { FOCUS_LABEL, type FocusCategory, type RankedCategory } from '@caravan/shared';
import { motion } from 'framer-motion';

/**
 * Primary category first ("Best match"), then 2–3 others. One tap switches; arrow keys / Home / End move between pills.
 * Each pill is a 48px tab that controls the shared results panel (`panelId`).
 */
export function CategoryPills({ ranked, selected, onSelect, panelId, idBase }: {
  ranked: RankedCategory[]; selected: FocusCategory | null; onSelect: (c: FocusCategory) => void; panelId?: string; idBase?: string;
}) {
  if (!ranked.length) return null;
  const cur = ranked.findIndex(r => r.category === selected), at = cur < 0 ? 0 : cur;
  const move = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const k = e.key, n = ranked.length;
    const to = k === 'ArrowRight' ? (at + 1) % n : k === 'ArrowLeft' ? (at + n - 1) % n : k === 'Home' ? 0 : k === 'End' ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault(); const c = ranked[to]!.category; onSelect(c);
    if (idBase) requestAnimationFrame(() => document.getElementById(`${idBase}-${c}`)?.focus());
  };
  return (
    <div role="tablist" aria-label="Matching categories" onKeyDown={move}
      className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
      {ranked.map((r, i) => {
        const on = i === at;
        return (
          <motion.button key={r.category} whileTap={{ scale: 0.98 }} id={idBase ? `${idBase}-${r.category}` : undefined} type="button" role="tab" aria-selected={on} aria-controls={panelId}
            tabIndex={on ? 0 : -1} onClick={() => onSelect(r.category)}
            className={`inline-flex min-h-12 shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-semibold text-white transition-[background-color,transform] duration-150 active:scale-[.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93C5FD] motion-reduce:transition-none motion-reduce:active:scale-100 ${on ? 'border-[#93C5FD]/50' : 'border-white/15 bg-[#132342] hover:bg-[#1A2E56]'} relative`}>
            {on && <motion.span layoutId={`${idBase ?? 'focus'}-pill`} aria-hidden className="absolute inset-0 -z-0 rounded-full bg-[#1E3A6E]" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative">{FOCUS_LABEL[r.category]}</span>
            {i === 0 && <span className="relative rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold">Best match</span>}
            <span className="relative text-xs tabular-nums text-white/75">{r.nearby ? 'Nearby' : r.count > 99 ? '99+' : r.count}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
