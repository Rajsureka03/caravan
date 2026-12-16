'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Smart scroll anchoring (Dec 16, 2026): new content keeps the view pinned to the bottom only while the member is already
 * there (within 80px). Once they scroll up to read, nothing yanks them; `unseen` counts items that arrived meanwhile and
 * `jump()` brings them back. Reduced motion jumps instantly.
 */
export function useStickToBottom<T extends HTMLElement>(count: number) {
  const ref = useRef<T>(null);
  const atBottom = useRef(true), seen = useRef(count);
  const [unseen, setUnseen] = useState(0), [away, setAway] = useState(false);
  const reduce = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const jump = useCallback((smooth = true) => {
    const el = ref.current; if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reduce() ? 'smooth' : 'auto' });
    atBottom.current = true; setAway(false); setUnseen(0); seen.current = count;
  }, [count]);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const on = () => {
      const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      atBottom.current = near; setAway(!near);
      if (near) setUnseen(0);
    };
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, []);
  useLayoutEffect(() => {
    if (count === seen.current) return;
    const added = count - seen.current; seen.current = count;
    if (atBottom.current) { const el = ref.current; if (el) el.scrollTop = el.scrollHeight; }
    else if (added > 0) setUnseen(u => u + added);
  }, [count]);
  return { ref, unseen, away, jump, keepPinned: () => { if (atBottom.current) { const el = ref.current; if (el) el.scrollTop = el.scrollHeight; } } };
}
