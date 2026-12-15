'use client';
import { ArrowUpRight, LoaderCircle } from 'lucide-react';
import { fmtDistance, fmtMinutes } from '@/lib/maps/geo';
import type { Trip } from '@/lib/maps/store';

/**
 * A trip in one glance: time, distance, the rides for transit, and which service answered. Caravan's own estimate is
 * always labelled "Estimate" with a Google Maps link for the real route.
 */
export function RouteSummary({ trip, compact = false }: { trip: Trip; compact?: boolean }) {
  const r = trip.result, walk = trip.mode === 'walk';
  if (!r) return <p role="status" className="flex items-center gap-2 text-[13px] text-ink-soft"><LoaderCircle size={14} aria-hidden className="animate-spin motion-reduce:animate-none" />Finding the {walk ? 'walk' : 'bus or train route'}…</p>;
  const est = r.source === 'estimate';
  return (
    <div className="grid gap-1.5" role="status">
      {r.minutes != null ? (
        <p className="text-[15px] text-ink">
          <b className="font-semibold tabular-nums">{fmtMinutes(r.minutes)}</b> {walk ? 'walk' : 'by bus or train'}
          {r.meters != null && <span className="text-ink-soft tabular-nums"> · {fmtDistance(r.meters)}</span>}
          <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${est ? 'border border-dashed border-zinc-500 text-ink-soft' : 'glass-chip text-ink-soft'}`}>{est ? 'Estimate' : 'Google route'}</span>
        </p>
      ) : <p className="text-[14px] text-ink-soft">{r.note ?? 'No route found.'}</p>}
      {!walk && r.legs?.length ? (
        <ol className={`grid gap-0.5 text-[13px] text-ink-soft ${compact ? 'max-h-16 overflow-y-auto' : ''}`}>
          {r.legs.map((l, i) => <li key={i}><b className="font-semibold text-ink">{l.line}</b>{l.vehicle && l.vehicle !== 'rail' ? ` (${l.vehicle})` : ''}{l.from && ` · ${l.from} → ${l.to}`}{l.stops ? ` · ${l.stops} stops` : ''}</li>)}
        </ol>
      ) : null}
      {r.minutes != null && r.note && <p className="text-[13px] text-ink-faint">{r.note}</p>}
      {est && !compact && <p className="text-[12px] text-ink-faint">{walk ? 'Straight-line distance with a street allowance, at an easy walking pace.' : 'Based on MARTA rail between the nearest stations; buses aren’t included.'}</p>}
      <a href={r.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 w-fit items-center gap-1 rounded-full text-[14px] font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
        Open in Google Maps <ArrowUpRight size={15} aria-hidden />
      </a>
    </div>
  );
}
