'use client';
import { motion, useReducedMotion, type MotionStyle } from 'framer-motion';
import { useFlag } from '@/lib/flags';
import { AuraBackground } from './AuraBackground';

/**
 * Faint, slow-drifting blue light on the white canvas, so translucent glass has a luminance shift to refract.
 * Blues only (the accent stays the one hue); pale enough that text keeps AA (the static wash itself lives on .sg-mesh in globals.css). Only `transform` animates.
 */
const ORBS = [
  { color: 'rgb(255 255 255 / 0.03)', size: '70vmax', top: '-30vmax', left: '-25vmax', x: [0, 60, -30], y: [0, 40, 10], d: 38 },
  { color: 'rgb(255 255 255 / 0.03)', size: '65vmax', bottom: '-35vmax', right: '-30vmax', x: [0, -50, 20], y: [0, -40, 15], d: 44 },
  { color: 'rgb(255 255 255 / 0.03)', size: '50vmax', top: '30%', left: '40%', x: [0, -40, 30], y: [0, 30, -25], d: 32 },
] as const;
/** Off while the orbs are retired (display:none). */
const ORBS_DRIFT = false;

export function AmbientMesh() {
  const still = useReducedMotion() ?? false;
  const light = useFlag('lightTheme'); // the aura only exists in the light look (Dec 19, 2026)
  return (
    <div aria-hidden className="sg-mesh">
      {light && <AuraBackground />}
      <div className="sg-mesh-plane">
      {ORBS.map((o, i) => (
        <motion.span key={i} className="sg-orb"
          style={{ '--sg-orb': o.color, width: o.size, top: 'top' in o ? o.top : undefined, left: 'left' in o ? o.left : undefined,
            bottom: 'bottom' in o ? o.bottom : undefined, right: 'right' in o ? o.right : undefined } as MotionStyle}
          // The orbs are hidden (.sg-orb display:none since Dec 14, 2026), so they no longer animate: an endless loop on an
          // invisible element only burned frames (Dec 16, 2026 audit). Set ORBS_DRIFT to true if the orbs come back.
          animate={still || !ORBS_DRIFT ? undefined : { x: [...o.x], y: [...o.y] }}
          transition={{ duration: o.d, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }} />
      ))}
      </div>
    </div>
  );
}
