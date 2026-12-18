'use client';
import { ASK_FILTER_EVENT, type AskFilterDetail, type AskSection } from '@/lib/askFilter';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, X } from 'lucide-react';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useShell } from '@/components/shell/Shell';
import { useToast } from '@/components/shell/Toast';
import { rpc, sayError } from '@/lib/sb';

/** Page title + one line of context + optional actions, the same on every feature page. */
export function PageHeader({ title, intro, children, switcher, compactOnPhone = false }: { title: string; intro: string; children?: ReactNode; switcher?: ReactNode; compactOnPhone?: boolean }) {
  // With a view switch (Messages ↔ Marketplace): phones stack title, switch (right-aligned), description; from `sm` the switch
  // sits at the right end of the title's own line. Other actions go on their own row under the description.
  // `compactOnPhone` (an open conversation): phones keep only the title, so the content below gets the room.
  if (switcher) return (
    <header className="grid grid-cols-1 pb-1 pt-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-4">
      <h1 className="self-center text-[28px] font-semibold leading-tight tracking-display text-ink">{title}</h1>
      <div className={`mt-2 justify-self-end sm:col-start-2 sm:row-start-1 sm:mt-0 sm:self-center ${compactOnPhone ? 'max-sm:hidden' : ''}`}>{switcher}</div>
      <p className={`mt-2 max-w-[42rem] text-[15px] text-ink-soft sm:mt-1 ${compactOnPhone ? 'max-sm:hidden' : ''}`}>{intro}</p>
      {children && <div className="mt-3 flex flex-wrap gap-2 sm:col-span-2">{children}</div>}
    </header>
  );
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 pb-1 pt-3">
      <div className="min-w-0">
        <h1 className="text-[28px] font-semibold leading-tight tracking-display text-ink">{title}</h1>
        <p className="mt-1 max-w-[42rem] text-[15px] text-ink-soft">{intro}</p>
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-2">{children}</div>}
    </header>
  );
}

/**
 * The search capsule every page uses: one Liquid Glass pill (input material: blur, 1px rim, top highlight), 44px tall,
 * search icon, and a clear button once there's text (Escape clears too). The browser's own clear control is hidden.
 */
export function SearchField({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  const box = useRef<HTMLInputElement>(null);
  return (
    <div className="relative min-w-0 flex-1">
      <label className="block">
        <span className="sr-only">{label}</span>
        <Search size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 z-[1] -translate-y-1/2 text-ink-faint" />
        <input ref={box} type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} maxLength={80}
          onKeyDown={e => { if (e.key === 'Escape' && value) { e.preventDefault(); onChange(''); } }}
          className="field h-11 w-full rounded-full pl-11 pr-12 text-base [&::-webkit-search-cancel-button]:appearance-none" />
      </label>
      <AnimatePresence>
        {value && (
          <motion.button type="button" aria-label="Clear search" onClick={() => { onChange(''); box.current?.focus(); }}
            initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} whileTap={{ scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 400, damping: 34, mass: 0.9 }}
            className="absolute right-0 top-0 z-[1] grid h-11 w-11 place-items-center rounded-full text-ink-soft hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand">
            <span aria-hidden className="grid h-5 w-5 place-items-center rounded-full bg-ink/[0.14]"><X size={13} strokeWidth={2.5} /></span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Debounced copy of a value (search boxes). */
export function useDebounced<T>(v: T, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = window.setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

export function SignInCard({ text }: { text: string }) {
  const shell = useShell();
  return (
    <div className="glass-card grid justify-items-start gap-3 rounded-xl2 px-4 py-4">
      <p className="text-[15px] text-ink-soft">{text}</p>
      <button type="button" onClick={shell.openSignIn} className="btn-secondary h-11 px-5 font-medium">Sign in</button>
    </div>
  );
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="glass-card grid justify-items-center gap-3 rounded-xl2 px-4 py-8 text-center">
      <p className="text-[15px] text-ink-soft">{children}</p>
      {action}
    </div>
  );
}

export const LinkBtn = ({ onClick, children, pressed }: { onClick: () => void; children: ReactNode; pressed?: boolean }) => (
  <button type="button" onClick={onClick} aria-pressed={pressed}
    className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-brand hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{children}</button>
);

/**
 * A direct message through the main app's send_message (the database allows it to connections, to sellers of live
 * listings and to people who already wrote to you; it refuses blocked pairs). The draft is the member's to edit.
 */
export function MessageSheet({ to, open, onClose, draft = '' }: { to: { id: string; name: string } | null; open: boolean; onClose: () => void; draft?: string }) {
  const [body, setBody] = useState(draft), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const toast = useToast();
  useEffect(() => { if (open) { setBody(draft); setErr(''); } }, [open, draft]);
  const send = async () => {
    if (!to || !body.trim()) return;
    setBusy(true); setErr('');
    try { await rpc('send_message', { p_to: to.id, p_body: body.trim() }); onClose(); toast(`Sent to ${to.name}. Replies arrive in Caravan’s Messages.`); }
    catch (e) { setErr(sayError(e, 'Couldn’t send that. Try again.')); }
    finally { setBusy(false); }
  };
  return (
    <GlassSheet open={open} onClose={onClose} title={to ? `Message ${to.name}` : 'Message'} variant="dialog" initialFocus="#msg-body"
      description="Your conversation continues in Caravan’s Messages."
      footer={<div className="flex items-center justify-end gap-2">
        <button type="button" onClick={onClose} className="btn-secondary h-11 px-4">Cancel</button>
        <button type="button" onClick={send} disabled={busy || !body.trim()} className="btn-primary h-11 px-5">{busy ? 'Sending…' : 'Send'}</button>
      </div>}>
      <label htmlFor="msg-body" className="text-sm font-medium text-ink">Message</label>
      <textarea id="msg-body" value={body} onChange={e => setBody(e.target.value)} maxLength={2000} rows={4}
        className="field mt-1.5 w-full rounded-2xl px-4 py-3 text-base" />
      {err && <p role="alert" className="mt-2 text-sm text-warm">{err}</p>}
    </GlassSheet>
  );
}

/** Keeps a page's search box in step with Ask Caravan (Dec 16, 2026): when Ask filters this section, its words land here. */
export function useAskSearch(section: AskSection, set: (q: string) => void) {
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<AskFilterDetail>).detail; if (d?.section === section) set(d.params.q ?? ''); };
    window.addEventListener(ASK_FILTER_EVENT, on);
    return () => window.removeEventListener(ASK_FILTER_EVENT, on);
  }, [section, set]);
}
