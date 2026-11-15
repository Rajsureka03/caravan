/**
 * MascotConnectionOverlay: the moment two students connect, in both schools' colours (Nov 11, 2026).
 * React 18 + TypeScript + Tailwind 3 + framer-motion 11. Replaces docs/mascot-split.react.tsx.
 *
 *   <MascotConnectionOverlay open userA={me} userB={them} onClose={...} onMessage={...} />
 *
 * Any school works: each profile is matched by schoolId or school name (schools.ts, 70 schools); an unknown school gets
 * neutral colours and an initials medallion, and new schools can be added at runtime with registerSchool().
 *
 * Sequence (about 1.4 s): glass overlay fades in → mascots idle → "connecting": they squash and lean in while the two
 * school-coloured beams grow toward the centre → "connected": the beams fuse (white core, shock ring, 🤝), the mascots
 * lunge in and high-five, sparks in each school's colours, and a toast slides up.
 * Floating mini mascots of both schools drift behind the card; tapping one bursts it in that school's colours.
 *
 * Accessibility: role=dialog with a focus trap, Esc closes, focus returns to the opener; the status line is announced;
 * reduced motion skips straight to "connected" with plain fades (no drift, lunge, bursts or travelling light).
 * Auto-closes after `autoCloseMs` (default 7 s) unless the pointer or focus is inside the card; pass null to keep it open.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { resolveSchool, type ResolvedSchool, type StudentProfile } from './schools';
import { MascotAvatar, type MascotState } from './MascotAvatar';
import { ParticleField } from './particles';
import { EnergyBridge, type BridgePhase } from './EnergyBridge';

export interface MascotConnectionOverlayProps {
  open: boolean;
  userA: StudentProfile;            // usually the signed-in student
  userB: StudentProfile;            // the student they just connected with
  onClose: () => void;
  onMessage?: (user: StudentProfile) => void;
  aIsViewer?: boolean;              // label userA as "You" (default true)
  autoCloseMs?: number | null;
}

/* ---------- small pieces ---------- */
function SchoolBadge({ s }: { s: ResolvedSchool }) {
  return (
    <span className="inline-flex max-w-[44vw] items-center gap-2 truncate rounded-full border px-3 py-1 text-[13px] font-semibold text-white sm:max-w-none sm:text-sm"
      style={{ borderColor: s.accent, background: s.tint, boxShadow: `0 0 18px -6px ${s.glow}` }}>
      <span aria-hidden="true" className="h-2.5 w-2.5 flex-none rounded-full ring-1 ring-white/30"
        style={{ background: `linear-gradient(135deg, ${s.primary} 50%, ${s.secondary} 50%)` }} />
      <span className="truncate">{s.short}</span>
    </span>
  );
}

function useViewportWidth() {
  const [w, setW] = useState(() => (typeof window === 'undefined' ? 1024 : window.innerWidth));
  useEffect(() => { const on = () => setW(window.innerWidth); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  return w;
}

function Person({ who, school, state, side, size, reach }: { who: string; school: ResolvedSchool; state: MascotState; side: 'left' | 'right'; size: number; reach: number }) {
  return (
    <div className="flex min-w-0 flex-col items-center">
      <MascotAvatar school={school} state={state} side={side} size={size} reach={reach} />
      <p className="mt-2 max-w-[9.5rem] truncate text-center text-[15px] font-semibold text-white sm:text-base">{who}</p>
      {school.team && <p className="max-w-[9.5rem] truncate text-center text-[13px] text-slate-400">{school.team}</p>}
    </div>
  );
}

/* ---------- the overlay ---------- */
function Overlay({ userA, userB, onClose, onMessage, aIsViewer = true, autoCloseMs = 7000 }: Omit<MascotConnectionOverlayProps, 'open'>) {
  const reduce = useReducedMotion() ?? false;
  const a = useMemo(() => resolveSchool(userA), [userA]);
  const b = useMemo(() => resolveSchool(userB), [userB]);
  const same = a.id === b.id;
  const [phase, setPhase] = useState<BridgePhase>(reduce ? 'connected' : 'enter');
  const [paused, setPaused] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const done = useRef<HTMLButtonElement>(null);
  const bridge = useRef<HTMLDivElement>(null);
  const [reach, setReach] = useState(60);

  const vw = useViewportWidth();
  const size = Math.round(Math.max(92, Math.min(176, vw * 0.24)));

  // half the bridge = how far each mascot's paw must travel to meet in the middle
  useLayoutEffect(() => {
    const el = bridge.current; if (!el) return;
    const ro = new ResizeObserver(() => setReach(el.getBoundingClientRect().width / 2));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  // sequence
  useEffect(() => {
    if (reduce) return;
    const t1 = setTimeout(() => setPhase('connecting'), 280);
    const t2 = setTimeout(() => setPhase('connected'), 1350);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [reduce]);

  // auto-close, paused while the pointer or focus is in the card
  useEffect(() => {
    if (autoCloseMs == null || paused || phase !== 'connected') return;
    const t = setTimeout(onClose, autoCloseMs);
    return () => clearTimeout(t);
  }, [autoCloseMs, paused, phase, onClose]);

  // focus: into the dialog, trapped, back to the opener on close
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    (primary.current ?? done.current)?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'Tab' || !root.current) return;
      const f = [...root.current.querySelectorAll<HTMLElement>('button:not([tabindex="-1"]),a[href]')];
      if (!f.length) return;
      const i = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('keydown', key, true); back?.focus?.(); };
  }, [onClose]);

  const avatarState = (p: BridgePhase): MascotState => (p === 'enter' ? 'idle' : p);
  const nameA = aIsViewer ? 'You' : userA.firstName;
  const fused = phase === 'connected';
  const headline = fused ? 'You’re connected!' : 'Connecting…';
  const line = same
    ? `Two ${a.team || a.short}: ${aIsViewer ? 'you' : userA.firstName} and ${userB.firstName} at ${a.short}.`
    : `${a.team || a.short} meet ${b.team || b.short}: ${aIsViewer ? 'you' : userA.firstName} and ${userB.firstName} from ${b.short}.`;
  const hold = useCallback((on: boolean) => () => setPaused(on), []);

  return (
    <motion.div ref={root} role="dialog" aria-modal="true" aria-labelledby="mco-title" aria-describedby="mco-line"
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-slate-950/85 px-4 backdrop-blur-xl"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
      {/* brand spotlights, one per side */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0"
        style={{ background: `radial-gradient(55% 70% at 0% 50%, ${a.tint}, transparent 70%), radial-gradient(55% 70% at 100% 50%, ${b.tint}, transparent 70%)` }} />
      <ParticleField a={a} b={b} />

      <motion.section
        className="relative w-full max-w-[760px] overflow-hidden rounded-[28px] border border-white/10 bg-slate-900/45 px-4 pb-6 pt-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,.85)] backdrop-blur-2xl sm:px-10 sm:pb-9 sm:pt-8"
        initial={{ y: 24, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
        onPointerEnter={hold(true)} onPointerLeave={hold(false)} onFocus={hold(true)} onBlur={hold(false)}>
        {/* fine-line highlights: a white hairline, and both school colours meeting along the top edge */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
          style={{ background: `linear-gradient(90deg, transparent, ${a.accent} 20%, #FFFFFF 50%, ${b.accent} 80%, transparent)` }} />
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[28px] ring-1 ring-inset ring-white/[0.06]" />

        {/* school badges */}
        <div className="flex items-center justify-center gap-2 sm:gap-3">
          <SchoolBadge s={a} />
          {!same && <><span aria-hidden="true" className="text-lg">🤝</span><SchoolBadge s={b} /></>}
        </div>

        {/* mascots + bridge */}
        <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center sm:mt-7">
          <Person who={nameA} school={a} state={avatarState(phase)} side="left" size={size} reach={reach} />
          <div ref={bridge} style={{ marginBottom: size * 0.12 + 44 }}><EnergyBridge a={a} b={b} phase={phase} /></div>
          <Person who={userB.firstName} school={b} state={avatarState(phase)} side="right" size={size} reach={reach} />
        </div>

        {/* status */}
        <div className="mt-5 text-center sm:mt-6">
          <h2 id="mco-title" aria-live="polite" className="font-display text-[clamp(24px,4vw,34px)] font-bold leading-tight tracking-tight text-white">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={headline} className="inline-block" initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.22 }}>{headline}</motion.span>
            </AnimatePresence>
          </h2>
          <p id="mco-line" className="mx-auto mt-1.5 max-w-[46ch] text-[15px] text-slate-300">{line}</p>
        </div>

        <div className="mt-6 flex flex-col-reverse items-stretch justify-center gap-2.5 sm:flex-row sm:items-center">
          <button ref={done} type="button" onClick={onClose}
            className="min-h-11 rounded-full border border-white/20 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            Done
          </button>
          {onMessage && (
            <button ref={primary} type="button" onClick={() => onMessage(userB)}
              className="min-h-11 rounded-full bg-white px-6 text-[15px] font-semibold text-slate-950 transition-[transform,background-color] hover:bg-slate-200 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              Message {userB.firstName}
            </button>
          )}
        </div>
      </motion.section>

      {/* toast */}
      <AnimatePresence>
        {fused && (
          <motion.div role="status" className="fixed inset-x-0 bottom-[max(20px,env(safe-area-inset-bottom))] z-[101] mx-auto flex w-max max-w-[calc(100%-32px)] items-center gap-3 rounded-2xl border border-white/10 bg-slate-950/90 py-2.5 pl-2.5 pr-4 text-sm font-semibold text-white shadow-2xl backdrop-blur-lg"
            initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
            transition={reduce ? { duration: 0.2 } : { type: 'spring', stiffness: 380, damping: 26, delay: 0.35 }}>
            <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-xl text-base"
              style={{ background: `linear-gradient(135deg, ${a.accent}, ${b.accent})` }}>🎉</span>
            <span className="truncate">{aIsViewer ? 'You' : userA.firstName} and {userB.firstName} are now connected</span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function MascotConnectionOverlay({ open, ...rest }: MascotConnectionOverlayProps) {
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>{open && <Overlay key={`${rest.userA.id}:${rest.userB.id}`} {...rest} />}</AnimatePresence>
    </MotionConfig>
  );
}
