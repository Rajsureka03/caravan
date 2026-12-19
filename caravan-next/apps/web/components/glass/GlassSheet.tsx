'use client';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { apple } from '../motion/primitives';

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

function subscribeWide(cb: () => void) { const m = matchMedia('(min-width: 768px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }
// Dec 19, 2026: always the phone bottom sheet; the app is a phone-width column on every screen.
const useWide = () => useSyncExternalStore(subscribeWide, () => false, () => false);

/**
 * Glass sheet: a bottom sheet on phones, a floating side drawer (or centred dialog) from 768px.
 * Portalled to <body> so a tilted SpatialGlassCard never becomes its containing block. Modal: focus is trapped,
 * Escape and the scrim close it, page scroll is locked, and focus returns to whatever opened it.
 * Motion is transform + opacity on the Apple spring; MotionConfig reducedMotion="user" turns the slide into a fade.
 */
export function GlassSheet({ open, onClose, title, description, children, footer, variant = 'drawer', initialFocus }: {
  open: boolean; onClose: () => void; title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode;
  /** drawer: right side on desktop. dialog: centred card on desktop. Both are bottom sheets on phones. */
  variant?: 'drawer' | 'dialog';
  /** CSS selector inside the sheet to focus first (default: the first focusable control after the close button). */
  initialFocus?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const wide = useWide(), panel = useRef<HTMLDivElement>(null), opener = useRef<HTMLElement | null>(null);
  const id = useId(), titleId = `${id}-t`, descId = `${id}-d`;
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    const html = document.documentElement, prev = html.style.overflow;
    html.style.overflow = 'hidden';
    const t = requestAnimationFrame(() => {
      const root = panel.current; if (!root) return;
      const first = (initialFocus && root.querySelector<HTMLElement>(initialFocus)) || root.querySelectorAll<HTMLElement>(FOCUSABLE)[1] || root;
      first.focus({ preventScroll: true });
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab' || !panel.current) return;
      const list = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null);
      if (!list.length) return;
      const a = list[0]!, z = list[list.length - 1]!;
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      cancelAnimationFrame(t); document.removeEventListener('keydown', onKey, true); html.style.overflow = prev;
      const o = opener.current; if (o && document.contains(o)) o.focus({ preventScroll: true });
    };
  }, [open, onClose, initialFocus]);

  if (!mounted) return null;
  const from = wide ? (variant === 'drawer' ? { x: '108%', y: 0, scale: 1 } : { x: 0, y: 24, scale: 0.97 }) : { x: 0, y: '100%', scale: 1 };
  const place = wide
    ? variant === 'drawer' ? 'right-3 top-3 bottom-3 w-[min(440px,calc(100vw-1.5rem))] rounded-[28px]'
      : 'left-1/2 top-1/2 w-[min(520px,calc(100vw-2rem))] max-h-[min(720px,calc(100dvh-4rem))] -translate-x-1/2 -translate-y-1/2 rounded-[28px]'
    : 'inset-x-0 bottom-0 mx-auto max-h-[88dvh] w-full max-w-[430px] rounded-t-[28px] pb-[env(safe-area-inset-bottom)]';

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50" key="sheet">
          <motion.div aria-hidden className="absolute inset-0 glass-scrim" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
          {/* The wrapper holds static centring transforms; the motion child animates its own transform. */}
          <div className={`absolute flex flex-col ${place}`} style={{ pointerEvents: 'none' }}>
            <motion.div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descId : undefined} tabIndex={-1}
              initial={{ opacity: 0, ...from }} animate={{ opacity: 1, x: 0, y: 0, scale: 1 }} exit={{ opacity: 0, ...from }} transition={apple}
              className={`glass-float pointer-events-auto flex min-h-0 w-full flex-col overflow-hidden rounded-[inherit] [--sg-r:28px] [--sg-pad:20px] focus:outline-none ${wide && variant === 'drawer' ? 'flex-1' : 'shrink'}`}>
              {!wide && <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-ink/15" />}
              <header className="flex shrink-0 items-start gap-3 px-5 pb-2 pt-4">
                <div className="min-w-0 flex-1">
                  <h2 id={titleId} className="text-[20px] font-semibold leading-tight tracking-display text-ink [overflow-wrap:anywhere]">{title}</h2>
                  {description && <div id={descId} className="mt-1 text-sm text-ink-soft">{description}</div>}
                </div>
                <button type="button" onClick={onClose} aria-label="Close" className="btn-icon -mr-2 -mt-1"><X size={20} aria-hidden /></button>
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
              {footer && <div className="shrink-0 border-t glass-card px-5 py-3">{footer}</div>}
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
