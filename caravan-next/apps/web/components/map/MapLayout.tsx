'use client';
import type { ReactNode } from 'react';
import { useMap } from '@/lib/maps/store';
import { LiveMap } from './LiveMap';

/**
 * Ask Caravan with the map always in view (Dec 15, 2026). Laptops: chat on the left, the map filling the right column,
 * pinned while the chat scrolls. Phones and tablets: the map is a strip pinned under the header (taller on request),
 * the chat scrolls beneath it. The map is never unmounted or hidden.
 */
export function MapLayout({ children }: { children: ReactNode }) {
  const { tall } = useMap();
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-5">
      <div className="cv-band sticky top-0 z-30 -mx-4 px-4 pb-2 pt-1 lg:order-2 lg:mx-0 lg:bg-transparent lg:px-0 lg:pb-0 lg:pt-2 lg:[background:none] lg:[backdrop-filter:none]">
        <LiveMap className={`${tall ? 'h-[58dvh]' : 'h-[30dvh] min-h-[200px]'} transition-[height] duration-300 ease-out motion-reduce:transition-none lg:h-[calc(100dvh-5.5rem)]`} />
      </div>
      <div className="min-w-0 lg:order-1">{children}</div>
    </div>
  );
}
