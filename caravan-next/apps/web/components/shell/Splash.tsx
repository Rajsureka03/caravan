'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { accountCreatedAt, firstName, getSession } from '@/lib/auth';
import { apple } from '@/components/motion/primitives';
import { isOn } from '@/lib/flags';
import { WelcomeFlagOrb } from './WelcomeFlagOrb';

export const SPLASH_MS = 2000;
/** With the flag orb (flag `welcomeOrb`) the welcome stays long enough to see a couple of flags; Pause holds it open. */
export const ORB_SPLASH_MS = 9000;
const KEY = 'caravan_splash_v1';
/** The flag orb greets members whose account is at most this many days old (Dec 18, 2026, Raj: new members only). */
export const NEW_MEMBER_DAYS = 14;
/** How long the welcome waits for the account's age before showing the plain splash instead. */
const AGE_WAIT_MS = 1500;
export const isNewMember = (createdAt: string | null | undefined, now = Date.now()) => {
  const t = createdAt ? Date.parse(createdAt) : NaN;
  return Number.isFinite(t) && now - t >= -60_000 && now - t <= NEW_MEMBER_DAYS * 86_400_000;
};
/** Once per person per browser session: the visitor signed out, then each member who signs in (so signing up right after a
 *  signed-out visit still gets its welcome). Older sessions stored '1', which counts as signed out. */
export const splashSeen = (stored: string | null, who: string) => stored !== null && (stored === who || (who === 'anon' && stored === '1'));
/** No splash on the chat workspace or on sign in / sign up. Community (/) gets it (Dec 16, 2026, Raj): it is the page Caravan
 *  opens on, so it is where a fresh session lands. */
export const splashSkips = (path: string) => ['/chat', '/askcaravan', '/signin', '/signup'].some(p => path === p || path.startsWith(`${p}/`));
/** "Welcome back, Maya" for a signed-in member with a name, else "Welcome back". */
export const splashText = (name: string | null) => name ? `Welcome back, ${name}` : 'Welcome back';

/**
 * Splash (Dec 16, 2026, Raj): once per person per browser session, a two-second "Welcome back" over the app while it settles.
 * Dec 18, 2026: members who joined in the last NEW_MEMBER_DAYS days get the frosted welcome with the flag orb instead.
 * Skip ends it at once (and Escape). Reduced motion: a plain fade, no rise.
 */
export function Splash() {
  const path = usePathname() || '/';
  const reduce = useReducedMotion();
  const [show, setShow] = useState(false), [text, setText] = useState('Welcome back');
  const [orb, setOrb] = useState(false), heldRef = useRef(false);
  useEffect(() => {
    if (splashSkips(path)) return;
    const s = getSession(), who = s?.user.id ?? 'anon';
    try { if (splashSeen(sessionStorage.getItem(KEY), who)) return; sessionStorage.setItem(KEY, who); } catch { return; }
    let t = 0, done = false;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setShow(false); };
    const open = (withOrb: boolean) => {
      if (done) return; done = true;
      setOrb(withOrb); setText(splashText(firstName(getSession()))); setShow(true);
      t = window.setTimeout(() => setShow(v => (heldRef.current ? v : false)), withOrb ? ORB_SPLASH_MS : SPLASH_MS);
      document.addEventListener('keydown', key);
    };
    // The orb: members who joined in the last NEW_MEMBER_DAYS days, or this device's ?flags=welcomeOrb test switch.
    if (isOn('welcomeOrb')) open(true);
    else if (!s) open(false);
    else {
      const wait = window.setTimeout(() => open(false), AGE_WAIT_MS);
      void accountCreatedAt().then(at => { clearTimeout(wait); open(isNewMember(at)); });
    }
    return () => { done = true; clearTimeout(t); document.removeEventListener('keydown', key); };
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
