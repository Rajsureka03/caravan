'use client';
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, ChevronUp, Map as MapIcon, X } from 'lucide-react';
import { useMap } from '@/lib/maps/store';
import { closeMapDrawer, reopenMapDrawer, setMapCollapsed } from '@/lib/maps/drawer';
import { apple } from '@/components/motion/primitives';
import { LiveMap } from './LiveMap';
import { PlaceSearch } from './PlaceSearch';

/**
 * Ask Caravan with a map split drawer (Dec 15, 2026, Raj's spec; rules in lib/maps/drawer.ts). Hidden until a question
 * needs a place. Laptops: chat | divider | map side by side, the map pinned while the chat scrolls. Phones: the map is
 * a strip pinned under the header. Hide map closes it; the Show map pill (or Show on map on any card) brings it back.
 * The map is only built the first time it opens, then kept so reopening is instant.
 * Collapse (Dec 15, 2026): the header's toggle folds the map into a compact bar across the top (the chat goes full width);
 * Expand, Show on map, a pin action or a new place question unfolds it. Close (X) hides it fully; the Show map pill returns.
 */
export function MapLayout({ children }: { children: ReactNode }) {
  const { drawer, tall, pins } = useMap();
  const open = drawer.open, folded = open && drawer.collapsed, split = open && !folded, hasPins = Object.values(pins).some(p => p.length > 0);
  return (
    <div className={split ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_1px_minmax(0,1.1fr)] lg:items-start lg:gap-5' : ''}>
      {drawer.everOpened && (
        <motion.aside aria-label="Map" key={String(open)} initial={open ? { opacity: 0, x: 16 } : false} animate={{ opacity: 1, x: 0 }} transition={apple}
          className={`${open ? '' : 'hidden'} sticky top-0 z-30 -mx-4 px-4 pb-2 pt-1 [background:rgb(9_9_11/0.94)] [backdrop-filter:blur(16px)] ${folded ? 'mb-3 lg:mx-auto lg:max-w-3xl lg:rounded-2xl lg:border lg:border-white/10 lg:px-3 lg:py-0.5' : 'lg:order-3 lg:top-3 lg:mx-0 lg:px-0 lg:pb-0 lg:pt-2 lg:[background:none] lg:[backdrop-filter:none]'}`}>
          <header className={`grid gap-1.5 ${folded ? '' : 'mb-1.5'}`}>
            <div className="flex min-h-11 items-center gap-2">
              <MapIcon size={16} aria-hidden className="shrink-0 text-ink-faint" />
              <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">{drawer.title ?? 'Map'}</h2>
              <button type="button" onClick={() => setMapCollapsed(!folded)} aria-expanded={!folded} aria-controls="map"
                className="btn-secondary h-11 shrink-0 gap-1.5 px-3">{folded ? <><ChevronDown size={16} aria-hidden />Expand</> : <><ChevronUp size={16} aria-hidden />Collapse</>}</button>
              <button type="button" onClick={closeMapDrawer} aria-label="Close map" className="btn-icon shrink-0"><X size={18} aria-hidden /></button>
            </div>
            {!folded && <PlaceSearch />}
          </header>
          <LiveMap className={`${folded ? 'hidden' : ''} ${tall ? 'h-[52dvh]' : 'h-[26dvh] min-h-[180px]'} transition-[height] duration-300 ease-out motion-reduce:transition-none lg:h-[calc(100dvh-13rem)]`} />
        </motion.aside>
      )}
      {split && <div aria-hidden className="hidden self-stretch bg-white/10 lg:order-2 lg:block" />}
      <div className="min-w-0 lg:order-1">{children}</div>
      {!open && (hasPins || drawer.manuallyClosed) && (
        <button type="button" onClick={() => reopenMapDrawer()}
          className="glass-pill fixed bottom-[calc(env(safe-area-inset-bottom)+7rem)] right-4 z-40 inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold text-ink shadow-[0_8px_24px_rgb(0_0_0/0.45)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
          <MapIcon size={17} aria-hidden />Show map
        </button>
      )}
    </div>
  );
}
