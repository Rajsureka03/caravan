'use client';
import { Suspense, useEffect, useRef, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Maximize2, Sparkles, X } from 'lucide-react';
import { AskSection } from '@/components/sections/AskSection';
import { apple } from '../motion/primitives';
import { AskCaravanFAB } from '@/components/nav/AskCaravanFAB';

function subscribeLg(cb: () => void) { const m = matchMedia('(min-width: 1024px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }
export const useLg = () => useSyncExternalStore(subscribeLg, () => matchMedia('(min-width: 1024px)').matches, () => false);

/** Ask AI belongs to every page except the Ask page itself (already the full conversation) and Sign in / Sign up. */
export const askPage = (path: string) => path.startsWith('/chat') || path.startsWith('/ask') || path.startsWith('/signin') || path.startsWith('/signup');

/**
 * Ask AI on every page (Dec 14, 2026 migration): a right-side panel with the same conversation as the Ask page (one store,
 * one backend: universal search at /api/search). From 1024px it docks beside the page and the page stays usable; on smaller
 * screens it covers the screen like a sheet. Escape or × closes it and focus goes back to the button that opened it (the Ask Caravan
 * button when it was the opener). On phones it is a modal dialog and Tab stays inside it.
 */
export function AskPanel({ open, onOpen, onClose }: { open: boolean; onOpen: () => void; onClose: () => void }) {
  const path = usePathname() || '/', lg = useLg();
  const panel = useRef<HTMLElement>(null), opener = useRef<HTMLElement | null>(null), fab = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const hidden = askPage(path);
  useEffect(() => { if (hidden && open) onClose(); }, [hidden, open, onClose]);
  useEffect(() => {
    if (!open) return;
    // Remember who opened the panel, once per opening (this effect also re-runs when the width crosses 1024px).
    if (!wasOpen.current) opener.current = document.activeElement as HTMLElement | null;
    wasOpen.current = true;
    const t = requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('textarea')?.focus({ preventScroll: true }));
    const key = (e: KeyboardEvent) => {
      const p = panel.current;
      if (!p) return;
      if (e.key === 'Escape' && p.contains(document.activeElement)) { e.stopPropagation(); onClose(); return; }
      // On phones the panel is a modal dialog: Tab and Shift+Tab stay inside it (Dec 16, 2026 audit).
      if (e.key === 'Tab' && !lg) {
        const items = Array.from(p.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'))
          // Only what Tab can really reach: enabled (Framer adds tabindex=0 even to a disabled button), drawn, not
          // visibility:hidden, not inside an inert/aria-hidden part.
          .filter(el => el === document.activeElement || (!el.matches(':disabled') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[inert],[aria-hidden="true"]')));
        if (!items.length) return;
        const first = items[0]!, last = items[items.length - 1]!, at = document.activeElement as HTMLElement | null;
        if (!at || !p.contains(at)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', key, true);
    const html = document.documentElement, prev = html.style.overflow;
    if (!lg) html.style.overflow = 'hidden';
    return () => { cancelAnimationFrame(t); document.removeEventListener('keydown', key, true); html.style.overflow = prev; };
  }, [open, onClose, lg]);
  // After closing (Escape, ×, or the Chat link), focus goes back to whatever opened the panel. The Ask Caravan button is
  // unmounted while the panel is open, so when it was the opener, the freshly mounted button takes the focus instead.
  useEffect(() => {
    if (open || !wasOpen.current) return;
    wasOpen.current = false;
    const o = opener.current; opener.current = null;
    const t = requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body && !panel.current?.contains(document.activeElement)) return; // user already moved on (e.g. a link)
      const target = o && document.contains(o) ? o : fab.current;
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(t);
  }, [open]);
  if (hidden) return null;
  return (
    <>
      <AnimatePresence>
        {!open && (
          <AskCaravanFAB key="fab" ref={fab} onOpen={onOpen} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {open && (
          <motion.aside key="ask" ref={panel} role={lg ? 'complementary' : 'dialog'} aria-modal={lg ? undefined : true} aria-label="Ask Caravan"
            initial={{ opacity: 0, x: lg ? 40 : 0, y: lg ? 0 : 40 }} animate={{ opacity: 1, x: 0, y: 0 }} exit={{ opacity: 0, x: lg ? 40 : 0, y: lg ? 0 : 40 }} transition={apple}
            className={`glass-float fixed z-50 flex flex-col overflow-hidden ${lg ? 'bottom-3 right-3 top-3 w-[420px] rounded-[28px]' : 'inset-0 rounded-none pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]'}`}>
            <header className="flex shrink-0 items-center gap-2 px-4 pb-1 pt-3">
              <Sparkles size={18} aria-hidden className="text-brand" />
              <h2 className="flex-1 text-[17px] font-semibold text-ink">Ask Caravan</h2>
              <Link href="/chat/" onClick={onClose} aria-label="Open Ask Caravan in Chat" className="btn-icon"><Maximize2 size={18} aria-hidden /></Link>
              <button type="button" onClick={onClose} aria-label="Close Ask Caravan" className="btn-icon"><X size={20} aria-hidden /></button>
            </header>
            <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">
              <Suspense fallback={null}><AskSection variant="panel" /></Suspense>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
