'use client';
import { useId } from 'react';
import type { FocusCategory, FocusItem, FocusSources } from '@caravan/shared';
import { useActiveEntry, type ActiveEntry } from '@/lib/useActiveEntry';
import { CategoryPills } from './CategoryPills';
import { FocusResults } from './FocusResults';

/**
 * The single-focus stage used on every page with a prompt or search box.
 * Phones (<768px): results at the top, the input docked at the bottom within thumb reach, safe-area aware.
 * Desktop (≥768px): one centred column (max 42rem), input above results; no side columns, no long stacks.
 */
export function FocusStage({ sources, load, lock, placeholder = 'Ask anything', onOpen, renderEntry }: {
  sources?: FocusSources; load?: (q: string, s: AbortSignal) => Promise<FocusSources>; lock?: FocusCategory; placeholder?: string;
  onOpen?: (c: FocusCategory, item: FocusItem) => void; renderEntry?: (e: ActiveEntry) => React.ReactNode;
}) {
  const f = useActiveEntry({ sources, load, lock }), inputId = useId();
  return (
    <section className="mx-auto flex min-h-[calc(100dvh-8rem)] w-full max-w-2xl flex-col gap-3 text-white md:min-h-0">
      <div aria-live="polite" className="order-1 grid gap-3 md:order-2">
        {f.typing ? (
          <>
            <CategoryPills ranked={f.live} selected={f.selected} onSelect={f.setSelected} />
            {f.pending && !f.live.length ? <p className="text-sm text-white/70">Looking…</p>
              : <FocusResults ranked={f.live} selected={f.selected} query={f.draft.trim()} onOpen={(c, it) => { f.commit(c); onOpen?.(c, it); }} />}
          </>
        ) : f.entry ? (
          <div className="grid gap-3">
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-[15px] font-semibold">{f.entry.text}</p>
              <button type="button" onClick={f.clear} className="min-h-11 shrink-0 rounded-full border border-white/15 bg-[#132342] px-4 text-sm font-semibold hover:bg-[#1A2E56]">Clear</button>
            </div>
            {renderEntry?.(f.entry)}
          </div>
        ) : null}
      </div>
      <form role="search" onSubmit={e => { e.preventDefault(); f.commit(); }}
        className="order-2 mt-auto sticky bottom-[max(.5rem,env(safe-area-inset-bottom))] flex items-center gap-2 rounded-3xl border border-white/10 bg-[#0F1B33] p-2 md:static md:order-1 md:mt-0">
        <label htmlFor={inputId} className="sr-only">{placeholder}</label>
        <input id={inputId} value={f.draft} onChange={e => f.setDraft(e.target.value)} onKeyDown={f.onKeyDown} placeholder={placeholder}
          autoComplete="off" enterKeyHint="search"
          className="min-h-11 min-w-0 flex-1 rounded-full border border-white/15 bg-[#0D162B] px-4 text-[15px] text-white placeholder:text-white/55 focus:border-[#93C5FD]/60 focus:outline-none focus:ring-2 focus:ring-blue-500/50" />
        <button type="submit" disabled={!f.draft.trim()}
          className="min-h-11 rounded-full border border-white/20 bg-[#1B325E] px-4 text-sm font-semibold text-white disabled:opacity-50">Enter</button>
      </form>
    </section>
  );
}
