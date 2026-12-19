'use client';
import { forwardRef, useRef } from 'react';
import { motion } from 'framer-motion';
import { ChevronUp, Sparkles } from 'lucide-react';
import { apple } from '@/components/motion/primitives';

/** How far (px) or how fast (px/s) a swipe must go before it opens or closes Ask Caravan; shorter drags spring back. */
export const SWIPE_PX = 48, SWIPE_VELOCITY = 500;
/** Where Ask Caravan sits on phones: just above the bottom tab bar (bottom 0.75rem + 3.5rem tall), never over it. */
export const ABOVE_DOCK = 'calc(5.5rem + env(safe-area-inset-bottom))'; // the floating dock (16px up, 60px tall) and the raised Ask button

/**
 * Ask Caravan, collapsed, on phones (Dec 17, 2026, Raj): a slim pill just above the tab bar, so pages keep their room.
 * Swipe it up or tap it to open the drawer; Enter or Space opens it from the keyboard. Only the pill takes the gesture
 * (touch-action: none on it alone), so scrolling the page anywhere else is untouched. Computers keep the typing bar.
 */
export const AskHandle = forwardRef<HTMLButtonElement, { onOpen: () => void }>(function AskHandle({ onOpen }, ref) {
  const dragged = useRef(false);
  return (
    <div className="pointer-events-none fixed inset-x-0 z-40 flex justify-center lg:hidden" style={{ bottom: ABOVE_DOCK }}>
      <motion.button ref={ref} type="button" aria-haspopup="dialog" aria-label="Open Ask Caravan"
        initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={apple}
        drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.4, bottom: 0.05 }} dragSnapToOrigin
        onDragStart={() => { dragged.current = true; }}
        onDragEnd={(_, i) => { if (i.offset.y < -SWIPE_PX || i.velocity.y < -SWIPE_VELOCITY) onOpen(); }}
        // A drag that didn't open it is not a tap: the click that ends it is ignored.
        onClick={() => { if (dragged.current) { dragged.current = false; return; } onOpen(); }}
        style={{ touchAction: 'none' }}
        className="glass-float pointer-events-auto relative flex h-9 items-center gap-1.5 rounded-full pl-3.5 pr-3 text-[14px] font-medium text-ink before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        <Sparkles size={15} aria-hidden className="text-brand" />Ask Caravan<ChevronUp size={15} aria-hidden className="text-ink-faint" />
      </motion.button>
    </div>
  );
});
