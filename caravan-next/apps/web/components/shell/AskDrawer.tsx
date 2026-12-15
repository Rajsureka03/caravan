'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUp, Info, Search, ShieldAlert, Sparkles } from 'lucide-react';
import { DSO_NOTE, GUIDE_DISCLAIMER, SUGGESTED_PROMPTS, matchGuide, type Guide } from '@/lib/samples/guides';
import { findSensitive } from '@/lib/sensitive';
import { apple } from '../motion/primitives';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useShell } from './Shell';

interface Turn { id: number; q: string; guide: Guide | null }

/**
 * Ask Caravan: a floating glass assistant drawer. Answers come from Caravan's own peer guides (housing, banking basics,
 * transit, arrival, phone, food) and always say they're guidance, not legal or immigration advice. Text that looks like an
 * ID, visa, bank or card number is stopped before it's "sent" and is never shown back.
 */
export function AskDrawer({ open, initial, onClose }: { open: boolean; initial?: string; onClose: () => void }) {
  const [draft, setDraft] = useState(''), [turns, setTurns] = useState<Turn[]>([]), [warn, setWarn] = useState<string | null>(null);
  const shell = useShell(), end = useRef<HTMLDivElement>(null), n = useRef(0);

  const ask = (raw: string) => {
    const q = raw.trim(); if (!q) return;
    const bad = findSensitive(q);
    if (bad) { setWarn(bad); return; }
    setWarn(null); setDraft('');
    setTurns(t => [...t, { id: ++n.current, q, guide: matchGuide(q) }]);
  };
  useEffect(() => { if (open && initial) ask(initial); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open, initial]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [turns.length]);

  return (
    <GlassSheet open={open} onClose={onClose} title="Ask Caravan" initialFocus="#ask-q"
      description={<span className="inline-flex items-start gap-1.5"><Info size={16} aria-hidden className="mt-0.5 shrink-0" />{GUIDE_DISCLAIMER}</span>}
      footer={
        <form onSubmit={e => { e.preventDefault(); ask(draft); }} className="grid gap-2">
          <AnimatePresence initial={false}>
            {warn && (
              <motion.p key="warn" role="alert" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={apple}
                className="flex items-start gap-2 rounded-2xl border border-warm/25 bg-warm-soft px-3 py-2 text-sm text-warm">
                <ShieldAlert size={18} aria-hidden className="mt-0.5 shrink-0" />
                <span>That looks like {warn}. Caravan never needs it. Remove it and ask again.</span>
              </motion.p>
            )}
          </AnimatePresence>
          <div className="flex items-end gap-2">
            <label htmlFor="ask-q" className="sr-only">Ask a question</label>
            <textarea id="ask-q" value={draft} rows={1} maxLength={300} placeholder="Ask about housing, banking, transit…"
              onChange={e => { setDraft(e.target.value); if (warn) setWarn(null); }}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(draft); } }}
              className="field max-h-32 min-h-12 flex-1 resize-none rounded-3xl px-4 py-3 text-base md:text-[15px]" />
            <button type="submit" aria-label="Ask" disabled={!draft.trim()}
              className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand text-zinc-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.22)] transition-[background-color,transform] duration-150 hover:bg-brand-hover active:scale-95 disabled:bg-paper-line disabled:text-ink-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:active:scale-100">
              <ArrowUp size={20} aria-hidden />
            </button>
          </div>
          <p className="text-xs text-ink-faint">Don’t include ID, visa, bank or card numbers. Enter sends, Shift+Enter adds a line.</p>
        </form>
      }>
      <div aria-live="polite" className="grid gap-4 pt-1">
        {!turns.length && (
          <div className="grid gap-3">
            <p className="text-[15px] text-ink-soft">Questions students ask in their first months. Pick one or type your own.</p>
            <ul className="flex flex-wrap gap-2">
              {SUGGESTED_PROMPTS.map(s => (
                <li key={s}><button type="button" onClick={() => ask(s)} className="btn-secondary h-auto min-h-11 px-4 py-2 text-left font-medium"><Sparkles size={16} aria-hidden className="shrink-0 text-brand" />{s}</button></li>
              ))}
            </ul>
          </div>
        )}
        {turns.map(t => (
          <motion.article key={t.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={apple} className="grid gap-2">
            <p className="ml-auto max-w-[85%] rounded-3xl rounded-br-lg glass-pill px-4 py-2.5 text-[15px] !text-zinc-100 [background-color:var(--gp-fill-on)] [border-color:var(--gp-edge-on)] [overflow-wrap:anywhere]">{t.q}</p>
            {t.guide ? (
              <div className="glass rounded-3xl rounded-bl-lg p-4 [--sg-r:24px] [--sg-pad:16px]">
                <h3 className="text-[17px] font-semibold text-ink">{t.guide.title}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{t.guide.summary}</p>
                <ol className="mt-3 grid list-decimal gap-1.5 pl-5 text-[15px] leading-relaxed text-ink marker:font-semibold marker:text-brand">
                  {t.guide.steps.map(s => <li key={s}>{s}</li>)}
                </ol>
                {t.guide.id === 'visa' || t.guide.id === 'banking' ? <p className="mt-3 rounded-nested bg-brand-soft px-3 py-2 text-sm text-brand-ink">{DSO_NOTE}</p> : null}
                {t.guide.related?.length ? (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {t.guide.related.map(r => <li key={r.href}><Link href={r.href} onClick={onClose} className="btn-secondary h-11 px-4 font-medium text-brand">{r.label}</Link></li>)}
                  </ul>
                ) : null}
              </div>
            ) : (
              <div className="glass rounded-3xl rounded-bl-lg p-4">
                <p className="text-[15px] leading-relaxed text-ink">I don’t have a guide for that yet. Caravan’s posts, events, places and listings might cover it.</p>
                <button type="button" onClick={() => shell.openSearch(t.q)} className="btn-secondary mt-3 h-11 px-4 font-medium text-brand"><Search size={16} aria-hidden />Search Caravan for this</button>
              </div>
            )}
          </motion.article>
        ))}
        <div ref={end} />
      </div>
    </GlassSheet>
  );
}
