'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { accountCreatedAt, firstName, getSession } from '@/lib/auth';
import { apple } from '@/components/motion/primitives';
import { isOn } from '@/lib/flags';
import { WelcomeFlagOrb } from './WelcomeFlagOrb';

export const SPLASH_MS = 2000;
/** The members' orb welcome lasts two seconds too (Dec 18, 2026, v2), then crossfades into Feed. */
export const ORB_SPLASH_MS = 2000;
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
 * Skip ends it at once (and Escape). Reduced motion: a plain fade, no rise.
 *
 * Members who joined in the last NEW_MEMBER_DAYS days (or ?flags=welcomeOrb on this device) get the ambient welcome instead
 * (Dec 18, 2026, v2): a frosted layer UNDER the tab bar, so the tabs stay usable, with the flag orb turning behind
 * "Welcome back, {name}". No buttons: after 2 s, on one tap anywhere on it, or on Escape it crossfades and scales down
 * into Feed; tapping a tab goes to that tab instead. `phase` makes every way out run once; the seen-key is written only
 * when the welcome actually opens, so a Strict Mode double effect still shows it once.
 */
export function Splash() {
  const path = usePathname() || '/';
  const router = useRouter();
  const reduce = useReducedMotion();
  const [show, setShow] = useState(false), [text, setText] = useState('Welcome back');
  const [orb, setOrb] = useState(false), [orbSize, setOrbSize] = useState(300);
  const phase = useRef<'idle' | 'shown' | 'leaving'>('idle');
  const orbRef = useRef(false), pathRef = useRef(path), openedAt = useRef(path);
  pathRef.current = path;

  const dismiss = useCallback((toFeed: boolean) => {
    if (phase.current !== 'shown') return;
    phase.current = 'leaving';
    setShow(false);
    if (toFeed && orbRef.current && !pathRef.current.startsWith('/feed')) router.push('/feed/');
  }, [router]);

  useEffect(() => {
    let t = 0, wait = 0, cancelled = false;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') dismiss(true); };
    const arm = (withOrb: boolean) => {
      t = window.setTimeout(() => dismiss(true), withOrb ? ORB_SPLASH_MS : SPLASH_MS);
      document.addEventListener('keydown', key);
    };
    const cleanup = () => { cancelled = true; clearTimeout(t); clearTimeout(wait); document.removeEventListener('keydown', key); };
    // Strict Mode runs this twice: the second run finds the welcome already up and only re-arms its timer.
    if (phase.current === 'shown') { arm(orbRef.current); return cleanup; }
    if (splashSkips(path)) return;
    const s = getSession(), who = s?.user.id ?? 'anon';
    try { if (splashSeen(sessionStorage.getItem(KEY), who)) return; } catch { return; }
    const open = (withOrb: boolean) => {
      if (cancelled || phase.current !== 'idle') return;
      try { sessionStorage.setItem(KEY, who); } catch { /* blocked: show it anyway */ }
      phase.current = 'shown'; orbRef.current = withOrb; openedAt.current = pathRef.current;
      setOrb(withOrb); setOrbSize(Math.round(Math.min(340, window.innerWidth * 0.78)));
      setText(splashText(firstName(getSession()))); setShow(true);
      arm(withOrb);
    };
    // The orb: members who joined in the last NEW_MEMBER_DAYS days, or this device's ?flags=welcomeOrb test switch.
    if (isOn('welcomeOrb')) open(true);
    else if (!s) open(false);
    else {
      wait = window.setTimeout(() => open(false), AGE_WAIT_MS);
      void accountCreatedAt().then(at => { clearTimeout(wait); open(isNewMember(at)); });
    }
    return cleanup;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once per mount

  // A tab (or any link) tapped while the welcome is up: go there, and the welcome steps aside.
  useEffect(() => { if (path !== openedAt.current) dismiss(false); }, [path, dismiss]);

  return (
    <AnimatePresence>
      {show && !orb && (
        <motion.div key="splash" role="status" aria-live="polite" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[2000] grid place-items-center bg-[#0A0A0B] px-6 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
          <motion.p initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={apple}
            className="text-balance text-center text-[clamp(28px,6vw,48px)] font-semibold tracking-display text-ink">{text}</motion.p>
          <button type="button" onClick={() => dismiss(false)} className="btn-secondary absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-6 h-11 px-5">Skip</button>
        </motion.div>
      )}
      {show && orb && (
        // Under the tab bar (z-30) and the Ask button (z-40); a tap anywhere on it goes straight on to Feed.
        <motion.div key="splash-orb" data-welcome-orb onClick={() => dismiss(true)}
          initial={{ opacity: 0 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: reduce ? 1 : 0.96 }}
          transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
          className="spatial-frost fixed inset-0 z-[25] grid cursor-pointer place-items-center overflow-hidden px-6">
          <WelcomeFlagOrb ambient size={orbSize} />
          <div role="status" aria-live="polite" className="pointer-events-none absolute inset-0 grid place-items-center px-6">
            <span aria-hidden className="welcome-scrim absolute left-1/2 top-1/2 h-[min(70vw,420px)] w-[min(120vw,760px)] -translate-x-1/2 -translate-y-1/2 rounded-full" />
            <motion.p initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={apple}
              className="relative text-balance text-center text-[clamp(30px,7vw,52px)] font-semibold tracking-display text-ink [text-shadow:0_2px_24px_rgb(0_0_0/0.55)]">{text}</motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
