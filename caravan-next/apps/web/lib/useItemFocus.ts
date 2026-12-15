'use client';
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';

/**
 * Arriving from Search or Saved with ?item=<id>: once the list has loaded, scroll that card into view and move focus to it.
 * Returns the id so the card can show a highlight ring.
 */
export function useItemFocus(ready: boolean, key = 'item') {
  const id = useSearchParams().get(key), done = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !id || done.current === id) return;
    const el = document.getElementById(`item-${id}`); if (!el) return;
    done.current = id;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => { el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); el.focus({ preventScroll: true }); });
  }, [ready, id]);
  return id;
}
