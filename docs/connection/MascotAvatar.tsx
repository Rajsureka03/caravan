/**
 * MascotAvatar: a school's mascot as a layered vector with four states (Nov 11, 2026).
 *
 *   <MascotAvatar school={resolveSchool(user)} state="idle" | "hovered" | "connecting" | "connected" side="left" size={160} reach={80} />
 *
 * Layers, back to front: brand-colour spotlight · ground shadow (shrinks as the mascot rises) · the drawing with gradient
 * fills and a soft drop shadow · shading and a sheen clipped to the drawing's own outline · a paw for the high-five.
 * States: idle (slow bob) · hovered (lifts and tilts toward the other student) · connecting (squashes and leans in) ·
 * connected (lunges in, the paw high-fives the partner's paw at the bridge's centre, sparks in the school colours).
 * `lite` drops the shadows, sheen and paw for the small floating mascots.
 *
 * The drawings are ORIGINAL animals in each school's colours, not the universities' official characters (Buzz, Hairy Dawg,
 * Tim the Beaver, the Stanford Tree): those are trademarks and need each school's licence. Put licensed art in
 * `SchoolBrand.asset` and it is shown instead, falling back to the drawing if it fails to load.
 * New animals: registerMascot('owl', '<svg parts in a 120x120 box using classes p s d w ln w-ln ring>').
 */
import { useId, useMemo, useState, type CSSProperties } from 'react';
import { motion, useReducedMotion, type Variants } from 'framer-motion';
import { mix, type ResolvedSchool } from './schools';
import { Burst } from './particles';

export type MascotState = 'idle' | 'hovered' | 'connecting' | 'connected';
export type Side = 'left' | 'right';

/* 120x120 drawings. Classes: p = primary, s = secondary, d = ink, w = white, ln = ink line, w-ln = white line, ring = secondary ring.
   Static, authored markup only (never user input), so it is injected as-is. */
const PARTS = new Map<string, string>(Object.entries({
  bee: '<ellipse class="w" cx="42" cy="44" rx="15" ry="22" transform="rotate(-28 42 44)"/><ellipse class="w" cx="78" cy="44" rx="15" ry="22" transform="rotate(28 78 44)"/><ellipse class="p" cx="60" cy="74" rx="26" ry="31"/><path class="d" d="M35 66h50v8H35zM39 82h42v8H39z"/><path class="d" d="M54 103l6 14 6-14z"/><circle class="s" cx="60" cy="40" r="16"/><circle class="w" cx="54" cy="38" r="4.5"/><circle class="w" cx="66" cy="38" r="4.5"/><circle class="d" cx="55" cy="39" r="2"/><circle class="d" cx="67" cy="39" r="2"/><path class="ln" d="M53 26 45 11M67 26l8-15"/><circle class="p" cx="45" cy="11" r="4"/><circle class="p" cx="75" cy="11" r="4"/>',
  dog: '<path class="s" d="M24 44Q14 20 40 26l2 22zM96 44q10-24-16-18l-2 22z"/><rect class="p" x="26" y="30" width="68" height="66" rx="30"/><ellipse class="w" cx="60" cy="76" rx="25" ry="17"/><ellipse class="d" cx="60" cy="67" rx="8.5" ry="5.5"/><path class="ln" d="M49 81q11 8 22 0M38 45l13 5M82 45l-13 5"/><circle class="d" cx="46" cy="55" r="5"/><circle class="d" cx="74" cy="55" r="5"/><rect class="s" x="33" y="96" width="54" height="11" rx="5.5"/><circle class="w" cx="45" cy="101.5" r="2.5"/><circle class="w" cx="60" cy="101.5" r="2.5"/><circle class="w" cx="75" cy="101.5" r="2.5"/>',
  bear: '<circle class="p" cx="33" cy="34" r="15"/><circle class="p" cx="87" cy="34" r="15"/><circle class="s" cx="33" cy="34" r="7"/><circle class="s" cx="87" cy="34" r="7"/><circle class="p" cx="60" cy="66" r="39"/><ellipse class="s" cx="60" cy="81" rx="19" ry="15"/><ellipse class="d" cx="60" cy="74" rx="7.5" ry="5.5"/><path class="ln" d="M52 86q8 6 16 0"/><circle class="d" cx="46" cy="58" r="4.5"/><circle class="d" cx="74" cy="58" r="4.5"/>',
  tiger: '<path class="p" d="M25 44l7-28 19 15zM95 44l-7-28-19 15z"/><circle class="p" cx="60" cy="66" r="39"/><path class="d" d="M60 28l-6 13h12zM28 58l15 4-15 5zM92 58l-15 4 15 5zM32 77l13 2-13 5zM88 77l-13 2 13 5z"/><ellipse class="w" cx="60" cy="83" rx="21" ry="15"/><path class="d" d="M53 74h14l-7 8z"/><path class="ln" d="M60 82v5M51 89q9 5 18 0"/><ellipse class="s" cx="46" cy="60" rx="5" ry="6"/><ellipse class="s" cx="74" cy="60" rx="5" ry="6"/><ellipse class="d" cx="46" cy="60" rx="2" ry="5"/><ellipse class="d" cx="74" cy="60" rx="2" ry="5"/>',
  bird: '<path class="p" d="M49 32l6-20 6 15 9-13v19z"/><path class="s" d="M21 70q7 26 30 30-15-13-16-34zM99 70q-7 26-30 30 15-13 16-34z"/><circle class="p" cx="60" cy="66" r="38"/><ellipse class="w" cx="60" cy="63" rx="25" ry="20"/><circle class="d" cx="50" cy="59" r="5.5"/><circle class="d" cx="70" cy="59" r="5.5"/><circle class="w" cx="51.5" cy="57.5" r="1.8"/><circle class="w" cx="71.5" cy="57.5" r="1.8"/><path class="s" d="M51 70h18l-9 15z"/>',
  wolf: '<path class="p" d="M27 50l7-38 21 23zM93 50l-7-38-21 23z"/><path class="s" d="M34 42l3-19 11 12zM86 42l-3-19-11 12z"/><path class="p" d="M23 52q37-32 74 0l-12 38-25 20-25-20z"/><path class="w" d="M42 71l18 35 18-35q-18-10-36 0z"/><ellipse class="d" cx="60" cy="96" rx="7.5" ry="5"/><path class="d" d="M39 59l14 4-11 4zM81 59l-14 4 11 4z"/>',
  lion: '<path class="s" d="M60 6l12 14 18-6 2 18 18 6-10 16 12 14-16 8 2 18H80l-8 16-12-12-12 12-8-16H22l2-18-16-8 12-14-10-16 18-6 2-18 18 6z"/><circle class="p" cx="60" cy="62" r="30"/><ellipse class="w" cx="60" cy="75" rx="16" ry="12"/><path class="d" d="M53 67h14l-7 8z"/><path class="ln" d="M60 75v4M53 81q7 4 14 0"/><circle class="d" cx="49" cy="56" r="4.5"/><circle class="d" cx="71" cy="56" r="4.5"/>',
  horse: '<path class="p" d="M38 108l4-46q2-32 28-41l4-11 7 13q17 10 21 35 2 13-9 14l-17-6-10 42z"/><path class="s" d="M42 62q2-32 28-41l-6 13-9 2 2 11-11 4 4 11z"/><circle class="d" cx="80" cy="43" r="4.5"/><circle class="d" cx="94" cy="66" r="3"/><path class="ln w-ln" d="M65 52l30 10M65 52l-2 14"/>',
  devil: '<path class="s" d="M30 42Q18 12 41 17q-4 11 4 20zM90 42q12-30-11-25 4 11-4 20z"/><path class="p" d="M25 52q35-34 70 0 2 37-35 57-37-20-35-57z"/><path class="w" d="M37 58l17 6-15 4zM83 58l-17 6 15 4z"/><path class="d" d="M41 80q19 18 38 0-19 9-38 0z"/><path class="s" d="M54 102l6 15 6-15z"/>',
  tree: '<rect class="s" x="53" y="86" width="14" height="25" rx="2"/><path class="p" d="M60 7l25 33H73l20 25H79l20 27H21l20-27H27l20-25H35z"/><path class="w" d="M60 19l8 11H52z" opacity=".55"/>',
  cat: '<path class="p" d="M25 52l4-38 25 21zM95 52l-4-38-25 21z"/><path class="s" d="M32 43l2-19 12 11zM88 43l-2-19-12 11z"/><ellipse class="p" cx="60" cy="68" rx="39" ry="35"/><ellipse class="s" cx="46" cy="62" rx="7.5" ry="8.5"/><ellipse class="s" cx="74" cy="62" rx="7.5" ry="8.5"/><ellipse class="d" cx="46" cy="62" rx="2.5" ry="7"/><ellipse class="d" cx="74" cy="62" rx="2.5" ry="7"/><path class="w" d="M55 76h10l-5 6z"/><path class="ln w-ln" d="M28 78h19M28 87l19-5M92 78H73M92 87l-19-5"/>',
  gator: '<path class="p" d="M8 64q2-17 22-19l74 6q10 2 8 10L30 66z"/><path class="p" d="M14 71h90q7 2 2 10l-76 4q-14-2-16-14z"/><path class="w" d="M40 66l3 7 3-7zM54 66l3 7 3-7zM68 66l3 7 3-7zM82 66l3 7 3-7zM47 71l3-6 3 6zM61 71l3-6 3 6zM75 71l3-6 3 6z"/><circle class="p" cx="33" cy="42" r="11"/><circle class="s" cx="33" cy="42" r="6.5"/><circle class="d" cx="34" cy="42" r="3"/><circle class="d" cx="104" cy="55" r="2"/><path class="s" d="M48 50l5-6 5 6zM62 51l5-6 5 6zM76 52l5-6 5 6z"/>',
  beaver: '<circle class="p" cx="31" cy="33" r="12"/><circle class="p" cx="89" cy="33" r="12"/><circle class="s" cx="31" cy="33" r="5.5"/><circle class="s" cx="89" cy="33" r="5.5"/><ellipse class="p" cx="60" cy="64" rx="41" ry="39"/><ellipse class="s" cx="60" cy="82" rx="23" ry="16"/><circle class="d" cx="45" cy="56" r="5.5"/><circle class="d" cx="75" cy="56" r="5.5"/><circle class="w" cx="47" cy="54" r="1.8"/><circle class="w" cx="77" cy="54" r="1.8"/><ellipse class="d" cx="60" cy="71" rx="9" ry="6"/><path class="w" d="M51.5 85h17v14q0 4-4 4h-9q-4 0-4-4z"/><path class="ln" d="M60 86v16M37 76l-11-3M37 81l-11 2M83 76l11-3M83 81l11 2"/>',
}));
const MONO = '<circle class="p" cx="60" cy="60" r="44"/><circle class="ring" cx="60" cy="60" r="36"/>';

export function registerMascot(kind: string, parts: string) { PARTS.set(kind, parts); }

const INK = '#0B1220';

/** The drawing alone, with its lighting. Used by MascotAvatar and the floating minis. */
export function MascotArt({ school, lite = false, className, style }: { school: ResolvedSchool; lite?: boolean; className?: string; style?: CSSProperties }) {
  const uid = 'm' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const [broken, setBroken] = useState(false);
  const parts = PARTS.get(school.mascot) ?? MONO;
  const isMono = !PARTS.has(school.mascot);
  const css = useMemo(() => `
    .${uid} > *{stroke:${INK};stroke-width:2.6;stroke-linejoin:round;paint-order:stroke}
    .${uid} .p{fill:url(#${uid}-p)} .${uid} .s{fill:url(#${uid}-s)} .${uid} .d{fill:${INK}} .${uid} .w{fill:#fff}
    .${uid} .ln{fill:none;stroke:${INK};stroke-width:3.2;stroke-linecap:round} .${uid} .w-ln{stroke:#fff}
    .${uid} .ring{fill:none;stroke:url(#${uid}-s);stroke-width:3}
    .${uid}k > *{fill:#fff;stroke:#fff;stroke-width:2.6;stroke-linejoin:round} .${uid}k .ln,.${uid}k .ring{fill:none}`, [uid]);

  if (school.asset && !broken) {
    return <img src={school.asset} alt="" draggable={false} onError={() => setBroken(true)} className={className}
      style={{ ...style, objectFit: 'contain', filter: lite ? undefined : 'drop-shadow(0 4px 6px rgba(0,0,0,.45))' }} />;
  }
  const initials = school.initials;
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false" className={className} style={{ overflow: 'visible', ...style }}>
      <defs>
        <style>{css}</style>
        <linearGradient id={`${uid}-p`} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor={mix(school.primary, '#FFFFFF', 0.3)} /><stop offset="0.55" stopColor={school.primary} /><stop offset="1" stopColor={mix(school.primary, '#000000', 0.32)} />
        </linearGradient>
        <linearGradient id={`${uid}-s`} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor={mix(school.secondary, '#FFFFFF', 0.3)} /><stop offset="0.55" stopColor={school.secondary} /><stop offset="1" stopColor={mix(school.secondary, '#000000', 0.3)} />
        </linearGradient>
        {!lite && <>
          <filter id={`${uid}-sh`} x="-30%" y="-30%" width="160%" height="170%">
            <feDropShadow dx="0" dy="3.5" stdDeviation="3" floodColor="#000" floodOpacity="0.5" />
          </filter>
          <mask id={`${uid}-k`} maskUnits="userSpaceOnUse" x="-10" y="-10" width="140" height="140">
            <g className={`${uid}k`} dangerouslySetInnerHTML={{ __html: parts }} />
          </mask>
          <radialGradient id={`${uid}-sheen`} cx="0.3" cy="0.2" r="0.55">
            <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.55" /><stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${uid}-shade`} x1="0.2" y1="0.1" x2="0.8" y2="1">
            <stop offset="0.45" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.38" />
          </linearGradient>
          <radialGradient id={`${uid}-rim`} cx="0.85" cy="0.9" r="0.45">
            <stop offset="0" stopColor={school.accent} stopOpacity="0.5" /><stop offset="1" stopColor={school.accent} stopOpacity="0" />
          </radialGradient>
        </>}
      </defs>
      <g filter={lite ? undefined : `url(#${uid}-sh)`}>
        <g className={uid} dangerouslySetInnerHTML={{ __html: parts }} />
        {isMono && (
          <text x="60" y="61" textAnchor="middle" dominantBaseline="central" fill="#fff" stroke={INK} strokeWidth="1.5" paintOrder="stroke"
            style={{ font: `800 ${initials.length > 2 ? 24 : 30}px/1 "Bricolage Grotesque", Figtree, system-ui, sans-serif`, letterSpacing: '-0.02em' }}>{initials}</text>
        )}
      </g>
      {!lite && (
        <g mask={`url(#${uid}-k)`} pointerEvents="none">
          <rect x="-10" y="-10" width="140" height="140" fill={`url(#${uid}-shade)`} />
          <rect x="-10" y="-10" width="140" height="140" fill={`url(#${uid}-rim)`} />
          <rect x="-10" y="-10" width="140" height="140" fill={`url(#${uid}-sheen)`} />
        </g>
      )}
    </svg>
  );
}

/* ---------- states ---------- */
type Custom = { dir: 1 | -1; lean: number };
const SPRING = { type: 'spring', stiffness: 320, damping: 18 } as const;
const body: Variants = {
  idle: { x: 0, rotate: 0, scaleX: 1, scaleY: 1, y: 0, transition: SPRING },
  hovered: ({ dir }: Custom) => ({ x: dir * 4, y: -8, rotate: dir * 5, scaleX: 1.05, scaleY: 1.05, transition: SPRING }),
  connecting: ({ dir, lean }: Custom) => ({ x: dir * lean * 0.35, y: 4, rotate: dir * 7, scaleX: 1.04, scaleY: 0.95, transition: { duration: 0.5, ease: [0.3, 0, 0.2, 1] } }),
  connected: ({ dir, lean }: Custom) => ({
    x: [dir * lean * 0.35, dir * lean, dir * lean * 0.6], y: [4, -14, -2], rotate: [dir * 7, dir * 14, dir * 4],
    scaleX: [1.04, 0.96, 1], scaleY: [0.95, 1.08, 1], transition: { duration: 0.85, times: [0, 0.4, 1], ease: 'easeOut' },
  }),
};
const paw: Variants = {
  idle: { opacity: 0, x: 0, y: 18, scale: 0.5, rotate: 0, transition: { duration: 0.25 } },
  hovered: { opacity: 0, x: 0, y: 18, scale: 0.5, rotate: 0 },
  connecting: ({ dir }: Custom) => ({ opacity: 1, x: dir * 4, y: 2, scale: 0.85, rotate: dir * 20, transition: { duration: 0.4 } }),
  connected: ({ dir, travel }: Custom & { travel: number }) => ({
    opacity: [1, 1, 1, 0], x: [dir * 4, dir * travel, dir * (travel - 4), dir * travel * 0.4], y: [2, -26, -24, 14],
    scale: [0.85, 1.12, 1, 0.6], rotate: [dir * 20, dir * 35, dir * 30, 0],
    transition: { duration: 1.3, times: [0, 0.3, 0.62, 1], ease: 'easeOut' },
  }),
};
const glowV: Variants = {
  idle: { opacity: 0.55, scale: 1 }, hovered: { opacity: 0.85, scale: 1.08 },
  connecting: { opacity: [0.6, 1, 0.6], scale: [1, 1.12, 1], transition: { duration: 0.9, repeat: Infinity } },
  connected: { opacity: [1, 0.75], scale: [1.25, 1.05], transition: { duration: 0.9 } },
};

export interface MascotAvatarProps {
  school: ResolvedSchool;
  state?: MascotState;
  side?: Side;       // which way is "toward the other student"
  size?: number;     // px
  reach?: number;    // px from this avatar's inner edge to the meeting point (half the bridge); sizes the lean and high-five
  className?: string;
}

export function MascotAvatar({ school, state = 'idle', side = 'left', size = 160, reach = 60, className }: MascotAvatarProps) {
  const reduce = useReducedMotion() ?? false;
  const [hover, setHover] = useState(false);
  const shown: MascotState = hover && (state === 'idle' || state === 'connected') ? 'hovered' : state;
  const dir: 1 | -1 = side === 'left' ? 1 : -1;
  const lean = Math.min(reach * 0.4, 30);
  const pawSize = Math.round(size * 0.26);
  const travel = Math.max(0, reach - lean + size * 0.02 - pawSize * 0.5);
  const custom = { dir, lean, travel };

  return (
    <div className={`relative ${className ?? ''}`} style={{ width: size, height: size * 1.12 }}
      onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      {/* brand spotlight */}
      <motion.div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[44%] rounded-full blur-2xl"
        style={{ x: '-50%', y: '-50%', width: size * 1.25, height: size * 1.25, background: `radial-gradient(circle, ${school.glow} 0%, transparent 65%)` }}
        variants={glowV} initial="idle" animate={reduce ? 'idle' : shown} />
      {/* ground shadow */}
      <motion.div aria-hidden="true" className="absolute left-1/2 h-3 rounded-[50%] bg-black/55 blur-[6px]"
        style={{ x: '-50%', top: size * 0.97, width: size * 0.62 }}
        animate={reduce ? undefined : { scaleX: shown === 'hovered' ? 0.82 : shown === 'connected' ? [1, 0.7, 1] : [1, 0.9, 1], opacity: shown === 'hovered' ? 0.35 : 0.55 }}
        transition={shown === 'hovered' ? SPRING : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.div className="absolute inset-x-0 top-0" style={{ height: size, transformOrigin: '50% 90%' }}
        custom={custom} variants={body} initial="idle" animate={reduce ? 'idle' : shown}>
        {/* slow bob, independent of the state transforms */}
        <motion.div className="h-full w-full" animate={reduce || shown === 'hovered' ? { y: 0 } : { y: [0, -5, 0] }}
          transition={reduce || shown === 'hovered' ? SPRING : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}>
          <MascotArt school={school} className="h-full w-full" />
        </motion.div>
        {/* high-five paw on the inner side */}
        {!reduce && (
          <motion.svg aria-hidden="true" viewBox="0 0 40 40" className="absolute" custom={custom} variants={paw} initial="idle" animate={shown}
            style={{ width: pawSize, height: pawSize, top: size * 0.5, [side === 'left' ? 'right' : 'left']: -pawSize * 0.15, overflow: 'visible' }}>
            <ellipse cx="20" cy="24" rx="13" ry="12" fill={school.primary} stroke={INK} strokeWidth="2.4" />
            <ellipse cx="20" cy="26" rx="6.5" ry="5" fill={school.secondary} stroke={INK} strokeWidth="1.6" />
            {[8, 16, 24, 32].map((x, i) => <ellipse key={x} cx={x} cy={i === 0 || i === 3 ? 14 : 10} rx="4" ry="4.6" fill={school.primary} stroke={INK} strokeWidth="2" />)}
          </motion.svg>
        )}
      </motion.div>
      {state === 'connected' && !reduce && (
        <div className="pointer-events-none absolute left-1/2 top-[45%]"><Burst colors={[school.accent, school.primary, school.secondary, '#FFFFFF']} count={16} distance={size * 0.75} /></div>
      )}
    </div>
  );
}
