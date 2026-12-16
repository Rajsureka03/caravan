'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, type Transition } from 'framer-motion';

/** iOS detent spring for the sheet and its backdrop. */
export const detent: Transition = { type: 'spring', stiffness: 400, damping: 34, mass: 0.9 };

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Bottom sheet for the profile (Edit, Privacy): 36x5 grabber, Cancel / title / Done. Drag the grabber or header down to
 * cancel. Modal: focus trapped, Escape cancels, page scroll locked, focus returns to the opener. Portalled to <body>.
 */
export function ProfileSheet({ open, title, onCancel, onDone, children }: {
  open: boolean; title: string; onCancel: () => void; onDone: () => void; children: ReactNode;
}) {
  const [mounted, setMounted] = useState(false);
  const panel = useRef<HTMLDivElement>(null), opener = useRef<HTMLElement | null>(null);
  const drag = useDragControls(), id = useId();
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    const html = document.documentElement, prev = html.style.overflow;
    html.style.overflow = 'hidden';
    const t = requestAnimationFrame(() => {
      const root = panel.current; if (!root) return;
      (root.querySelector<HTMLElement>('[data-autofocus]') ?? root.querySelectorAll<HTMLElement>(FOCUSABLE)[2] ?? root).focus({ preventScroll: true });
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onCancel(); return; }
      if (e.key !== 'Tab' || !panel.current) return;
      const els = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      const first = els[0], last = els[els.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { cancelAnimationFrame(t); document.removeEventListener('keydown', onKey); html.style.overflow = prev; opener.current?.focus?.({ preventScroll: true }); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="pf-sheet-root fixed inset-0 z-50">
          <motion.div aria-hidden className="absolute inset-0 backdrop-blur-sm" style={{ background: 'var(--pf-scrim)' }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={detent} onClick={onCancel} />
          <motion.div ref={panel} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}
            className="pf-sheet absolute inset-x-0 bottom-0 mx-auto flex max-h-[min(88dvh,760px)] w-full max-w-[560px] flex-col rounded-t-[28px] sm:bottom-4 sm:rounded-[28px]"
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={detent}
            drag="y" dragListener={false} dragControls={drag} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.7 }}
            onDragEnd={(_, i) => { if (i.offset.y > 110 || i.velocity.y > 600) onCancel(); }}>
            <div className="shrink-0 cursor-grab touch-none select-none active:cursor-grabbing" onPointerDown={e => drag.start(e)}>
              <div className="flex justify-center pt-2"><span aria-hidden className="h-[5px] w-9 rounded-full" style={{ background: 'var(--pf-ink3)', opacity: 0.5 }} /></div>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center px-2 pb-1">
                <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={onCancel} className="pf-ink2 pf-focus min-h-11 justify-self-start rounded-full px-3 text-[17px]">Cancel</motion.button>
                <h2 id={`${id}-t`} className="pf-ink text-[17px] font-semibold">{title}</h2>
                <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={onDone} className="pf-ink pf-focus min-h-11 justify-self-end rounded-full px-3 text-[17px] font-semibold">Done</motion.button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** iOS switch: 51x31 track inside a 44px-tall row. role=switch; state shown by knob position and fill, not colour alone. */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className="pf-focus flex min-h-11 w-full items-center justify-between gap-4 rounded-xl px-4 text-left">
      <span className="pf-ink text-[16px]">{label}</span>
      <span aria-hidden className="relative h-[31px] w-[51px] shrink-0 rounded-full border transition-colors duration-200"
        style={{ background: checked ? 'var(--pf-primary)' : 'var(--pf-chip-on)', borderColor: 'var(--pf-edge)' }}>
        <motion.span layout transition={detent} className="absolute top-[2px] h-[25px] w-[25px] rounded-full shadow-[0_2px_6px_rgb(0_0_0/0.25)]"
          style={{ left: checked ? 22 : 2, background: checked ? 'var(--pf-on-primary)' : '#FFFFFF' }} />
      </span>
    </button>
  );
}
