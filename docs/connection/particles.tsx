/**
 * Particles for the connection overlay (Nov 11, 2026).
 *
 *   <Burst colors={[...]} />      a one-shot spring burst from its parent's origin (confetti + sparks), then it's gone.
 *   <ParticleField a={...} b={...} />  mini mascots of both schools drifting on their own half of the screen.
 *     Tapping one pops it into a burst in that school's colours; a new one drifts in a moment later, so the field never empties.
 *
 * Only transform and opacity animate. With reduced motion the minis hold still and a tap just fades them.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { ResolvedSchool } from './schools';
import { MascotArt } from './MascotAvatar';

/* ---------- burst ---------- */
export function Burst({ colors, count = 24, distance = 160, onDone }: { colors: string[]; count?: number; distance?: number; onDone?: () => void }) {
  const bits = useMemo(() => Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
    const d = distance * (0.45 + Math.random() * 0.55);
    return { i, x: Math.cos(a) * d, y: Math.sin(a) * d - distance * 0.15, r: Math.random() * 480 - 240, shape: i % 4 };
  }), [count, distance]);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-0 top-0">
      {bits.map((b) => (
        <motion.i key={b.i}
          className={`absolute -ml-1 -mt-1 block ${b.shape === 0 ? 'h-2.5 w-2.5 rounded-full' : b.shape === 1 ? 'h-3.5 w-2 rounded-[2px]' : b.shape === 2 ? 'h-2 w-2 rotate-45 rounded-[1px]' : 'h-1.5 w-1.5 rounded-full'}`}
          style={{ background: colors[b.i % colors.length], boxShadow: b.shape === 3 ? `0 0 8px 2px ${colors[b.i % colors.length]}` : undefined }}
          initial={{ x: 0, y: 0, scale: 0.2, opacity: 1, rotate: 0 }}
          animate={{ x: b.x, y: b.y, scale: 1, rotate: b.r, opacity: 0 }}
          transition={{ x: { type: 'spring', stiffness: 170, damping: 15 }, y: { type: 'spring', stiffness: 170, damping: 15 },
            scale: { type: 'spring', stiffness: 400, damping: 12 }, rotate: { duration: 1.1 }, opacity: { duration: 0.5, delay: 0.55 } }}
          onAnimationComplete={b.i === 0 ? onDone : undefined} />
      ))}
    </div>
  );
}

/* ---------- floating minis ---------- */
interface Mini { id: number; who: 'a' | 'b'; left: number; top: number; size: number; dx: number; dy: number; dur: number; delay: number }
interface Pop { id: number; who: 'a' | 'b'; left: number; top: number; size: number }

let seq = 0;
/* Each school keeps to its own side, in the space the card leaves visible: the side gutters on wide screens,
   bands above and below the card on phones. */
function makeMini(who: 'a' | 'b', small: boolean, delay = 0): Mini {
  const wide = typeof window !== 'undefined' && window.innerWidth >= 980;
  const r = Math.random();
  const left = wide ? (who === 'a' ? 2 + r * 15 : 82 + r * 14) : (who === 'a' ? 2 + r * 38 : 56 + r * 36);
  const top = wide ? 4 + Math.random() * 88 : (Math.random() < 0.5 ? 2 + Math.random() * 10 : 86 + Math.random() * 8);
  return {
    id: ++seq, who, left, top,
    size: Math.round((small ? 30 : 38) + Math.random() * (small ? 14 : 22)),
    dx: (who === 'a' ? 1 : -1) * (6 + Math.random() * 18), dy: -(8 + Math.random() * 22), dur: 4 + Math.random() * 3, delay,
  };
}

export function ParticleField({ a, b, perSchool }: { a: ResolvedSchool; b: ResolvedSchool; perSchool?: number }) {
  const reduce = useReducedMotion() ?? false;
  const small = typeof window !== 'undefined' && window.innerWidth < 640;
  const n = perSchool ?? (small ? 5 : 8);
  const [minis, setMinis] = useState<Mini[]>(() => [
    ...Array.from({ length: n }, (_, i) => makeMini('a', small, 0.25 + i * 0.07)),
    ...Array.from({ length: n }, (_, i) => makeMini('b', small, 0.25 + i * 0.07)),
  ]);
  const [pops, setPops] = useState<Pop[]>([]);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const pop = useCallback((m: Mini) => {
    setMinis((all) => all.filter((x) => x.id !== m.id));
    setPops((p) => [...p, { id: m.id, who: m.who, left: m.left, top: m.top, size: m.size }]);
    timers.current.push(window.setTimeout(() => setMinis((all) => [...all, makeMini(m.who, small)]), 2200));
  }, [small]);
  const school = (who: 'a' | 'b') => (who === 'a' ? a : b);

  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
      <AnimatePresence>
        {minis.map((m) => {
          const s = school(m.who);
          return (
            <motion.button key={m.id} type="button" tabIndex={-1}
              onClick={(e) => { e.stopPropagation(); pop(m); }}
              className="absolute grid cursor-pointer place-items-center rounded-full bg-slate-900/55 backdrop-blur-md transition-shadow duration-200"
              style={{ left: `${m.left}%`, top: `${m.top}%`, width: m.size, height: m.size,
                boxShadow: `0 0 0 1.5px ${s.accent}, 0 8px 22px -8px ${s.glow}, inset 0 1px 0 rgba(255,255,255,.12)` }}
              initial={{ opacity: 0, scale: 0.3 }}
              animate={reduce ? { opacity: 1, scale: 1 } : { opacity: 1, scale: 1, x: [0, m.dx, 0], y: [0, m.dy, 0], rotate: [0, m.dx > 0 ? 6 : -6, 0] }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.5, transition: { duration: 0.18 } }}
              whileHover={reduce ? undefined : { scale: 1.15 }}
              whileTap={reduce ? undefined : { scale: 0.85 }}
              transition={reduce ? { duration: 0.2 } : {
                opacity: { delay: m.delay, duration: 0.3 }, scale: { delay: m.delay, type: 'spring', stiffness: 300, damping: 16 },
                x: { duration: m.dur, repeat: Infinity, ease: 'easeInOut', delay: m.delay },
                y: { duration: m.dur * 0.9, repeat: Infinity, ease: 'easeInOut', delay: m.delay },
                rotate: { duration: m.dur * 1.2, repeat: Infinity, ease: 'easeInOut', delay: m.delay } }}>
              <MascotArt school={s} lite className="h-[74%] w-[74%]" />
            </motion.button>
          );
        })}
      </AnimatePresence>
      {!reduce && pops.map((p) => {
        const s = school(p.who);
        return (
          <div key={p.id} className="pointer-events-none absolute" style={{ left: `calc(${p.left}% + ${p.size / 2}px)`, top: `calc(${p.top}% + ${p.size / 2}px)` }}>
            <Burst colors={[s.accent, s.primary, s.secondary]} count={14} distance={90} onDone={() => setPops((all) => all.filter((x) => x.id !== p.id))} />
          </div>
        );
      })}
    </div>
  );
}
