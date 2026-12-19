'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bus, ChevronDown, ChevronUp, Crosshair, Footprints, LoaderCircle, Users, X } from 'lucide-react';
import { lib, MAP_ID, MapsUnavailable, onAuthFailure } from '@/lib/maps/loader';
import { locate, locateIfAllowed, mapStore, planTrip, useMap, type Pin } from '@/lib/maps/store';
import { loadCircle } from '@/lib/maps/circle';
import type { LL } from '@/lib/maps/geo';
import { PLACES } from '@/lib/samples/places';
import { CampusMap } from '@/components/discover/CampusMap';
import { apple } from '@/components/motion/primitives';
import { RouteSummary } from './RouteSummary';

type AnyObj = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- Google Maps objects (no @types package in this app)

/** Where the trip starts, said plainly: the member always knows which spot routes are measured from. */
export function originLabel(u: ReturnType<typeof mapStore.get>['user']) {
  if (u.source === 'gps') return `Your location${u.accuracy ? ` (±${u.accuracy < 1000 ? `${u.accuracy} m` : `${(u.accuracy / 1000).toFixed(1)} km`})` : ''}`;
  if (u.source === 'adjusted') return 'The spot you set';
  return `${u.label ?? 'Default spot'} (default)`;
}

const KIND_GLYPH: Record<Pin['kind'], string> = { place: '◆', event: '●', food: '■', circle: '▲', result: '◆' };

/** A map error (Google refusing the key mid-way, a library change) must never take the chat down with it. */
let mapBroken: (() => void) | null = null;
function guard(f: () => void) {
  try { f(); } catch (e) { console.warn('map', e); mapBroken?.(); if (mapStore.get().status !== 'offline') mapStore.setStatus('offline', 'load_failed'); }
}

/**
 * Pins as small charcoal pills inside a clear 44 px-tall tap area (Apple's minimum touch size), so a thumb can hit them on
 * phones without making the pills themselves bigger and crowding the map.
 */
function pinEl(p: Pin, on: boolean, hov = false) {
  const hit = document.createElement('div');
  hit.className = 'cv-pin-hit flex min-h-11 min-w-11 items-center justify-center px-1';
  const el = document.createElement('div');
  el.className = `cv-pin flex max-w-[11rem] items-center gap-1 whitespace-nowrap rounded-full border px-2 py-1 text-[12px] font-semibold shadow-[0_2px_8px_rgb(0_0_0/0.5)] transition-transform duration-150 ${
    on ? 'scale-110 border-accent bg-accent text-on-accent' : hov ? 'scale-105 border-accent bg-surface-2 text-ink' : p.sample ? 'border-dashed border-zinc-400 bg-surface/95 text-ink' : 'border-tint/20 bg-surface/95 text-ink'}`;
  const g = document.createElement('span'); g.textContent = KIND_GLYPH[p.kind]; g.setAttribute('aria-hidden', 'true'); g.className = 'text-[10px] opacity-70';
  const t = document.createElement('span'); t.className = 'truncate'; t.textContent = p.sample ? `${p.label} (Sample)` : p.label;
  el.append(g, t); hit.append(el);
  return hit;
}
function youEl(estimated: boolean) {
  // The dot stays small; the 44 px box around it is what a finger grabs to drag it.
  const el = document.createElement('div');
  el.className = 'relative grid h-11 w-11 place-items-center';
  el.innerHTML = `<span class="absolute inset-[10px] rounded-full ${estimated ? 'bg-zinc-400/25' : 'bg-sky-400/25'}"></span><span class="relative h-3.5 w-3.5 rounded-full border-2 border-accent ${estimated ? 'bg-zinc-500' : 'bg-sky-500'} shadow"></span>`;
  el.title = estimated ? 'Default starting spot: drag to where you are' : 'You';
  return el;
}

/**
 * The map inside the split drawer (Dec 15, 2026; drawer rules in lib/maps/drawer.ts). Real Google map (vector, dark, Advanced Markers) when the key works; when it
 * doesn't, Caravan's drawn campus map with a line saying why, so the space never turns into a grey box. Everything on
 * it comes from the map store: Ask Caravan's answers add pins, focus it and plan trips from the member's location.
 */
export function LiveMap({ className = '' }: { className?: string }) {
  const s = useMap();
  const box = useRef<HTMLDivElement>(null);
  const g = useRef<{ map: AnyObj; Marker: AnyObj; markers: Map<string, AnyObj>; you: AnyObj | null; line: AnyObj | null; mapsLib: AnyObj } | null>(null);
  const [locating, setLocating] = useState(false);
  mapBroken = () => { g.current = null; };
  const phone = typeof window !== 'undefined' && matchMedia('(max-width: 1023px)').matches;

  // Start the map once.
  useEffect(() => {
    let dead = false;
    const off = onAuthFailure(() => { g.current = null; mapStore.setStatus('offline', 'auth'); });
    (async () => {
      try {
        const [maps, marker] = await Promise.all([lib<AnyObj>('maps'), lib<AnyObj>('marker')]);
        if (dead || !box.current) return;
        const u = mapStore.get().user;
        const map = new maps.Map(box.current, {
          mapId: MAP_ID, center: u, zoom: 14, colorScheme: document.documentElement.dataset.look === 'dark' ? 'DARK' : 'LIGHT', disableDefaultUI: true, zoomControl: true, clickableIcons: false,
          isFractionalZoomEnabled: true, gestureHandling: matchMedia('(max-width: 1023px)').matches ? 'cooperative' : 'greedy',
        });
        g.current = { map, Marker: marker.AdvancedMarkerElement, markers: new Map(), you: null, line: null, mapsLib: maps };
        map.addListener('click', () => mapStore.select(null));
        // Viewport sync: after every pan or zoom settles, lists can show what's on screen.
        map.addListener('idle', () => { const b = map.getBounds(); if (b) mapStore.setBounds(b.toJSON()); });
        mapStore.setStatus('ready');
        void locateIfAllowed();
      } catch (e) {
        mapStore.setStatus('offline', e instanceof MapsUnavailable ? e.reason : 'load_failed');
      }
    })();
    return () => { dead = true; off(); };
  }, []);

  // Pins: add, restyle and drop to match the store (circle pins only while the circle toggle is on).
  const pins = Object.entries(s.pins).flatMap(([grp, ps]) => (grp === 'circle' && !s.circle ? [] : ps));
  const pinKey = pins.map(p => p.id).join('|') + '#' + s.selected + '#' + s.hovered;
  useEffect(() => guard(() => {
    const G = g.current; if (!G) return;
    const want = new Map(pins.map(p => [p.id, p]));
    for (const [id, m] of G.markers) if (!want.has(id)) { m.map = null; G.markers.delete(id); }
    for (const p of pins) {
      const on = p.id === s.selected;
      let m = G.markers.get(p.id);
      if (!m) {
        m = new G.Marker({ map: G.map, position: { lat: p.lat, lng: p.lng }, title: p.label, gmpClickable: true, collisionBehavior: 'OPTIONAL_AND_HIDES_LOWER_PRIORITY' });
        m.addEventListener('gmp-click', () => mapStore.select(p.id, 'map'));
        G.markers.set(p.id, m);
      }
      m.content = pinEl(p, on, p.id === s.hovered);
      m.zIndex = on ? 1000 : p.kind === 'circle' ? 500 : 100;
    }
  }), [pinKey, s.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // You: a blue dot (grey while it's only the default spot). Drag it to set where you are.
  useEffect(() => guard(() => {
    const G = g.current; if (!G) return;
    const est = s.user.source === 'default', at = { lat: s.user.lat, lng: s.user.lng };
    if (!G.you) {
      G.you = new G.Marker({ map: G.map, position: at, title: 'Your starting spot', gmpDraggable: true, zIndex: 2000 });
      G.you.addEventListener('gmp-dragend', () => { const p = G.you.position; const lat = typeof p.lat === 'function' ? p.lat() : p.lat, lng = typeof p.lng === 'function' ? p.lng() : p.lng; mapStore.setUser({ lat, lng, source: 'adjusted' }); });
    }
    G.you.position = at; G.you.content = youEl(est);
  }), [s.user, s.status]);

  // Focus requests from the chat.
  useEffect(() => guard(() => {
    const G = g.current; if (!G || !s.focus) return;
    if (s.focus.bounds) { G.map.fitBounds(s.focus.bounds, 48); return; }
    G.map.panTo({ lat: s.focus.at.lat, lng: s.focus.at.lng }); G.map.setZoom(s.focus.zoom);
  }), [s.focus?.n, s.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // The trip's path: solid for Google's route, dashed for Caravan's estimate.
  useEffect(() => guard(() => {
    const G = g.current; if (!G) return;
    G.line?.setMap(null); G.line = null;
    const r = s.trip?.result; if (!r || r.path.length < 2) return;
    const est = r.source === 'estimate';
    const stroke = document.documentElement.dataset.look === 'dark' ? '#F4F4F5' : '#2563EB'; // route reads on the map's own scheme
    G.line = new G.mapsLib.Polyline({
      map: G.map, path: r.path, strokeColor: stroke, strokeOpacity: est ? 0 : 0.9, strokeWeight: 4,
      icons: est ? [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.9, strokeColor: stroke, scale: 3 }, offset: '0', repeat: '14px' }] : undefined,
    });
    // A plain bounds literal: LatLngBounds lives in the 'core' library, which this map doesn't load.
    const lats = r.path.map((p: LL) => p.lat), lngs = r.path.map((p: LL) => p.lng);
    const b = { north: Math.max(...lats), south: Math.min(...lats), east: Math.max(...lngs), west: Math.min(...lngs) };
    G.map.fitBounds(b, 64);
  }), [s.trip?.result, s.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const sel = pins.find(p => p.id === s.selected) ?? null;
  const findMe = async () => {
    setLocating(true);
    const u = await locate(); setLocating(false);
    mapStore.focus(u, 15);
  };
  const toggleCircle = async () => {
    if (s.circle) { mapStore.setCircle(false); return; }
    mapStore.setCircle(true, 'Loading your circle…');
    try { const c = await loadCircle(); mapStore.setPins('circle', c.pins); mapStore.setCircle(true, c.note); }
    catch { mapStore.setCircle(true, 'Couldn’t load your circle. Try again.'); }
  };

  const offline = s.status === 'offline';
  const offlineWhy = s.offline === 'no_key' ? 'Google Maps isn’t set up for this page' : s.offline === 'auth' ? 'Google refused this page’s map key' : 'Google Maps didn’t load';
  return (
    <div className={`glass relative overflow-hidden rounded-xl2 ${className}`} aria-label="Map">
      <div ref={box} id="map" className={`absolute inset-0 [&_img]:max-w-none ${offline ? 'hidden' : ''}`} />
      {offline && (
        <div className="absolute inset-0">
          <CampusMap places={PLACES} selected={PLACES.some(p => p.id === s.selected) ? s.selected : null} hovered={null}
            onSelect={id => mapStore.select(id, 'map')} onShowCard={() => {}} note={false} />
        </div>
      )}

      {/* Starting spot + status, top left. */}
      <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex flex-wrap items-start gap-1.5">
        <p className="pointer-events-auto max-w-full truncate rounded-full lg-overlay px-3 py-1.5 text-[12px] text-ink-soft">
          <span className="text-ink-faint">From </span><b className="font-semibold text-ink">{originLabel(s.user)}</b>
          {s.user.source === 'default' && !offline && <span className="text-ink-faint"> · drag the dot</span>}
        </p>
        {offline && <p role="status" className="pointer-events-auto rounded-full lg-overlay px-3 py-1.5 text-[12px] text-warm">{offlineWhy}: showing Caravan’s approximate map.</p>}
        {s.status === 'loading' && <p role="status" className="rounded-full lg-overlay px-3 py-1.5 text-[12px] text-ink-faint">Loading map…</p>}
        {s.circle && s.circleNote && <p role="status" className="pointer-events-auto rounded-full lg-overlay px-3 py-1.5 text-[12px] text-ink-soft">{s.circleNote}</p>}
      </div>

      {/* Map actions, right edge. */}
      <div className="absolute right-2 top-12 z-10 grid gap-1.5">
        <button type="button" onClick={findMe} aria-label="Use my location" title="Use my location" className="btn-icon lg-overlay">
          {locating ? <LoaderCircle size={18} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Crosshair size={18} aria-hidden />}
        </button>
        <button type="button" onClick={toggleCircle} aria-pressed={s.circle} aria-label="Show my circle" title="Show my circle"
          className={`btn-icon lg-overlay ${s.circle ? '!bg-accent !text-on-accent' : ''}`}>
          <Users size={18} aria-hidden />
        </button>
        {phone && (
          <button type="button" onClick={() => mapStore.setTall(!s.tall)} aria-label={s.tall ? 'Make the map smaller' : 'Make the map bigger'} className="btn-icon lg-overlay">
            {s.tall ? <ChevronUp size={18} aria-hidden /> : <ChevronDown size={18} aria-hidden />}
          </button>
        )}
      </div>

      {/* The selected pin: walk or transit from the starting spot. */}
      <AnimatePresence>
        {sel && (
          <motion.div key={sel.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={apple}
            className="absolute inset-x-2 bottom-2 z-20 grid gap-2 rounded-2xl lg-overlay px-3 py-1.5 lg:p-3">
            <div className="flex items-center gap-2 lg:items-start">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-ink">{sel.label}{sel.sample && <span className="text-ink-faint"> · Sample</span>}</p>
                {sel.sub && <p className="hidden truncate text-[13px] text-ink-faint lg:block">{sel.sub}</p>}
              </div>
              <button type="button" onClick={() => { mapStore.select(null); mapStore.setTrip(null); }} aria-label="Close" className="btn-icon -mr-1 lg:-mt-1"><X size={18} aria-hidden /></button>
            </div>
            {/* Phones: the chat answer holds the walk / bus buttons and the trip, so the map strip stays a map. */}
            {sel.kind !== 'circle' && (
              <div className="hidden gap-2 lg:flex">
                <button type="button" onClick={() => planTrip(sel, 'walk')} aria-pressed={s.trip?.to.id === sel.id && s.trip.mode === 'walk'} className="btn-secondary h-11 flex-1 justify-center gap-1.5"><Footprints size={16} aria-hidden />Walk</button>
                <button type="button" onClick={() => planTrip(sel, 'transit')} aria-pressed={s.trip?.to.id === sel.id && s.trip.mode === 'transit'} className="btn-secondary h-11 flex-1 justify-center gap-1.5"><Bus size={16} aria-hidden />Bus or train</button>
              </div>
            )}
            {s.trip?.to.id === sel.id && <div className="hidden lg:block"><RouteSummary trip={s.trip} compact /></div>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
