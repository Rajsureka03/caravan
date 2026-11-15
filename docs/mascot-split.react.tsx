/** SUPERSEDED (Nov 11, 2026) by docs/connection/MascotConnectionOverlay.tsx. Kept for reference.
 *
 * Connection celebration: 50/50 split screen with both schools' mascots. React 18 + Tailwind 3 + framer-motion reference
 * (Nov 10, 2026). The live prototype implements the same in caravan-school.js (celebrate) with the Web Animations API.
 *
 * - Plays only for Connect on the Community page or a student's profile card (`source`); anywhere else: a short toast.
 * - Left half = your school (colour + mascot from the left edge), right half = theirs (from the right edge); a glowing seam,
 *   and a burst where they meet. 8–12 mini mascots per half; tapping one pops it into "+1 Connection".
 * - No audio anywhere. Auto-dismisses after 4 s, or Done / Esc; AnimatePresence unmounts everything (timers cleared).
 * - Setting "Show Split-Screen Mascot Animations" (default ON): localStorage + Supabase user metadata enable_mascot_animations.
 *
 * Mascots: ORIGINAL drawings in each school's colours (pass them as `art`), not the universities' official characters
 * (e.g. Buzz, Uga): those are trademarks and need each school's licence. Text sits on #07090E/84% pills: white >= 15:1.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface School { name: string; short: string; team: string; backdrop: string; accent: string; art: ReactNode }
export type CelebrationSource = 'community' | 'card' | 'bell' | 'other';
const ALLOWED: CelebrationSource[] = ['community', 'card'];
const KEY = 'caravan.school.prefs';

/* ---------- preference: enable_mascot_animations ---------- */
export function readAnimationsPref(): boolean {
  try { const p = JSON.parse(localStorage.getItem(KEY) || '{}'); return typeof p.enable_mascot_animations === 'boolean' ? p.enable_mascot_animations : p.celebrate !== false; }
  catch { return true; }
}
export async function saveAnimationsPref(on: boolean, supabase?: SupabaseClient) {
  try { const p = JSON.parse(localStorage.getItem(KEY) || '{}'); localStorage.setItem(KEY, JSON.stringify({ ...p, enable_mascot_animations: on, celebrate: on })); } catch { /* private mode */ }
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  const { error } = await supabase.auth.updateUser({ data: { enable_mascot_animations: on } });
  if (error) console.error('Saving enable_mascot_animations failed:', error);
}
/** Settings row / Connect-modal switch. */
export function MascotAnimationsToggle({ value, onChange }: { value: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-3 rounded-[14px] border border-gray-700 px-3.5 py-3 text-gray-100">
      <span>
        <b className="block text-[14.5px] font-semibold">Show Split-Screen Mascot Animations</b>
        <span className="mt-0.5 block text-[13px] text-gray-400">A 4-second celebration with both schools’ mascots. Off: a short message instead.</span>
      </span>
      <input type="checkbox" role="switch" checked={value} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-5 w-5 flex-none accent-amber-300" />
    </label>
  );
}

/* ---------- the overlay ---------- */
const ease = [0.2, 0.9, 0.3, 1] as const;
const panel = { hidden: (side: 'l' | 'r') => ({ x: side === 'l' ? '-100%' : '100%' }), shown: { x: 0, transition: { duration: 0.42, ease } } };
const hero = { hidden: (side: 'l' | 'r') => ({ x: side === 'l' ? '-120vw' : '120vw', rotate: side === 'l' ? -12 : 12 }),
  shown: { x: 0, rotate: 0, transition: { delay: 0.18, duration: 0.76, ease } } };

interface Mini { id: number; left: number; top: number; size: number; dx: number; dy: number; dur: number }
function makeMinis(sign: 1 | -1, small: boolean): Mini[] {
  const n = small ? 8 : 8 + Math.floor(Math.random() * 5);
  return Array.from({ length: n }, (_, i) => ({ id: i, left: 6 + Math.random() * 74, top: 8 + Math.random() * 74,
    size: (small ? 30 : 40) + Math.round(Math.random() * (small ? 14 : 24)), dx: sign * (8 + Math.random() * 24), dy: -(10 + Math.random() * 26), dur: 1.4 + Math.random() * 0.9 }));
}

function Half({ school, side }: { school: School; side: 'l' | 'r' }) {
  const small = typeof window !== 'undefined' && window.innerWidth < 640;
  const [minis, setMinis] = useState(() => makeMinis(side === 'l' ? 1 : -1, small));
  const [pops, setPops] = useState<{ id: number; left: number; top: number }[]>([]);
  const pop = (m: Mini) => { setMinis((all) => all.filter((x) => x.id !== m.id)); setPops((p) => [...p, { id: m.id, left: m.left, top: m.top }]); };
  return (
    <motion.div custom={side} variants={panel} initial="hidden" animate="shown"
      className={`absolute inset-y-0 w-1/2 overflow-hidden ${side === 'l' ? 'left-0' : 'right-0'}`}
      style={{ background: `radial-gradient(120% 80% at ${side === 'l' ? '100%' : '0%'} 50%, ${school.accent}55 0, transparent 60%), ${school.backdrop}` }}>
      {minis.map((m, i) => (
        <motion.button key={m.id} type="button" tabIndex={-1} aria-hidden="true" onClick={(e: { stopPropagation(): void }) => { e.stopPropagation(); pop(m); }}
          className="absolute grid place-items-center rounded-full bg-gray-100/90 shadow-lg hover:ring-[3px] hover:ring-white"
          style={{ left: `${m.left}%`, top: `${m.top}%`, width: m.size, height: m.size }}
          initial={{ opacity: 0, scale: 0.3, x: side === 'l' ? -60 : 60 }}
          animate={{ opacity: 1, scale: 1, x: [0, m.dx], y: [0, m.dy] }}
          transition={{ opacity: { delay: 0.32 + i * 0.06 }, scale: { delay: 0.32 + i * 0.06 },
            x: { delay: 0.78 + i * 0.06, duration: m.dur, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' },
            y: { delay: 0.78 + i * 0.06, duration: m.dur, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' } }}>
          <span className="h-4/5 w-4/5">{school.art}</span>
        </motion.button>
      ))}
      <AnimatePresence>
        {pops.map((p) => (
          <motion.span key={p.id} aria-hidden="true" onAnimationComplete={() => setPops((all) => all.filter((x) => x.id !== p.id))}
            className="pointer-events-none absolute z-10 whitespace-nowrap rounded-full border-2 bg-[#07090E] px-3 py-1 text-sm font-extrabold text-white"
            style={{ left: `${p.left}%`, top: `${p.top}%`, borderColor: school.accent }}
            initial={{ opacity: 0, y: 0, scale: 0.6 }} animate={{ opacity: [0, 1, 1, 0], y: [0, -20, -48, -76], scale: [0.6, 1, 1, 0.96] }}
            transition={{ duration: 0.9, ease: 'easeOut' }}>+1 Connection</motion.span>
        ))}
      </AnimatePresence>
      <motion.div custom={side} variants={hero} initial="hidden" animate="shown"
        className={`absolute top-1/2 z-[2] grid h-[min(30vw,220px)] w-[min(30vw,220px)] -translate-y-1/2 place-items-center rounded-full bg-gray-100 shadow-2xl ring-[6px] ring-white/15 ${side === 'l' ? 'right-[clamp(8px,2.5vw,28px)]' : 'left-[clamp(8px,2.5vw,28px)]'}`}>
        <span className="h-[78%] w-[78%]">{school.art}</span>
      </motion.div>
      <span aria-hidden="true" className={`absolute top-[calc(50%+min(15vw,110px)+18px)] z-[2] rounded-full bg-[#07090E]/70 px-3 py-1 text-[15px] font-bold text-white ${side === 'l' ? 'right-[clamp(8px,2.5vw,28px)]' : 'left-[clamp(8px,2.5vw,28px)]'}`}>{school.short}</span>
    </motion.div>
  );
}

function Burst({ colors }: { colors: string[] }) {
  const bits = useMemo(() => Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * Math.PI * 2 + Math.random() * 0.5, d = 140 + Math.random() * 260; return { i, x: Math.cos(a) * d, y: Math.sin(a) * d, r: Math.random() * 540 - 270 }; }), []);
  return (
    <div aria-hidden="true" className="absolute left-1/2 top-1/2 z-[4]">
      {bits.map((b) => (
        <motion.i key={b.i} className={`absolute block ${b.i % 3 === 0 ? 'h-[11px] w-[11px] rounded-full' : 'h-4 w-2.5 rounded-sm'}`} style={{ background: colors[b.i % colors.length] }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }} animate={{ x: b.x, y: b.y, rotate: b.r, opacity: [1, 1, 0], scale: 1 }}
          transition={{ duration: 1.15, ease: [0.15, 0.7, 0.3, 1] }} />
      ))}
    </div>
  );
}

export function SplitCelebration({ me, them, otherName, onClose }: { me: School; them: School; otherName: string; onClose: () => void }) {
  const done = useRef<HTMLButtonElement>(null);
  const [met, setMet] = useState(false);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null; done.current?.focus();
    const t1 = setTimeout(() => setMet(true), 900), t2 = setTimeout(onClose, 4000);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } else if (e.key === 'Tab') { e.preventDefault(); done.current?.focus(); } };
    document.addEventListener('keydown', key, true);
    return () => { clearTimeout(t1); clearTimeout(t2); document.removeEventListener('keydown', key, true); back?.focus?.(); };
  }, [onClose]);
  const same = me.name === them.name;
  return (
    <motion.div role="dialog" aria-modal="true" aria-labelledby="sp-t" aria-describedby="sp-d" className="fixed inset-0 z-[100] overflow-hidden bg-[#07090E]"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
      <Half school={me} side="l" />
      <Half school={them} side="r" />
      <motion.div aria-hidden="true" className="absolute inset-y-0 left-1/2 z-[3] w-1 -ml-0.5 bg-gradient-to-b from-transparent via-white to-transparent shadow-[0_0_18px_6px_rgba(255,255,255,.55),0_0_48px_16px_rgba(255,236,170,.35)]"
        initial={{ opacity: 0, scaleY: 0 }} animate={met ? { opacity: 1, scaleY: 1, scaleX: [1, 3, 1] } : { opacity: 1, scaleY: 1 }} transition={{ duration: met ? 0.52 : 0.38, delay: met ? 0 : 0.3 }} />
      {met && <Burst colors={[me.accent, them.accent, '#FFFFFF']} />}
      <motion.div className="pointer-events-none absolute inset-x-0 bottom-[max(7vh,56px)] z-[5] mx-auto w-[min(560px,calc(100%-32px))] rounded-[18px] bg-[#07090E]/[.84] px-[18px] py-3.5 text-center max-sm:bottom-auto max-sm:top-[72px]"
        initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.4 }}>
        <h2 id="sp-t" className="m-0 font-display text-[clamp(22px,4vw,34px)] font-bold leading-tight tracking-tight text-white">You’re connected!</h2>
        <p id="sp-d" className="mt-1.5 text-[15px] text-gray-200">{same ? `Two ${them.team}: you and ${otherName} at ${them.short}.` : `${me.team} meet ${them.team}: you and ${otherName} from ${them.short}.`}</p>
      </motion.div>
      <span aria-hidden="true" className="absolute left-1/2 top-5 z-[5] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#07090E]/70 px-3 py-1 text-[13px] font-semibold text-gray-100 max-sm:bottom-4 max-sm:top-auto">Tap the little mascots</span>
      <button ref={done} type="button" onClick={onClose} className="absolute right-4 top-3.5 z-[6] min-h-11 rounded-full border-2 border-white bg-[#07090E] px-[22px] text-[15px] font-bold text-white hover:bg-gray-800 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-white">Done</button>
    </motion.div>
  );
}

/* ---------- the trigger: scope + preference, with the toast fallback ---------- */
export function useConnectionCelebration(opts: { mySchool: School; reducedMotion?: boolean }) {
  const [state, setState] = useState<null | { kind: 'split'; them: School; name: string } | { kind: 'toast'; text: string }>(null);
  const celebrate = useCallback((other: { name: string; school: School }, source: CelebrationSource) => {
    if (!ALLOWED.includes(source) || !readAnimationsPref() || opts.reducedMotion) setState({ kind: 'toast', text: `You and ${other.name} are connected` });
    else setState({ kind: 'split', them: other.school, name: other.name });
  }, [opts.reducedMotion]);
  const close = useCallback(() => setState(null), []);
  useEffect(() => { if (state?.kind !== 'toast') return; const t = setTimeout(close, 6000); return () => clearTimeout(t); }, [state, close]);
  const view = (
    <>
      <AnimatePresence>{state?.kind === 'split' && <SplitCelebration key="sp" me={opts.mySchool} them={state.them} otherName={state.name} onClose={close} />}</AnimatePresence>
      {state?.kind === 'toast' && (
        <div role="status" className="fixed bottom-5 left-1/2 z-[100] -translate-x-1/2 rounded-2xl border border-gray-700 bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white shadow-2xl">{state.text}</div>
      )}
    </>
  );
  return { celebrate, view };
}
