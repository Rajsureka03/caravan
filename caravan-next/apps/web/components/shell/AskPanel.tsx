'use client';
import { Suspense, useEffect, useRef, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';
import { AskSection } from '@/components/sections/AskSection';
import { apple } from '../motion/primitives';
import { AskCaravanFAB } from '@/components/nav/AskCaravanFAB';

function subscribeLg(cb: () => void) { const m = matchMedia('(min-width: 1024px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }
export const useLg = () => useSyncExternalStore(subscribeLg, () => matchMedia('(min-width: 1024px)').matches, () => false);

/** Ask AI belongs to every page except the Ask page itself (already the full conversation) and Sign in / Sign up. */
export const askPage = (path: string) => path.startsWith('/chat') || path.startsWith('/askcaravan') || path.startsWith('/signin') || path.startsWith('/signup');

/** Room the page leaves at the bottom while the drawer is open, so its last lines can scroll up above it. */
export const ASK_DRAWER_ROOM = 'pb-[calc(clamp(280px,34vh,45vh)+1rem)] lg:pb-[calc(clamp(280px,34vh,45vh)+1rem)]';

/**
 * Ask Caravan drawer (Dec 16, 2026, Raj): the Ask Caravan button opens the same conversation as the Ask page (one store,
 * one backend: universal search at /api/search) in a frosted drawer over the bottom third of the screen (34vh, 280px
 * to 45vh), on phones and computers alike. It doesn't block the page: no backdrop, no scroll lock, no focus trap, and
 * the page adds matching bottom padding (ASK_DRAWER_ROOM) so everything above stays readable and scrollable. Fixed
 * header, the conversation scrolls inside, the input stays pinned at the bottom. Escape or × closes it and focus goes
 * back to the button that opened it.
 */
export function AskPanel({ open, onOpen, onClose }: { open: boolean; onOpen: () => void; onClose: () => void }) {
  const path = usePathname() || '/';
  const panel = useRef<HTMLElement>(null), opener = useRef<HTMLElement | null>(null), fab = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const hidden = askPage(path);
  useEffect(() => { if (hidden && open) onClose(); }, [hidden, open, onClose]);
  useEffect(() => {
    if (!open) return;
    if (!wasOpen.current) opener.current = document.activeElement as HTMLElement | null;
    wasOpen.current = true;
    const t = requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('textarea')?.focus({ preventScroll: true }));
    // Escape closes the drawer from inside it or from the page behind it (not from another dialog's field).
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const at = document.activeElement, other = at?.closest('[role="dialog"]');
      if (other && other !== panel.current) return;
      e.stopPropagation(); onClose();
    };
    document.addEventListener('keydown', key, true);
    return () => { cancelAnimationFrame(t); document.removeEventListener('keydown', key, true); };
  }, [open, onClose]);
  // After closing (Escape or ×), focus goes back to whatever opened the panel. The Ask Caravan button is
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
          <motion.aside key="ask" ref={panel} role="dialog" aria-label="Ask Caravan"
            initial={{ opacity: 0, y: 48 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 48 }} transition={apple}
            style={{ height: '34vh', minHeight: 280, maxHeight: '45vh' }}
            className="glass-float fixed inset-x-0 bottom-0 z-[1000] flex flex-col overflow-hidden rounded-b-none rounded-t-[24px] border-t border-white/15 pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_40px_-16px_rgba(0,0,0,0.6)]">
            <header className="flex shrink-0 items-center gap-2 px-4 pb-1 pt-2">
              <Sparkles size={18} aria-hidden className="text-brand" />
              <h2 className="flex-1 text-[17px] font-semibold text-ink">Ask Caravan</h2>
              <button type="button" onClick={onClose} aria-label="Close Ask Caravan" className="btn-icon"><X size={20} aria-hidden /></button>
            </header>
            <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-3 pb-3">
              <Suspense fallback={null}><AskSection variant="panel" /></Suspense>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
