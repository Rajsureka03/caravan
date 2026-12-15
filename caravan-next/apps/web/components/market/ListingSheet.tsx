'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MapPin, MessageCircle, ShieldCheck } from 'lucide-react';
import { LISTING_CATEGORY_LABEL, type Listing } from '@/lib/samples/listings';
import { createLocalStore } from '@/lib/localStore';
import { findSensitive } from '@/lib/sensitive';
import { apple, tap } from '../motion/primitives';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { BookmarkButton } from '../shell/BookmarkButton';
import { useToast } from '../shell/Toast';
import { CATEGORY_ICON, StatusPill, VerifiedBadge, price } from './ListingCard';
import { isPreview } from '@/lib/api';

const EMPTY: string[] = [];
export const asked = createLocalStore<string[]>('cv-market-asked-v1', EMPTY);

/** Listing detail on a spring sheet: full description, pickup, safety tips and one clear action. */
export function ListingSheet({ listing: l, open, onClose }: { listing: Listing | null; open: boolean; onClose: () => void }) {
  const sent = asked.use(), toast = useToast();
  const [note, setNote] = useState(''), [warn, setWarn] = useState<string | null>(null);
  const done = !!l && sent.includes(l.id);
  const Icon = l ? CATEGORY_ICON[l.category] : null;

  const send = () => {
    if (!l) return;
    const bad = findSensitive(note);
    if (bad) { setWarn(bad); return; }
    asked.set(prev => [...prev, l.id]); setNote(''); setWarn(null);
    toast(`Request saved for ${l.seller}. This is a sample listing, so nothing is sent.`);
  };

  return (
    <GlassSheet open={open && !!l} onClose={onClose} variant="dialog" title={l?.title ?? ''}
      description={l && <span className="flex flex-wrap items-center gap-2"><StatusPill status={l.status} />{!isPreview && <span className="text-ink-faint">Sample listing</span>}</span>}
      footer={l && (
        <div className="flex items-center gap-2">
          <BookmarkButton item={{ kind: 'listing', id: l.id, title: l.title, meta: `${price(l)} · Sample listing`, href: `/chat/?m_item=${l.id}#market` }} />
          <motion.button type="button" whileTap={done || l.status === 'sold' ? undefined : tap} disabled={done || l.status === 'sold'} onClick={send} className="btn-primary flex-1">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={done ? 'd' : 'a'} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.18 }} className="inline-flex items-center gap-2">
                {l.status === 'sold' ? 'Sold' : done ? 'Request saved ✓' : <><MessageCircle size={18} aria-hidden />Ask if it’s available</>}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </div>
      )}>
      {l && Icon && (
        <div className="grid gap-4">
          <div className="flex items-center gap-4">
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-ink/[0.06] bg-brand-soft text-brand shadow-[inset_0_1px_0_rgb(255_255_255/0.14)]" aria-hidden><Icon size={28} /></span>
            <div className="min-w-0">
              <p className="text-[28px] font-semibold leading-none tabular-nums tracking-display text-ink">{price(l)}</p>
              <p className="mt-1.5 text-sm text-ink-soft">{LISTING_CATEGORY_LABEL[l.category]} · {l.condition}</p>
            </div>
          </div>
          <p className="sg-scrim -mx-2 px-2 py-1 text-[15px] leading-relaxed text-ink">{l.description}</p>
          <dl className="glass grid gap-3 rounded-2xl p-4 text-sm">
            <div className="flex items-start justify-between gap-3"><dt className="text-ink-soft">Seller</dt><dd className="text-right"><span className="font-semibold text-ink">{l.seller}</span> · {l.campus}<br /><VerifiedBadge verified={l.verified} /></dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="text-ink-soft">Area</dt><dd className="flex items-center gap-1 font-medium text-ink"><MapPin size={14} aria-hidden />{l.area}</dd></div>
            <div><dt className="text-ink-soft">Pickup</dt><dd className="mt-0.5 text-ink">{l.pickup}</dd></div>
          </dl>
          {!done && l.status !== 'sold' && (
            <label className="grid gap-1.5">
              <span className="text-sm font-semibold text-ink">Add a short note <span className="font-normal text-ink-faint">(optional)</span></span>
              <textarea value={note} onChange={e => { setNote(e.target.value); if (warn) setWarn(null); }} maxLength={200} rows={2}
                placeholder="Hi! Is this still available? I could pick it up this weekend." className="field resize-none rounded-2xl px-4 py-3 text-base" />
              <span className="text-xs text-ink-faint">Don’t add phone numbers, IDs or payment details. Arrange those in person.</span>
            </label>
          )}
          <AnimatePresence initial={false}>
            {warn && <motion.p role="alert" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={apple}
              className="rounded-2xl border border-warm/25 bg-warm-soft px-3 py-2 text-sm text-warm">That looks like {warn}. Remove it before sending.</motion.p>}
          </AnimatePresence>
          <div className="flex items-start gap-2 rounded-2xl bg-brand-soft px-4 py-3 text-sm text-brand-ink">
            <ShieldCheck size={18} aria-hidden className="mt-0.5 shrink-0" />
            <p>Meet somewhere public, like a campus building. See the item before you pay, and never send a deposit for a room you haven’t seen.</p>
          </div>
        </div>
      )}
    </GlassSheet>
  );
}
