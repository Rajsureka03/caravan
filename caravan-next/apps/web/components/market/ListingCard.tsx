'use client';
import { forwardRef } from 'react';
import { motion } from 'framer-motion';
import { Armchair, BadgeCheck, Bike, BookOpen, CookingPot, Home, Laptop, Shirt, type LucideIcon } from 'lucide-react';
import { LISTING_CATEGORY_LABEL, LISTING_STATUS_LABEL, type Listing, type ListingCategory, type ListingStatus } from '@/lib/samples/listings';
import { SpatialGlassCard, GlassLift } from '../glass/SpatialGlassCard';
import { apple } from '../motion/primitives';
import { BookmarkButton } from '../shell/BookmarkButton';
import { isPreview } from '@/lib/api';

export const CATEGORY_ICON: Record<ListingCategory, LucideIcon> = { furniture: Armchair, electronics: Laptop, books: BookOpen, kitchen: CookingPot, bikes: Bike, clothing: Shirt, housing: Home };
export const price = (l: Listing) => l.price === 0 ? 'Free' : `$${l.price}${l.per ? ' / month' : ''}`;
const STATUS_CLS: Record<ListingStatus, string> = {
  available: 'bg-brand-soft text-brand-ink ring-brand/15',
  pending: 'bg-warm-soft text-warm ring-warm/20',
  sold: 'bg-ink/[0.05] text-ink-soft ring-ink/10',
};

export function StatusPill({ status }: { status: ListingStatus }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${STATUS_CLS[status]}`}>{LISTING_STATUS_LABEL[status]}</span>;
}
export function VerifiedBadge({ verified }: { verified: boolean }) {
  return verified
    ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand"><BadgeCheck size={16} aria-hidden />Verified student</span>
    : <span className="text-xs font-medium text-ink-faint">Not verified yet</span>;
}

/** Market card: price, status and trust cues up front; the whole card opens the detail sheet. */
export const ListingCard = forwardRef<HTMLLIElement, { listing: Listing; onOpen: (id: string) => void }>(function ListingCard({ listing: l, onOpen }, ref) {
  const Icon = CATEGORY_ICON[l.category];
  return (
    <motion.li ref={ref} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} transition={apple} className="h-full">
      <SpatialGlassCard as="div" pressable className="flex h-full flex-col p-4 [--sg-pad:1rem]">
        <div className="flex items-start gap-3">
          <GlassLift className="grid h-14 w-14 shrink-0 place-items-center rounded-nested border border-ink/[0.06] bg-brand-soft text-brand shadow-[inset_0_1px_0_rgb(255_255_255/0.14)]" aria-hidden>
            <Icon size={24} />
          </GlassLift>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2">{l.status !== 'available' && <StatusPill status={l.status} />}{!isPreview && <span className="rounded-full border border-dashed border-ink/25 bg-zinc-900/50 px-2 text-[11px] font-semibold text-ink-soft">Sample</span>}</p>
            <h3 className="mt-1 text-[17px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
              {/* The title button covers the card (after:inset-0), so the card is one large target and Save stays separate. */}
              <button type="button" onClick={() => onOpen(l.id)} aria-haspopup="dialog"
                className="-my-2.5 inline-flex min-h-11 items-center text-left after:absolute after:inset-0 after:rounded-xl2 after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-brand">
                {l.title}
              </button>
            </h3>
          </div>
        </div>
        <p className="mt-3 text-[22px] font-semibold leading-none tabular-nums tracking-display text-ink">{price(l)}</p>
        <p className="mt-1.5 text-sm text-ink-soft">{LISTING_CATEGORY_LABEL[l.category]} · {l.condition} · {l.area}</p>
        <div className="mt-auto flex items-center gap-2 pt-3">
          <VerifiedBadge verified={l.verified} />
          <span className="text-xs tabular-nums text-ink-faint">· {l.postedDaysAgo === 0 ? 'today' : `${l.postedDaysAgo}d ago`}</span>
          <BookmarkButton className="relative z-10 -mb-2 -mr-2 ml-auto" item={{ kind: 'listing', id: l.id, title: l.title, meta: `${price(l)} · Sample listing`, href: `/chat/?m_item=${l.id}#market` }} />
        </div>
      </SpatialGlassCard>
    </motion.li>
  );
});
