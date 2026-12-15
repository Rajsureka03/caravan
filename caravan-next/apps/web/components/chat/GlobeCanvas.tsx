'use client';
import { useCallback, useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { ARCS, HUBS, type Hub } from '@/lib/samples/hubs';

/**
 * Lightweight spatial globe on a 2D canvas (no three.js): an orthographic dotted sphere with hub nodes and light arcs
 * between them. It paints only when something changes (drag, glide, resize, the one-time arc draw-in); there is no
 * render loop while idle. Drag to turn it; a tap on a node picks that hub. The canvas is decorative for assistive
 * tech: the same hubs are always offered as buttons next to it.
 *
 * Motion rules (kinetic-microinteractions): no looping pulse; the arcs draw in once, a picked hub gets one ripple, and
 * with Reduce motion the globe jumps instead of gliding.
 */

const RAD = Math.PI / 180;
const BRAND = '29 78 216';

interface View { lon: number; lat: number }

/** Project lat/lon (degrees) for a globe centred on `v`. Returns x/y in -1..1 and z > 0 when facing the viewer. */
function project(lat: number, lon: number, v: View) {
  const φ = lat * RAD, λ = (lon - v.lon) * RAD, φ0 = v.lat * RAD;
  const x = Math.cos(φ) * Math.sin(λ);
  const y = Math.cos(φ0) * Math.sin(φ) - Math.sin(φ0) * Math.cos(φ) * Math.cos(λ);
  const z = Math.sin(φ0) * Math.sin(φ) + Math.cos(φ0) * Math.cos(φ) * Math.cos(λ);
  return { x, y: -y, z };
}

/** Unit vector for lat/lon. */
const vec = (lat: number, lon: number): [number, number, number] =>
  [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];

/** Points along the great circle from a to b, lifted toward the middle so the arc floats above the surface. */
function arcPoints(a: Hub, b: Hub, n = 48) {
  const A = vec(a.lat, a.lon), B = vec(b.lat, b.lon);
  const dot = Math.min(1, Math.max(-1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])), ω = Math.acos(dot), s = Math.sin(ω) || 1;
  const pts: { lat: number; lon: number; lift: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, k1 = Math.sin((1 - t) * ω) / s, k2 = Math.sin(t * ω) / s;
    const x = k1 * A[0] + k2 * B[0], y = k1 * A[1] + k2 * B[1], z = k1 * A[2] + k2 * B[2];
    pts.push({ lat: Math.asin(z) / RAD, lon: Math.atan2(y, x) / RAD, lift: 1 + 0.18 * Math.sin(Math.PI * t) * Math.min(1, ω) });
  }
  return pts;
}

const ARC_PTS = ARCS.map(([a, b]) => {
  const A = HUBS.find(h => h.id === a)!, B = HUBS.find(h => h.id === b)!;
  return { a, b, pts: arcPoints(A, B) };
});

/** Dotted sphere: a fixed lat/lon lattice, thinned toward the poles so dots stay evenly spaced. */
const DOTS: [number, number][] = [];
for (let lat = -80; lat <= 80; lat += 8) {
  const step = 8 / Math.max(0.25, Math.cos(lat * RAD));
  for (let lon = -180; lon < 180; lon += step) DOTS.push([lat, lon]);
}

export function GlobeCanvas({ selected, onSelect, compact = false, className = '' }: {
  selected: string | null; onSelect: (hub: Hub) => void; compact?: boolean; className?: string;
}) {
  const reduce = useReducedMotion() ?? false;
  const box = useRef<HTMLDivElement>(null), cvs = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ lon: -40, lat: 22 });
  const draw = useRef(1);           // arc draw-in progress 0..1
  const ripple = useRef<{ id: string; t: number } | null>(null);
  const raf = useRef(0);
  const size = useRef({ w: 0, h: 0, dpr: 1 });

  const paint = useCallback(() => {
    const c = cvs.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const { w, h, dpr } = size.current;
    if (!w || !h) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const r = Math.min(w, h) * 0.39, cx = w / 2, cy = h / 2, v = view.current;

    // Sphere: pale glass disc lit from the top left, with a soft slate rim (same direction as the cards).
    const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    g.addColorStop(0, 'rgb(255 255 255 / 0.45)'); g.addColorStop(0.7, 'rgb(238 243 255 / 0.35)'); g.addColorStop(1, 'rgb(219 230 254 / 0.5)'); // see-through sphere: the glass card shows behind the arcs
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgb(15 23 42 / 0.12)'; ctx.stroke();

    // Lattice dots, fading toward the edge.
    for (const [lat, lon] of DOTS) {
      const p = project(lat, lon, v);
      if (p.z <= 0.02) continue;
      ctx.fillStyle = `rgb(${BRAND} / ${(0.08 + 0.22 * p.z).toFixed(3)})`;
      ctx.fillRect(cx + p.x * r - 0.75, cy + p.y * r - 0.75, 1.5, 1.5);
    }

    // Arcs: visible parts only, drawn in once by `draw`.
    ctx.lineCap = 'round';
    for (const arc of ARC_PTS) {
      const on = selected && (arc.a === selected || arc.b === selected);
      const last = Math.max(1, Math.floor(arc.pts.length * draw.current));
      ctx.beginPath(); let pen = false;
      for (let i = 0; i < last; i++) {
        const q = arc.pts[i]!, p = project(q.lat, q.lon, v);
        const x = cx + p.x * r * q.lift, y = cy + p.y * r * q.lift;
        // Behind the sphere only when both behind and inside the disc.
        const hidden = p.z < 0 && Math.hypot(p.x * q.lift, p.y * q.lift) < 1;
        if (hidden) { pen = false; continue; }
        if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y);
      }
      ctx.lineWidth = on ? 2.25 : 1.5;
      ctx.strokeStyle = `rgb(${BRAND} / ${on ? 0.85 : selected ? 0.22 : 0.5})`;
      ctx.stroke();
    }

    // Nodes: a soft halo and a solid core; the picked hub gets a ring. Labels skip any spot another label already took.
    const taken: [number, number, number, number][] = [];
    for (const hub of [...HUBS].sort((a, b) => Number(b.id === selected) - Number(a.id === selected))) {
      const p = project(hub.lat, hub.lon, v);
      if (p.z <= 0) continue;
      const x = cx + p.x * r, y = cy + p.y * r, on = hub.id === selected;
      ctx.beginPath(); ctx.arc(x, y, on ? 11 : 8, 0, Math.PI * 2); ctx.fillStyle = `rgb(${BRAND} / ${on ? 0.18 : 0.1})`; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, on ? 4.5 : 3.5, 0, Math.PI * 2); ctx.fillStyle = `rgb(${BRAND})`; ctx.fill();
      if (on) { ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgb(255 255 255 / 0.95)'; ctx.stroke(); }
      if (ripple.current?.id === hub.id) {
        const t = ripple.current.t;
        ctx.beginPath(); ctx.arc(x, y, 8 + 22 * t, 0, Math.PI * 2); ctx.lineWidth = 1.5; ctx.strokeStyle = `rgb(${BRAND} / ${(0.5 * (1 - t)).toFixed(3)})`; ctx.stroke();
      }
      if (!compact && p.z > 0.35) {
        ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif';
        const lw = ctx.measureText(hub.city).width, box: [number, number, number, number] = [x + 8, y - 8, x + 12 + lw, y + 8];
        if (!taken.some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) {
          taken.push(box); ctx.fillStyle = 'rgb(11 18 32 / 0.85)'; ctx.fillText(hub.city, x + 9, y + 4);
        }
      }
    }
  }, [selected, compact]);

  // Size the canvas to its box (crisp on retina) and repaint on resize.
  useEffect(() => {
    const el = box.current, c = cvs.current; if (!el || !c) return;
    const fit = () => {
      // Layout size, not getBoundingClientRect: during a shared-layout (layoutId) glide the box is scaled by a transform,
      // and measuring that would bake the stretch into the canvas.
      const width = el.clientWidth, height = el.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
      size.current = { w: width, h: height, dpr };
      c.width = Math.round(width * dpr); c.height = Math.round(height * dpr);
      paint();
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, [paint]);

  // Arcs draw in once on first show.
  useEffect(() => {
    if (reduce) { draw.current = 1; paint(); return; }
    draw.current = 0; const t0 = performance.now();
    const step = (t: number) => { draw.current = Math.min(1, (t - t0) / 1200); paint(); if (draw.current < 1) raf.current = requestAnimationFrame(step); };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Picking a hub turns the globe to face it (a short glide, or a jump with Reduce motion) and sends one ripple.
  useEffect(() => {
    const hub = HUBS.find(h => h.id === selected);
    if (!hub) { paint(); return; }
    const from = { ...view.current }, to = { lon: hub.lon, lat: Math.max(-35, Math.min(35, hub.lat * 0.6)) };
    let dLon = to.lon - from.lon; dLon = ((dLon + 540) % 360) - 180;
    if (reduce) { view.current = to; ripple.current = null; paint(); return; }
    const t0 = performance.now(), ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 650), e = ease(k);
      view.current = { lon: from.lon + dLon * e, lat: from.lat + (to.lat - from.lat) * e };
      ripple.current = { id: hub.id, t: Math.min(1, (t - t0) / 900) };
      paint();
      if (k < 1 || ripple.current.t < 1) raf.current = requestAnimationFrame(step); else ripple.current = null;
    };
    cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [selected, reduce, paint]);

  // Drag to turn, with a short coast after release. A tap (little movement) picks the nearest node.
  const drag = useRef<{ x: number; y: number; moved: number; vx: number; vy: number; t: number } | null>(null);
  const down = (e: React.PointerEvent) => {
    cancelAnimationFrame(raf.current);
    drag.current = { x: e.clientX, y: e.clientY, moved: 0, vx: 0, vy: 0, t: performance.now() };
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y, now = performance.now(), dt = Math.max(1, now - d.t);
    d.moved += Math.abs(dx) + Math.abs(dy); d.x = e.clientX; d.y = e.clientY; d.t = now;
    const k = 180 / Math.max(120, size.current.w);
    d.vx = (dx * k) / dt; d.vy = (dy * k) / dt;
    view.current = { lon: view.current.lon - dx * k, lat: Math.max(-60, Math.min(60, view.current.lat + dy * k)) };
    paint();
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null; if (!d) return;
    if (d.moved < 6) {
      const rect = cvs.current!.getBoundingClientRect(), px = e.clientX - rect.left, py = e.clientY - rect.top;
      const { w, h } = size.current, r = Math.min(w, h) * 0.39;
      let best: Hub | null = null, bd = 22;
      for (const hub of HUBS) {
        const p = project(hub.lat, hub.lon, view.current); if (p.z <= 0) continue;
        const dd = Math.hypot(w / 2 + p.x * r - px, h / 2 + p.y * r - py);
        if (dd < bd) { bd = dd; best = hub; }
      }
      if (best) onSelect(best);
      return;
    }
    if (reduce) return;
    let vx = d.vx, vy = d.vy, last = performance.now();
    const coast = (t: number) => {
      const dt = t - last; last = t; vx *= Math.pow(0.94, dt / 16); vy *= Math.pow(0.94, dt / 16);
      view.current = { lon: view.current.lon - vx * dt, lat: Math.max(-60, Math.min(60, view.current.lat + vy * dt)) };
      paint();
      if (Math.abs(vx) + Math.abs(vy) > 0.002) raf.current = requestAnimationFrame(coast);
    };
    raf.current = requestAnimationFrame(coast);
  };

  return (
    <div ref={box} className={`relative touch-none select-none [will-change:transform] ${className}`}>
      <canvas ref={cvs} aria-hidden tabIndex={-1} className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; }} />
    </div>
  );
}
