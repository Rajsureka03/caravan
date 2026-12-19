'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { firstName, getSession } from '@/lib/auth';
import { apple } from '@/components/motion/primitives';
import { isOn, useFlag } from '@/lib/flags';
import { WelcomeFlagOrb } from './WelcomeFlagOrb';

export const SPLASH_MS = 2000;
/** With the flag orb (flag `welcomeOrb`) the welcome stays long enough to see a couple of flags; Pause holds it open. */
export const ORB_SPLASH_MS = 9000;
const KEY = 'caravan_splash_v1';
/** No splash on the chat workspace or on sign in / sign up. Community (/) gets it (Dec 16, 2026, Raj): it is the page Caravan
 *  opens on, so it is where a fresh session lands. */
export const splashSkips = (path: string) => ['/chat', '/askcaravan', '/signin', '/signup'].some(p => path === p || path.startsWith(`${p}/`));
/** "Welcome back, Maya" for a signed-in member with a name, else "Welcome back". */
export const splashText = (name: string | null) => name ? `Welcome back, ${name}` : 'Welcome back';

/**
 * Splash (Dec 16, 2026, Raj): once per browser session, a two-second "Welcome back" over the app while it settles.
 * Skip ends it at once (and Escape). Reduced motion: a plain fade, no rise.
 */
export function Splash() {
  const path = usePathname() || '/';
  const reduce = useReducedMotion();
  const [show, setShow] = useState(false), [text, setText] = useState('Welcome back');
  const orb = useFlag('welcomeOrb'), heldRef = useRef(false);
  useEffect(() => {
    if (splashSkips(path)) return;
    try { if (sessionStorage.getItem(KEY)) return; sessionStorage.setItem(KEY, '1'); } catch { return; }
    setText(splashText(firstName(getSession())));
    setShow(true);
    const t = setTimeout(() => setShow(v => (heldRef.current ? v : false)), isOn('welcomeOrb') ? ORB_SPLASH_MS : SPLASH_MS);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setShow(false); };
    document.addEventListener('keydown', key);
    return () => { clearTimeout(t); document.removeEventListener('keydown', key); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once per mount
  return (
    <AnimatePresence>
      {show && !orb && (
        <motion.div key="splash" role="status" aria-live="polite" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[2000] grid place-items-center bg-[#0A0A0B] px-6 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
          <motion.p initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={apple}
            className="text-balance text-center text-[clamp(28px,6vw,48px)] font-semibold tracking-display text-ink">{text}</motion.p>
          <button type="button" onClick={() => setShow(false)} className="btn-secondary absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-6 h-11 px-5">Skip</button>
        </motion.div>
      )}
      {show && orb && (
        // Frosted, not flat (Dec 18, 2026): the app shows through, blurred, under a cool spatial glow.
        <motion.div key="splash-orb" role="dialog" aria-modal="true" aria-labelledby="splash-h" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
          className="spatial-frost fixed inset-0 z-[2000] grid place-items-center overflow-y-auto px-6 py-[max(1.5rem,env(safe-area-inset-top))]">
          <div className="grid justify-items-center gap-6">
            <motion.h1 id="splash-h" initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={apple}
              className="text-balance text-center text-[clamp(28px,6vw,44px)] font-semibold tracking-display text-ink">{text}</motion.h1>
            <WelcomeFlagOrb size={240} onPausedChange={p => { heldRef.current = p; }} />
            <button type="button" autoFocus onClick={() => setShow(false)} className="btn-primary h-12 min-w-[180px] px-6 text-[15px]">Continue</button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
