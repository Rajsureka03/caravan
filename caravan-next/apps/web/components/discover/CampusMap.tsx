'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import { CAMPUSES, PLACE_KIND_ONE, TRANSIT_LINES, PLACES, type Place } from '@/lib/samples/places';
import { apple } from '../motion/primitives';

const PAD = 36; // px kept clear around the markers
const CORE_KM = 11; // places further than this from Georgia Tech are pinned to the map edge instead of shrinking the view
const HOME = CAMPUSES[0];
const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 111 * Math.cos(a.lat * Math.PI / 180));

/**
 * Light glass map of the visible places, drawn from their coordinates (equirectangular, cos-latitude corrected, never
 * stretched). It refits to whatever the filters leave, with markers gliding on the Apple spring (transform only).
 * The list next to it holds the same places with full keyboard access, so the map itself is a pointer convenience.
 */
export function CampusMap({ places, selected, hovered, onSelect, onShowCard, note = true }: {
  places: Place[]; selected: string | null; hovered: string | null; onSelect: (id: string) => void; onShowCard: (id: string) => void;
  /** The "Approximate positions" line; off when the host already says why this map is showing. */
  note?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  // Fit to the places near campus; far ones (like Buford Highway) sit on the edge, pointing their way, with the distance.
  const far = useMemo(() => new Set(places.filter(p => km(p, HOME) > CORE_KM).map(p => p.id)), [places]);
  const proj = useMemo(() => {
    const core = places.filter(p => !far.has(p.id));
    const pts = [...(core.length ? core : places), ...CAMPUSES];
    const lats = pts.map(p => p.lat), lons = pts.map(p => p.lon);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLon = Math.min(...lons), maxLon = Math.max(...lons);
    const k = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);
    const spanX = Math.max((maxLon - minLon) * k, 0.01), spanY = Math.max(maxLat - minLat, 0.01);
    const s = Math.min((size.w - PAD * 2) / spanX, (size.h - PAD * 2) / spanY);
    const ox = (size.w - spanX * s) / 2, oy = (size.h - spanY * s) / 2;
    return (lat: number, lon: number) => ({ x: ox + (lon - minLon) * k * s, y: oy + (maxLat - lat) * s });
  }, [places, size, far]);
  const clamp = (pt: { x: number; y: number }) => ({ x: Math.min(Math.max(pt.x, 24), size.w - 24), y: Math.min(Math.max(pt.y, 40), size.h - 24) });
  // Far places pinned to the same edge spot would stack (and their km labels collide): step each one along its edge.
  const farPos = useMemo(() => {
    const out = new Map<string, { x: number; y: number }>(), used: { x: number; y: number }[] = [];
    for (const pl of places) {
      if (!far.has(pl.id)) continue;
      let p = clamp(proj(pl.lat, pl.lon));
      const onSide = p.x <= 24 || p.x >= size.w - 24;
      for (let i = 0; i < 8 && used.some(u => Math.hypot(u.x - p.x, u.y - p.y) < 52); i++)
        p = clamp(onSide ? { x: p.x, y: p.y + 56 } : { x: p.x - 56, y: p.y });
      used.push(p); out.set(pl.id, p);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places, far, proj, size]);
  const at = (pl: { id: string; lat: number; lon: number }) => farPos.get(pl.id) ?? proj(pl.lat, pl.lon);

  const ready = size.w > 0;
  const sel = places.find(p => p.id === selected) ?? null;
  const byId = (id: string) => PLACES.find(p => p.id === id)!;

  return (
    <div className="glass relative h-full overflow-hidden rounded-xl2">
      <div aria-hidden ref={box} className="absolute inset-0 [background-image:linear-gradient(rgb(0_0_0/0.45)_1px,transparent_1px),linear-gradient(90deg,rgb(0_0_0/0.45)_1px,transparent_1px)] [background-size:32px_32px]">
        {ready && (
          <svg width={size.w} height={size.h} className="absolute inset-0">
            {TRANSIT_LINES.map(l => {
              const pts = l.stops.map(id => { const p = byId(id); return proj(p.lat, p.lon); });
              return <polyline key={l.id} points={pts.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="rgb(255 255 255 / 0.22)" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />;
            })}
          </svg>
        )}
        {ready && CAMPUSES.map(c => {
          const p = proj(c.lat, c.lon);
          return (
            <motion.span key={c.id} initial={false} animate={{ x: p.x, y: p.y }} transition={apple} className="absolute left-0 top-0 z-0">
              <span className="absolute -left-1.5 -top-1.5 h-3 w-3 rotate-45 rounded-[3px] bg-ink/70" />
              <span className="absolute left-0 top-3 -translate-x-1/2 whitespace-nowrap rounded-full glass-chip px-1.5 text-[11px] font-semibold text-ink-soft">{c.name}</span>
            </motion.span>
          );
        })}
        {ready && places.map(pl => {
          const isFar = far.has(pl.id), p = at(pl), on = pl.id === selected, hi = pl.id === hovered;
          return (
            <motion.button key={pl.id} type="button" tabIndex={-1} onClick={() => onSelect(pl.id)} title={pl.name}
              initial={false} animate={{ x: p.x - 24, y: p.y - 24 }} transition={apple}
              className="pointer-events-auto absolute left-0 top-0 grid h-12 w-12 place-items-center rounded-full" style={{ zIndex: on ? 3 : hi ? 2 : 1 }}>
              <motion.span animate={{ scale: on ? 1.35 : hi ? 1.2 : 1 }} transition={apple}
                className={`block h-4 w-4 rounded-full border-2 shadow-[0_1px_3px_rgb(0_0_0/0.45)] ${on ? 'border-on-accent bg-brand' : pl.sample ? 'border-dashed border-brand bg-surface-2/70' : 'border-brand bg-surface-2/70'}`} />
              {isFar && <span className="absolute -bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center whitespace-nowrap rounded-full glass-chip px-1 text-[11px] font-semibold tabular-nums text-ink-soft"><ArrowUpRight size={12} aria-hidden />{Math.round(km(pl, HOME))} km</span>}
            </motion.button>
          );
        })}
        <AnimatePresence>
          {ready && sel && (() => {
            const p = at(sel);
            return (
              <span key={sel.id} className="pointer-events-none absolute z-10 -translate-x-1/2" style={{ left: p.x, top: p.y - 40 }}>
                <motion.span initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={apple}
                  className="block whitespace-nowrap rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-on-accent shadow-md">{sel.name}</motion.span>
              </span>
            );
          })()}
        </AnimatePresence>
      </div>
      {sel && note && (
        <div className="absolute inset-x-2 bottom-2 z-20 flex items-center gap-2 lg-overlay rounded-2xl py-1 pl-3 pr-1">
          <p className="min-w-0 flex-1 truncate text-sm"><b className="font-semibold text-ink">{sel.name}</b> <span className="text-ink-faint">· {PLACE_KIND_ONE[sel.kind]}</span></p>
          <button type="button" onClick={() => onShowCard(sel.id)} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-semibold text-brand hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
            Details <ArrowDown size={16} aria-hidden />
          </button>
        </div>
      )}
      {note && <p className="absolute left-3 top-2 z-10 rounded-full glass-chip px-2 py-0.5 text-[11px] text-ink-faint">Approximate positions · MARTA lines simplified · far places pinned to the edge</p>}
    </div>
  );
}
