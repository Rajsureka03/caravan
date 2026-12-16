'use client';
import { useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { apple, press } from '@/components/motion/primitives';
import { DiscoverHub } from '@/components/discover/DiscoverHub';
import { createLocalStore } from '@/lib/localStore';

// Folded by default (Dec 16, 2026 audit), so the events list is what you see first. New key: earlier visits stored `true`.
const openStore = createLocalStore<boolean>('caravan_v3_events_foryou_open_v2', false);

/**
 * Personalized event picks (for your stage + events for you) in one sideways row, placed under the Events heading and search.
 * Folded by default; one tap opens it and the choice is remembered on this device (Dec 16, 2026 audit).
 */
export function EventsForYou() {
  const router = useRouter();
  const open = openStore.use();
  return (
    <section aria-labelledby="ev-foryou" className="grid gap-3">
      <motion.button type="button" id="ev-foryou" whileTap={press} aria-expanded={open} aria-controls="ev-foryou-body" onClick={() => openStore.set(!open)}
        className="inline-flex min-h-11 items-center gap-2 justify-self-start rounded-full px-1 text-[15px] font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        Picked for you<ChevronDown size={18} aria-hidden className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </motion.button>
      {/* The fold opens and closes on the shared spring (height + opacity), so the page below glides instead of jumping. */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body" id="ev-foryou-body" className="overflow-hidden"
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={apple}>
            <DiscoverHub embedded swipe={null} openYours={() => router.push('/profile/')} />
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
