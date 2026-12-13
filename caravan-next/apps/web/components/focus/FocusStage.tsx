'use client';
import { useId, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { hudIn } from '../motion/primitives';
import type { FocusCategory, FocusItem, FocusSources } from '@caravan/shared';
import { useActiveEntry, type ActiveEntry } from '@/lib/useActiveEntry';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { CategoryPills } from './CategoryPills';
import { FocusResults, FocusSkeleton } from './FocusResults';

const ring = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93C5FD]';
const press = 'transition-[background-color,transform,opacity] duration-150 active:scale-[.97] motion-reduce:transition-none motion-reduce:active:scale-100';
const secBtn = `inline-flex min-h-12 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#132342] px-4 text-sm font-semibold text-white hover:bg-[#1A2E56] ${ring} ${press}`;

/**
 * The single-focus stage used on every page with a prompt or search box.
 * Phones (<768px): results above, the composer docked at the bottom in thumb reach. It clears the safe area, any bottom
 * nav (`--cv-dock`) and the on-screen keyboard (`--kb`, from useKeyboardInset).
 * Desktop (≥768px): one centred column (max 42rem), composer above results.
 * States: idle (suggestions), typing (pills + results, skeleton while loading, error with Retry), committed entry.
 */
export function FocusStage({ sources, load, lock, placeholder = 'Ask anything', suggestions = [], onOpen, renderEntry }: {
  sources?: FocusSources; load?: (q: string, s: AbortSignal) => Promise<FocusSources>; lock?: FocusCategory; placeholder?: string;
  suggestions?: string[]; onOpen?: (c: FocusCategory, item: FocusItem) => void; renderEntry?: (e: ActiveEntry) => React.ReactNode;
}) {
  useKeyboardInset();
  const f = useActiveEntry({ sources, load, lock }), uid = useId(), inputId = `${uid}-q`, panelId = `${uid}-panel`, tabBase = `${uid}-tab`;
  const box = useRef<HTMLInputElement>(null);
  const empty = !f.draft.trim();
  const ask = (q: string) => { f.setDraft(q); box.current?.focus(); };
  return (
    <section className="mx-auto flex min-h-[calc(100dvh-10rem)] w-full max-w-2xl flex-col gap-4 text-white md:min-h-0">
      <div aria-live="polite" aria-busy={f.pending} className="order-1 grid min-w-0 gap-3 md:order-2">
        {f.typing ? (
          <>
            <CategoryPills ranked={f.live} selected={f.selected} onSelect={f.setSelected} panelId={panelId} idBase={tabBase} />
            <AnimatePresence>{f.error ? (
              <motion.div key="err" role="alert" {...hudIn} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#F87171]/40 bg-[#2A1220] px-4 py-3 text-sm">
                <p className="min-w-0 flex-1">Couldn’t reach live results. Showing what’s saved on this device.</p>
                <button type="button" onClick={f.retry} className={secBtn}>Retry</button>
              </motion.div>
            ) : null}</AnimatePresence>
            {f.pending && !f.live.length ? <><span className="sr-only">Looking…</span><FocusSkeleton /></>
              : <div className={f.pending ? 'opacity-60 transition-opacity motion-reduce:transition-none' : undefined}>
                  <FocusResults ranked={f.live} selected={f.selected} query={f.draft.trim()} panelId={panelId} labelledBy={tabBase}
                    onOpen={(c, it) => { f.commit(c); onOpen?.(c, it); }} />
                </div>}
          </>
        ) : f.entry ? (
          <div className="grid min-w-0 gap-3">
            <div className="flex items-start justify-between gap-3">
              <h2 className="min-w-0 pt-3 text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">{f.entry.text}</h2>
              <button type="button" onClick={f.clear} className={secBtn}>Clear</button>
            </div>
            {renderEntry?.(f.entry)}
          </div>
        ) : suggestions.length ? (
          <div className="grid gap-2">
            <p className="text-sm text-white/75">Try one of these, or type your own.</p>
            <ul className="flex flex-wrap gap-2">
              {suggestions.map(s => <li key={s}><button type="button" onClick={() => ask(s)} className={`${secBtn} max-w-full text-left [overflow-wrap:anywhere]`}>{s}</button></li>)}
            </ul>
          </div>
        ) : null}
      </div>
      <form role="search" onSubmit={e => { e.preventDefault(); f.commit(); }}
        style={{ bottom: 'calc(max(var(--kb, 0px), var(--cv-dock, 0px)) + max(.5rem, env(safe-area-inset-bottom)))' }}
        className="sticky z-10 order-2 mt-auto flex items-center gap-2 rounded-3xl border border-white/10 bg-[#0F1B33] p-2 shadow-[0_-8px_24px_rgba(8,14,30,.6)] md:static md:order-1 md:mt-0 md:shadow-none">
        <label htmlFor={inputId} className="sr-only">{placeholder}</label>
        <div className="relative min-w-0 flex-1">
          <input ref={box} id={inputId} value={f.draft} onChange={e => f.setDraft(e.target.value)} onKeyDown={f.onKeyDown} placeholder={placeholder}
            autoComplete="off" enterKeyHint="search" maxLength={300}
            className="min-h-12 w-full min-w-0 rounded-full border border-white/15 bg-[#0D162B] py-0 pl-4 pr-12 text-base text-white placeholder:text-white/60 focus:border-[#93C5FD]/60 focus:outline-none focus:ring-2 focus:ring-[#93C5FD]/50 md:text-[15px]" />
          {!empty && (
            <button type="button" aria-label="Clear what you typed" onClick={() => { f.setDraft(''); box.current?.focus(); }}
              className={`absolute right-0 top-0 grid h-12 w-12 place-items-center rounded-full text-lg text-white/75 hover:text-white ${ring}`}>×</button>
          )}
        </div>
        <button type="submit" disabled={empty} aria-disabled={empty} aria-label="Send"
          className={`grid h-12 min-w-12 shrink-0 place-items-center rounded-full border border-[#93C5FD]/40 bg-[#1E3A6E] px-3 text-sm font-semibold text-white hover:bg-[#25467F] disabled:cursor-default disabled:border-white/10 disabled:bg-[#132342] disabled:opacity-50 md:px-4 ${ring} ${press}`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="md:hidden"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          <span className="hidden md:inline">Enter</span>
        </button>
      </form>
      <p className="order-3 hidden text-xs text-white/60 md:block">Enter answers in the highlighted category. Esc clears.</p>
    </section>
  );
}
