/**
 * EnergyBridge: the connector between the two mascots (Nov 11, 2026).
 * connecting: two beams grow from each mascot toward the centre, each in its school's colour, fading to white where they meet.
 * connected:  the beams fuse: a white core flashes with a shock ring in both colours, a 🤝 settles in the centre, and a
 *             light pulse keeps travelling along the beam.
 */
import { motion, useReducedMotion } from 'framer-motion';
import type { ResolvedSchool } from './schools';

export type BridgePhase = 'enter' | 'connecting' | 'connected';

export function EnergyBridge({ a, b, phase }: { a: ResolvedSchool; b: ResolvedSchool; phase: BridgePhase }) {
  const reduce = useReducedMotion() ?? false;
  const on = phase !== 'enter';
  const fused = phase === 'connected';
  const grow = reduce ? { duration: 0 } : { duration: 0.95, ease: [0.5, 0, 0.2, 1] };
  return (
    <div aria-hidden="true" className="relative mx-1 flex h-16 items-center sm:mx-3">
      {/* resting track */}
      <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-gradient-to-r from-white/0 via-white/15 to-white/0" />
      {/* beams */}
      <motion.div className="absolute left-0 top-1/2 h-[5px] w-1/2 origin-left rounded-l-full"
        style={{ y: '-50%', background: `linear-gradient(90deg, ${a.accent}, ${a.accent} 55%, #FFFFFF)`, boxShadow: `0 0 14px 2px ${a.glow}` }}
        initial={{ scaleX: 0, opacity: 0 }} animate={{ scaleX: on ? 1 : 0, opacity: on ? 1 : 0 }} transition={grow} />
      <motion.div className="absolute right-0 top-1/2 h-[5px] w-1/2 origin-right rounded-r-full"
        style={{ y: '-50%', background: `linear-gradient(270deg, ${b.accent}, ${b.accent} 55%, #FFFFFF)`, boxShadow: `0 0 14px 2px ${b.glow}` }}
        initial={{ scaleX: 0, opacity: 0 }} animate={{ scaleX: on ? 1 : 0, opacity: on ? 1 : 0 }} transition={grow} />
      {/* travelling light once fused */}
      {fused && !reduce && (
        <div className="absolute inset-x-0 top-1/2 h-[5px] -translate-y-1/2 overflow-hidden rounded-full">
          <motion.div className="h-full w-1/3 bg-gradient-to-r from-transparent via-white/90 to-transparent"
            initial={{ x: '-100%' }} animate={{ x: ['-100%', '300%'] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.4 }} />
        </div>
      )}
      {/* fusion core */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        {fused && !reduce && (
          <motion.span className="absolute left-1/2 top-1/2 -ml-8 -mt-8 block h-16 w-16 rounded-full"
            style={{ boxShadow: `0 0 0 3px ${a.accent}, 0 0 0 6px ${b.accent}` }}
            initial={{ scale: 0.2, opacity: 1 }} animate={{ scale: 3, opacity: 0 }} transition={{ duration: 0.9, ease: 'easeOut' }} />
        )}
        <motion.span className="relative grid h-11 w-11 place-items-center rounded-full border border-white/25 bg-slate-950/80 text-xl backdrop-blur"
          style={{ boxShadow: fused ? `0 0 24px 6px rgba(255,255,255,.35), 0 0 0 1px ${a.accent}, 0 0 40px 10px ${b.glow}` : 'none' }}
          initial={{ scale: 0, opacity: 0 }}
          animate={fused ? { scale: reduce ? 1 : [0, 1.35, 1], opacity: 1 } : { scale: 0, opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.55, ease: 'easeOut' }}>
          🤝
        </motion.span>
      </div>
    </div>
  );
}
