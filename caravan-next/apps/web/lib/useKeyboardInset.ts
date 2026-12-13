'use client';
import { useEffect } from 'react';

/**
 * Sets `--kb` on <html> to the height the on-screen keyboard covers (visualViewport), so a docked composer can sit
 * above it. No-op on desktop and in browsers without visualViewport. Same approach as prototype-v2's akKeyboard.
 */
export function useKeyboardInset() {
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null; if (!vv) return;
    const root = document.documentElement; let last = -1;
    const f = () => { const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)); if (kb !== last) { last = kb; root.style.setProperty('--kb', `${kb}px`); } };
    vv.addEventListener('resize', f); vv.addEventListener('scroll', f); f();
    return () => { vv.removeEventListener('resize', f); vv.removeEventListener('scroll', f); root.style.removeProperty('--kb'); };
  }, []);
}
