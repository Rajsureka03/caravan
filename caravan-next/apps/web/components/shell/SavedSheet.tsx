'use client';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, X } from 'lucide-react';
import { SAVED_LABEL, useSaved, type SavedKind } from '@/lib/saved';
import { apple } from '../motion/primitives';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useToast } from './Toast';

const ORDER: SavedKind[] = ['place', 'listing', 'event', 'feed'];

/** Everything bookmarked across Caravan, grouped. Kept on this device; removing offers Undo. */
export function SavedSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { items, remove, toggle } = useSaved(), toast = useToast();
  return (
    <GlassSheet open={open} onClose={onClose} title="Saved" description="Saved on this device only.">
      {!items.length ? (
        <div className="grid justify-items-center gap-3 py-10 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-soft text-brand" aria-hidden><Bookmark size={24} /></span>
          <p className="max-w-xs text-[15px] text-ink-soft">Nothing saved yet. Tap the bookmark on a place, listing, event or post to keep it here.</p>
        </div>
      ) : (
        <div className="grid gap-5">
          {ORDER.map(kind => {
            const list = items.filter(i => i.kind === kind);
            if (!list.length) return null;
            return (
              <section key={kind} aria-labelledby={`sv-${kind}`}>
                <h3 id={`sv-${kind}`} className="mb-2 text-[13px] font-semibold text-ink-soft">{SAVED_LABEL[kind]} <span className="tabular-nums">({list.length})</span></h3>
                <ul className="grid gap-2">
                  <AnimatePresence initial={false}>
                    {list.map(i => (
                      <motion.li key={i.id} layout exit={{ opacity: 0, x: 24 }} transition={apple} className="glass flex items-center gap-1 rounded-2xl py-1 pl-4 pr-1">
                        <Link href={i.href} onClick={onClose} className="grid min-h-12 min-w-0 flex-1 content-center rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
                          <span className="truncate text-[15px] font-semibold text-ink">{i.title}</span>
                          {i.meta && <span className="truncate text-[13px] text-ink-faint">{i.meta}</span>}
                        </Link>
                        <button type="button" className="btn-icon" aria-label={`Remove ${i.title} from Saved`}
                          onClick={() => { remove(i.kind, i.id); toast('Removed from Saved', { label: 'Undo', run: () => toggle(i) }); }}>
                          <X size={18} aria-hidden />
                        </button>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </GlassSheet>
  );
}
