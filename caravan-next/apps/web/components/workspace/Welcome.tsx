'use client';
import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { firstName, refreshProfile, useSession } from '@/lib/auth';
import { apple } from '@/components/motion/primitives';

/**
 * The welcome line on a fresh chat (Dec 15, 2026): on first load and right after signing in. Not a dialog: the search bar
 * sits just below it.
 */
export function Welcome() {
  const s = useSession();
  // A session picked up from the main app has no profile yet: load it once for the first name.
  useEffect(() => { if (s && s.profile === undefined) void refreshProfile(); }, [s?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = firstName(s);
  return (
    <motion.section key={s?.user.id ?? 'guest'} aria-label="Welcome" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={apple}
      className="mx-auto mb-5 grid w-full max-w-2xl justify-items-center gap-1.5 text-center">
      <h2 className="text-[26px] font-semibold leading-tight tracking-display text-ink sm:text-[30px]">
        {name ? `Welcome back, ${name}` : 'Welcome to Caravan'}
      </h2>
      <p className="text-[16px] text-ink-soft">Your primary hub for international students.</p>
    </motion.section>
  );
}
