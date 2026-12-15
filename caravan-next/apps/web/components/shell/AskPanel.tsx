'use client';
import { Suspense, useEffect, useRef, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Maximize2, Sparkles, X } from 'lucide-react';
import { AskSection } from '@/components/sections/AskSection';
import { apple } from '../motion/primitives';

function subscribeLg(cb: () => void) { const m = matchMedia('(min-width: 1024px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }
export const useLg = () => useSyncExternalStore(subscribeLg, () => matchMedia('(min-width: 1024px)').matches, () => false);

/** Ask AI belongs to every page except the Ask page itself (already the full conversation) and Sign in / Sign up. */
export const askPage = (path: string) => path.startsWith('/chat') || path.startsWith('/ask') || path.startsWith('/signin') || path.startsWith('/signup');

/**
 * Ask AI on every page (Dec 14, 2026 migration): a right-side panel with the same conversation as the Ask page (one store,
 * one backend: universal search at /api/search). From 1024px it docks beside the page and the page stays usable; on smaller
 * screens it covers the screen like a sheet. Escape or × closes it and focus goes back to the button that opened it.
 */
export function AskPanel({ open, onOpen, onClose }: { open: boolean; onOpen: () => void; onClose: () => void }) {
  const path = usePathname() || '/', lg = useLg();
  const panel = useRef<HTMLElement>(null), opener = useRef<HTMLElement | null>(null);
  const hidden = askPage(path);
  useEffect(() => { if (hidden && open) onClose(); }, [hidden, open, onClose]);
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    const t = requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('textarea')?.focus({ preventScroll: true }));
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && panel.current?.contains(document.activeElement)) { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', key, true);
    const html = document.documentElement, prev = html.style.overflow;
    if (!lg) html.style.overflow = 'hidden';
    return () => { cancelAnimationFrame(t); document.removeEventListener('keydown', key, true); html.style.overflow = prev; const o = opener.current; if (o && document.contains(o)) o.focus({ preventScroll: true }); };
  }, [open, onClose, lg]);
  if (hidden) return null;
  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.button key="fab" type="button" onClick={onOpen} aria-haspopup="dialog" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={apple}
            className="glass-float fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-12 items-center gap-2 rounded-full pl-4 pr-5 text-[15px] font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            <Sparkles size={18} aria-hidden className="text-brand" />Ask AI
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {open && (
          <motion.aside key="ask" ref={panel} role={lg ? 'complementary' : 'dialog'} aria-modal={lg ? undefined : true} aria-label="Ask AI"
            initial={{ opacity: 0, x: lg ? 40 : 0, y: lg ? 0 : 40 }} animate={{ opacity: 1, x: 0, y: 0 }} exit={{ opacity: 0, x: lg ? 40 : 0, y: lg ? 0 : 40 }} transition={apple}
            className={`glass-float fixed z-50 flex flex-col overflow-hidden ${lg ? 'bottom-3 right-3 top-3 w-[420px] rounded-[28px]' : 'inset-0 rounded-none pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]'}`}>
            <header className="flex shrink-0 items-center gap-2 px-4 pb-1 pt-3">
              <Sparkles size={18} aria-hidden className="text-brand" />
              <h2 className="flex-1 text-[17px] font-semibold text-ink">Ask AI</h2>
              <Link href="/chat/" onClick={onClose} aria-label="Open the full Ask page" className="btn-icon"><Maximize2 size={18} aria-hidden /></Link>
              <button type="button" onClick={onClose} aria-label="Close Ask AI" className="btn-icon"><X size={20} aria-hidden /></button>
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
