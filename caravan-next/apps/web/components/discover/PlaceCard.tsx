'use client';
import { forwardRef } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, Building2, MapPin, ShoppingBasket, TramFront, Utensils, type LucideIcon } from 'lucide-react';
import { PLACE_KIND_ONE, PLACE_TAG_LABEL, type Place, type PlaceKind } from '@/lib/samples/places';
import { SpatialGlassCard, GlassLift } from '../glass/SpatialGlassCard';
import { apple } from '../motion/primitives';
import { BookmarkButton } from '../shell/BookmarkButton';

export const KIND_ICON: Record<PlaceKind, LucideIcon> = { neighborhood: Building2, transit: TramFront, study: BookOpen, food: Utensils, essentials: ShoppingBasket };

/** One place: what it is, why students go, how to get there. Selected = accent ring; hovering lights its map marker. */
export const PlaceCard = forwardRef<HTMLLIElement, {
  place: Place; selected: boolean; onHover: (id: string | null) => void; onShowOnMap: (id: string) => void;
}>(function PlaceCard({ place: p, selected, onHover, onShowOnMap }, ref) {
  const Icon = KIND_ICON[p.kind];
  return (
    <motion.li ref={ref} id={`place-${p.id}`} tabIndex={-1} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} transition={apple}
      onPointerEnter={() => onHover(p.id)} onPointerLeave={() => onHover(null)}
      className="relative scroll-mt-28 rounded-xl2 outline-none">
      {/* Selected ring: a pre-drawn layer that fades (opacity only), never an animated box-shadow. */}
      <span aria-hidden className={`pointer-events-none absolute -inset-px z-10 rounded-xl2 shadow-[0_0_0_2px_#1D4ED8] transition-opacity duration-200 ease-snap ${selected ? 'opacity-100' : 'opacity-0'}`} />
      <SpatialGlassCard as="div" className="flex gap-3 p-4 sm:p-5 [--sg-pad:1rem] sm:[--sg-pad:1.25rem]">
        <GlassLift className="grid h-11 w-11 shrink-0 place-items-center rounded-nested border border-ink/[0.06] bg-brand-soft text-brand shadow-[inset_0_1px_0_rgb(255_255_255/0.9)]" aria-hidden>
          <Icon size={20} />
        </GlassLift>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium text-ink-faint">
            {PLACE_KIND_ONE[p.kind]} · {p.area}
            {p.sample && <span className="rounded-full border border-dashed border-ink/25 bg-white/85 px-2 text-[11px] font-semibold text-ink-soft">Sample</span>}
          </p>
          <h3 className="mt-0.5 text-[17px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{p.name}</h3>
          <p className="sg-scrim -mx-2 mt-1 px-2 py-0.5 text-[15px] leading-relaxed text-ink-soft">{p.blurb}</p>
          <p className="mt-2 flex items-start gap-1.5 text-sm text-ink-soft"><TramFront size={16} aria-hidden className="mt-0.5 shrink-0 text-brand" />{p.transit}</p>
          {p.tags.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Good for">
              {p.tags.map(t => <li key={t} className="rounded-full bg-ink/[0.04] px-2.5 py-0.5 text-xs font-medium text-ink-soft ring-1 ring-inset ring-ink/[0.08]">{PLACE_TAG_LABEL[t]}</li>)}
            </ul>
          )}
          <div className="-mb-2 mt-2 flex items-center gap-1">
            <button type="button" onClick={() => onShowOnMap(p.id)} aria-pressed={selected}
              className="-ml-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-brand transition-colors duration-150 hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
              <MapPin size={16} aria-hidden />{selected ? 'On the map' : 'Show on map'}
            </button>
            <BookmarkButton className="ml-auto -mr-2" item={{ kind: 'place', id: p.id, title: p.name, meta: `${PLACE_KIND_ONE[p.kind]} · ${p.area}`, href: `/chat/?place=${p.id}#discover` }} />
          </div>
        </div>
      </SpatialGlassCard>
    </motion.li>
  );
});
