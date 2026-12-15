'use client';
import { motion, useReducedMotion, type MotionStyle } from 'framer-motion';
import { useEffect, useRef } from 'react';

/**
 * Faint, slow-drifting blue light on the white canvas, so translucent glass has a luminance shift to refract.
 * Blues only (the accent stays the one hue); pale enough that text keeps AA (the static wash itself lives on .sg-mesh in globals.css). Only `transform` animates.
 */
const ORBS = [
  { color: 'rgb(191 219 254 / 0.30)', size: '70vmax', top: '-30vmax', left: '-25vmax', x: [0, 60, -30], y: [0, 40, 10], d: 38 },
  { color: 'rgb(199 210 254 / 0.24)', size: '65vmax', bottom: '-35vmax', right: '-30vmax', x: [0, -50, 20], y: [0, -40, 15], d: 44 },
  { color: 'rgb(186 230 253 / 0.22)', size: '50vmax', top: '30%', left: '40%', x: [0, -40, 30], y: [0, 30, -25], d: 32 },
] as const;

export function AmbientMesh() {
  const still = useReducedMotion() ?? false;
  return (
    <div aria-hidden className="sg-mesh">
      <div className="sg-mesh-plane">
      {ORBS.map((o, i) => (
        <motion.span key={i} className="sg-orb"
          style={{ '--sg-orb': o.color, width: o.size, top: 'top' in o ? o.top : undefined, left: 'left' in o ? o.left : undefined,
            bottom: 'bottom' in o ? o.bottom : undefined, right: 'right' in o ? o.right : undefined } as MotionStyle}
          animate={still ? undefined : { x: [...o.x], y: [...o.y] }}
          transition={{ duration: o.d, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }} />
      ))}
      <ParallaxGrid still={still} />
      </div>
    </div>
  );
}

const CELL = 56;

/**
 * Parallax grid: a faint blue floor tilted back in perspective under the glass. It answers the page, never loops by itself:
 * scrolling slides the lines toward you (wrapped to one cell, so it is endless) and, with a mouse, the floor drifts a few
 * pixels against the cursor. Transform only, one rAF per change. Still with Reduce motion; hidden in forced colours (CSS).
 */
function ParallaxGrid({ still }: { still: boolean }) {
  const lines = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = lines.current; if (!el || still) return;
    let raf = 0, px = 0, tx = 0;
    const paint = () => { raf = 0; tx += (px - tx) * 0.2; el.style.transform = `translate3d(${tx.toFixed(1)}px, ${((window.scrollY * 0.35) % CELL).toFixed(1)}px, 0)`; if (Math.abs(px - tx) > 0.2) raf = requestAnimationFrame(paint); };
    const ask = () => { if (!raf) raf = requestAnimationFrame(paint); };
    const move = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; px = (0.5 - e.clientX / window.innerWidth) * 28; ask(); };
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('pointermove', move, { passive: true });
    ask();
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', ask); window.removeEventListener('pointermove', move); };
  }, [still]);
  return <div className="sg-grid"><div ref={lines} className="sg-grid-lines" /></div>;
}
