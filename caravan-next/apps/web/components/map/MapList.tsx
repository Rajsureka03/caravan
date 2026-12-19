'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { inView } from '@/lib/maps/drawer';
import { mapStore, useMap, type Pin } from '@/lib/maps/store';

/**
 * A result row tied to its pin (Dec 15, 2026): pointer or keyboard focus on the row lights the pin up; tapping the pin
 * on the map highlights this row and scrolls it into view.
 */
export function MapRow({ id, children, className = '' }: { id: string | null; children: ReactNode; className?: string }) {
  const { selected, selectedFrom } = useMap();
  const el = useRef<HTMLLIElement>(null);
  const on = id !== null && selected === id;
  useEffect(() => {
    if (on && selectedFrom === 'map') el.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [on, selectedFrom]);
  if (!id) return <li className={className}>{children}</li>;
  return (
    <li ref={el} data-pin={id} onMouseEnter={() => mapStore.hover(id)} onMouseLeave={() => mapStore.hover(null)}
      onFocusCapture={() => mapStore.hover(id)} onBlurCapture={() => mapStore.hover(null)}
      className={`rounded-2xl transition-shadow duration-150 ${on ? 'shadow-[0_0_0_2px_rgb(var(--accent-rgb))]' : ''} ${className}`}>
      {children}
    </li>
  );
}

/** "4 of 9 on the map right now · Show only these": keeps a list in step with the map's visible area. */
export function InViewToggle({ pins, only, setOnly }: { pins: Pin[]; only: boolean; setOnly: (v: boolean) => void }) {
  const { bounds, drawer } = useMap();
  if (!drawer.open || !bounds || pins.length < 2) return null;
  const n = inView(pins, bounds).length;
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink-faint" role="status">
      <span className="tabular-nums">{n} of {pins.length} on the map right now</span>
      <button type="button" onClick={() => setOnly(!only)} aria-pressed={only}
        className="min-h-11 rounded-full px-2 font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
        {only ? 'Show all' : 'Show only these'}
      </button>
    </p>
  );
}
