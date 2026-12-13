'use client';
import { FOCUS_LABEL, type FocusCategory, type FocusItem, type RankedCategory } from '@caravan/shared';
import { motion } from 'framer-motion';

const ICON: Record<FocusCategory, string> = { feed: 'Post', events: 'Event', jobs: 'Job', restaurants: 'Food', market: 'Listing', people: 'Person' };

/** Loading placeholder with the same rhythm as the result rows, so nothing jumps when results land. */
export function FocusSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="grid gap-2">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="h-14 animate-pulse rounded-2xl border border-white/10 bg-[#0F1B33] motion-reduce:animate-none" />)}
    </div>
  );
}

/** Compact rows: one line of title, one line of meta. Max 4 so the first phone screen holds prompt + pills + results. */
export function FocusResults({ ranked, selected, query, onOpen, panelId, labelledBy }: {
  ranked: RankedCategory[]; selected: FocusCategory | null; query: string; onOpen: (c: FocusCategory, item: FocusItem) => void; panelId?: string; labelledBy?: string;
}) {
  const cur = ranked.find(r => r.category === selected) ?? ranked[0];
  if (!cur) return (
    <p className="text-sm text-white/75 [overflow-wrap:anywhere]">No quick matches for “{query}”. Press Enter and Caravan will look further.</p>
  );
  return (
    <div id={panelId} role="tabpanel" aria-labelledby={labelledBy ? `${labelledBy}-${cur.category}` : undefined} aria-label={labelledBy ? undefined : `${FOCUS_LABEL[cur.category]} matches`} className="grid gap-2">
      {cur.nearby && <p className="text-sm text-white/75 [overflow-wrap:anywhere]">No {FOCUS_LABEL[cur.category]} match “{query}”. Latest in {FOCUS_LABEL[cur.category]}:</p>}
      <motion.ul key={cur.category} className="grid gap-2" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}>
        {cur.top.map(it => (
          <motion.li key={it.id} variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 420, damping: 34 } } }}>
            <button type="button" onClick={() => onOpen(cur.category, it)} title={it.title}
              className="grid min-h-14 w-full min-w-0 gap-0.5 rounded-2xl border border-white/10 bg-[#0F1B33] px-4 py-2.5 text-left text-white transition-[background-color,transform] duration-150 hover:bg-[#1A2E56] active:scale-[.99] active:bg-[#1E3A6E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93C5FD] motion-reduce:transition-none motion-reduce:active:scale-100">
              <span className="flex min-w-0 items-center gap-2">
                <span className="shrink-0 rounded-full bg-[#132342] px-2 py-0.5 text-xs font-semibold text-white/80">{ICON[cur.category]}</span>
                <b className="min-w-0 truncate text-[15px] font-semibold">{it.title || 'Untitled'}</b>
              </span>
              {it.meta && <span className="min-w-0 truncate text-[13px] text-white/75">{it.meta}</span>}
            </button>
          </motion.li>
        ))}
      </motion.ul>
      <p className="text-[13px] text-white/75">Tap a result, or press Enter for the full answer in {FOCUS_LABEL[cur.category]}.</p>
    </div>
  );
}
