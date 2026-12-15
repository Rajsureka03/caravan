'use client';
import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { Archive } from 'lucide-react';
import { refreshProfile, useSession } from '@/lib/auth';
import { workspace } from '@/lib/workspace';
import { apple } from '@/components/motion/primitives';

/**
 * The welcome line on a fresh chat (Dec 15, 2026): on first load and right after signing in. Not a dialog: the search bar
 * sits just below it, the tabs stay above, and Open archive goes straight to past chats.
 */
export function Welcome() {
  const s = useSession();
  // A session picked up from the main app has no profile yet: load it once for the first name.
  useEffect(() => { if (s && s.profile === undefined) void refreshProfile(); }, [s?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = s?.profile?.first_name?.trim();
  return (
    <motion.section key={s?.user.id ?? 'guest'} aria-label="Welcome" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={apple}
      className="mx-auto mb-5 grid w-full max-w-2xl justify-items-center gap-1.5 text-center">
      <h2 className="text-[26px] font-semibold leading-tight tracking-display text-ink sm:text-[30px]">
        {name ? `Welcome back, ${name}` : 'Welcome to Caravan'}
      </h2>
      <p className="text-[16px] text-ink-soft">Your primary hub for international students.</p>
      <button type="button" onClick={() => workspace.setView('archive', { keepChat: true })}
        className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[15px] font-medium text-ink-soft transition-colors duration-150 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
        <Archive size={16} aria-hidden />Open archive
      </button>
    </motion.section>
  );
}
