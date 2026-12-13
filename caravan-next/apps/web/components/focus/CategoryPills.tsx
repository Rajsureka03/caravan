'use client';
import { FOCUS_LABEL, type FocusCategory, type RankedCategory } from '@caravan/shared';

/** Primary category first ("Best match"), then 2–3 others. One tap switches; arrow keys move between pills. */
export function CategoryPills({ ranked, selected, onSelect }: { ranked: RankedCategory[]; selected: FocusCategory | null; onSelect: (c: FocusCategory) => void }) {
  if (!ranked.length) return null;
  const move = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = ranked.findIndex(r => r.category === selected), n = ranked[(i + (e.key === 'ArrowRight' ? 1 : ranked.length - 1)) % ranked.length];
    if (n) { e.preventDefault(); onSelect(n.category); }
  };
  return (
    <div role="tablist" aria-label="Matching categories" onKeyDown={move} className="flex gap-2 overflow-x-auto py-0.5 [scrollbar-width:none]">
      {ranked.map((r, i) => {
        const on = r.category === selected;
        return (
          <button key={r.category} type="button" role="tab" aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onSelect(r.category)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold text-white transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93C5FD] motion-reduce:transition-none ${on ? 'border-white/20 bg-[#1E3A6E]' : 'border-white/15 bg-[#132342] hover:bg-[#1A2E56]'}`}>
            {FOCUS_LABEL[r.category]}
            {i === 0 && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold">Best match</span>}
            <span className="text-xs tabular-nums text-white/70">{r.nearby ? 'Nearby' : r.count > 99 ? '99+' : r.count}</span>
          </button>
        );
      })}
    </div>
  );
}
