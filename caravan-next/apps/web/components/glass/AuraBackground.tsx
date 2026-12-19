'use client';
import { motion, useReducedMotion, useScroll, useSpring, useTransform, useVelocity } from 'framer-motion';
import { useEffect, useState } from 'react';

/**
 * The aura behind the light look (Dec 19, 2026 founder brief, test switch `lightTheme`).
 *
 * Three heavily blurred wave ribbons (Electric Indigo, Violet, Cyan at 14–20%) feathered into the #F7F8FA canvas. It lives
 * inside the fixed .sg-mesh layer (z-index -1, pointer-events none), so every shell, card and bar sits above it without
 * any stacking changes. Motion, all transform-only:
 *  - idle drift: CSS keyframes, 12–16s, alternate (globals.css .aura-*);
 *  - scroll: the field rises a little as the page scrolls (damped spring, clamped to 160px) and stretches slightly with
 *    scroll speed (clamped to +6%), then settles. Framer motion values only tick while they're changing, so there is no
 *    loop when nothing moves.
 * It pauses (animation-play-state) while the tab is hidden (Page Visibility API) and after 30s with no pointer, scroll,
 * key or touch input, and resumes on the next one. Reduce motion: a still, centred aura (no drift, no scroll response).
 * Orange / rose stay out of here: they're for interactive callouts only.
 */
const RIBBONS = [
  { k: 'indigo', c: '#6366F1', o: 0.18, d: 'M-200 250C200 110 520 410 900 270S1500 130 1700 290L1700 470C1500 330 1180 560 860 470S260 330-200 450Z' },
  { k: 'violet', c: '#8B5CF6', o: 0.16, d: 'M-200 570C260 440 640 710 1020 570S1520 450 1700 610L1700 780C1480 640 1060 860 700 740S140 620-200 760Z' },
  { k: 'cyan', c: '#06B6D4', o: 0.14, d: 'M-200 110C300-30 700 210 1100 80S1560 30 1700 110L1700 270C1440 210 1120 340 780 260S220 160-200 270Z' },
] as const;
const IDLE_MS = 30_000;

/** Paused while the tab is hidden or after IDLE_MS without input; event driven, no polling. */
function useAuraPaused(still: boolean): boolean {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (still) return;
    let hidden = document.hidden, idle = false, timer = 0, armedAt = 0;
    const apply = () => setPaused(hidden || idle);
    const arm = () => { window.clearTimeout(timer); armedAt = performance.now(); timer = window.setTimeout(() => { idle = true; apply(); }, IDLE_MS); };
    // Re-arming is throttled to once a second, so a stream of pointermove events costs almost nothing.
    const onActivity = () => { if (idle) { idle = false; apply(); } if (performance.now() - armedAt > 1000) arm(); };
    const onVisibility = () => { hidden = document.hidden; if (hidden) apply(); else onActivity(); apply(); };
    const events = ['pointermove', 'pointerdown', 'wheel', 'scroll', 'keydown', 'touchstart'] as const;
    events.forEach(e => window.addEventListener(e, onActivity, { passive: true }));
    document.addEventListener('visibilitychange', onVisibility);
    apply(); arm();
    return () => {
      window.clearTimeout(timer);
      events.forEach(e => window.removeEventListener(e, onActivity));
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [still]);
  return paused;
}

export function AuraBackground() {
  const still = useReducedMotion() ?? false;
  const paused = useAuraPaused(still);
  const { scrollY } = useScroll();
  const y = useSpring(useTransform(scrollY, v => -Math.min(Math.max(v, 0) * 0.08, 160)), { stiffness: 60, damping: 20, mass: 1 });
  const speed = useVelocity(scrollY);
  const scaleY = useSpring(useTransform(speed, v => 1 + Math.min(Math.abs(v) / 6000, 0.06)), { stiffness: 120, damping: 24 });
  return (
    <div aria-hidden className="aura" data-paused={paused ? '' : undefined}>
      <motion.div className="aura-field" style={still ? undefined : { y, scaleY }}>
        {RIBBONS.map(r => (
          <svg key={r.k} className={`aura-ribbon aura-${r.k}`} viewBox="0 0 1440 900" preserveAspectRatio="none" focusable="false">
            <path d={r.d} fill={r.c} fillOpacity={r.o} />
          </svg>
        ))}
      </motion.div>
    </div>
  );
}
