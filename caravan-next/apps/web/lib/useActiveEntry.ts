'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { rankCategories, type FocusCategory, type FocusSources, type RankedCategory } from '@caravan/shared';

/**
 * One active entry per view. Typing ranks categories live (debounced, stale runs dropped); Enter commits and wipes the
 * previous entry (prompt, answer, results); Esc clears the box, and Esc on an empty box clears the committed entry.
 * `load` may be async (e.g. a server search); its AbortSignal is aborted as soon as a newer keystroke arrives.
 */
export interface ActiveEntry { text: string; committedAt: number; category: FocusCategory | null; ranked: RankedCategory[] }
export interface UseActiveEntryOptions {
  sources?: FocusSources;
  load?: (q: string, signal: AbortSignal) => Promise<FocusSources>;
  debounceMs?: number;              // 150–250 recommended
  lock?: FocusCategory;             // section pages rank only their own category
  onCommit?: (entry: ActiveEntry) => void;
}

export function useActiveEntry({ sources, load, debounceMs = 180, lock, onCommit }: UseActiveEntryOptions) {
  const [draft, setDraft] = useState('');
  const [live, setLive] = useState<RankedCategory[]>([]);
  const [selected, setSelected] = useState<FocusCategory | null>(null);
  const [entry, setEntry] = useState<ActiveEntry | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);   // a failed async load: shown with Retry, cleared by the next keystroke
  const [nonce, setNonce] = useState(0);
  const run = useRef(0), ctrl = useRef<AbortController | null>(null), timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = useCallback(() => { if (timer.current) clearTimeout(timer.current); ctrl.current?.abort(); ctrl.current = null; }, []);

  useEffect(() => {
    cancel(); const id = ++run.current, q = draft.trim();
    if (q.length < 2) { setLive([]); setPending(false); setError(null); return; }
    setPending(true); setError(null);
    timer.current = setTimeout(async () => {
      let src = sources ?? {};
      if (load) { const c = new AbortController(); ctrl.current = c;
        try { src = await load(q, c.signal); } catch (e) { if ((e as Error).name === 'AbortError') return; if (id === run.current) setError(e as Error); src = sources ?? {}; } }
      if (id !== run.current) return;   // a newer keystroke won
      const ranked = rankCategories(q, src, lock ? { only: lock } : {});
      setLive(ranked); setSelected(s => (s && ranked.some(r => r.category === s) ? s : ranked[0]?.category ?? null)); setPending(false);
    }, debounceMs);
    return cancel;
  }, [draft, sources, load, debounceMs, lock, cancel, nonce]);
  const retry = useCallback(() => setNonce(n => n + 1), []);

  const commit = useCallback((category?: FocusCategory) => {
    const q = draft.trim(); if (!q) return;
    cancel(); run.current++;
    const next: ActiveEntry = { text: q, committedAt: Date.now(), category: category ?? selected ?? live[0]?.category ?? null, ranked: live };
    setEntry(next);                     // full wipe: the previous entry is replaced, never stacked
    setDraft(''); setLive([]); setPending(false);
    onCommit?.(next);
  }, [draft, selected, live, cancel, onCommit]);

  const clear = useCallback(() => { cancel(); run.current++; setDraft(''); setLive([]); setSelected(null); setEntry(null); setPending(false); setError(null); }, [cancel]);

  const onKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    else if (e.key === 'Escape') { e.preventDefault(); if (draft) { cancel(); run.current++; setDraft(''); setLive([]); } else clear(); }
  }, [commit, clear, cancel, draft]);

  return { draft, setDraft, live, selected, setSelected, entry, pending, error, retry, commit, clear, onKeyDown, typing: draft.trim().length >= 2 };
}
