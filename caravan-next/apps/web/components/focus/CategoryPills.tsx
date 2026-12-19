'use client';
import { FOCUS_LABEL, type FocusCategory, type RankedCategory } from '@caravan/shared';
import { motion } from 'framer-motion';
import { apple } from '../motion/primitives';

/** Tone per category for the `indigoGlass` look (coloured at 15%, label always shown). Ignored in the default look. */
export const CATEGORY_TONE: Record<FocusCategory, 'indigo' | 'coral' | 'emerald' | 'amber'> = {
  // Brief (Dec 18): Coral = Events / hot, Emerald = groups / people / active, Amber = Marketplace / highlights, Indigo = the rest.
  feed: 'indigo', events: 'coral', jobs: 'indigo', restaurants: 'amber', market: 'amber', people: 'emerald',
};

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
            tabIndex={on ? 0 : -1} onClick={() => onSelect(r.category)} data-tone={CATEGORY_TONE[r.category]}
            className={`cat-pill inline-flex min-h-12 shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-semibold text-ink transition-[background-color,transform] duration-150 active:scale-[.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none motion-reduce:active:scale-100 ${on ? 'border-brand text-brand-ink' : 'glass-pill hover:bg-zinc-800/70'} relative`}>
            {on && <motion.span layoutId={`${idBase ?? 'focus'}-pill`} aria-hidden className="cat-pill-on absolute inset-0 -z-0 rounded-full bg-brand-soft" transition={apple} />}
            <span className="relative">{FOCUS_LABEL[r.category]}</span>
            {i === 0 && <span className="relative rounded-full glass-chip px-2 py-0.5 text-xs font-semibold">Best match</span>}
            <span className="relative text-xs tabular-nums text-ink-soft">{r.nearby ? 'Nearby' : r.count > 99 ? '99+' : r.count}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
