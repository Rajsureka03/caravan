'use client';
import { FOCUS_LABEL, type FocusCategory, type FocusItem, type RankedCategory } from '@caravan/shared';

const ICON: Record<FocusCategory, string> = { feed: 'Post', events: 'Event', jobs: 'Job', restaurants: 'Food', market: 'Listing', people: 'Person' };

/** Compact rows: one line of title, one line of meta. Max 4 so the first phone screen holds prompt + pills + results. */
export function FocusResults({ ranked, selected, query, onOpen }: { ranked: RankedCategory[]; selected: FocusCategory | null; query: string; onOpen: (c: FocusCategory, item: FocusItem) => void }) {
  const cur = ranked.find(r => r.category === selected) ?? ranked[0];
  if (!cur) return <p className="text-sm text-white/70">No quick matches for “{query}”. Press Enter and Caravan will look further.</p>;
  return (
    <div role="tabpanel" aria-label={`${FOCUS_LABEL[cur.category]} matches`} className="grid gap-2">
      {cur.nearby && <p className="text-sm text-white/70">No {FOCUS_LABEL[cur.category]} match “{query}”. Latest in {FOCUS_LABEL[cur.category]}:</p>}
      <ul className="grid gap-2">
        {cur.top.map(it => (
          <li key={it.id}>
            <button type="button" onClick={() => onOpen(cur.category, it)}
              className="grid min-h-14 w-full gap-0.5 rounded-2xl border border-white/10 bg-[#0F1B33] px-3.5 py-2.5 text-left text-white transition-colors duration-200 hover:bg-[#1A2E56] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93C5FD] motion-reduce:transition-none">
              <span className="flex min-w-0 items-center gap-2">
                <span className="shrink-0 rounded-full bg-[#132342] px-2 py-0.5 text-[11px] font-semibold text-white/80">{ICON[cur.category]}</span>
                <b className="truncate text-[15px] font-semibold">{it.title}</b>
              </span>
              {it.meta && <span className="truncate text-[13px] text-white/70">{it.meta}</span>}
            </button>
          </li>
        ))}
      </ul>
      <p className="text-[13px] text-white/70">Enter for the full answer in {FOCUS_LABEL[cur.category]}. Esc clears.</p>
    </div>
  );
}
