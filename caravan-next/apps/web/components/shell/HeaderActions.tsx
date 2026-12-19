'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, History, ShieldCheck, UserRound } from 'lucide-react';
import { archive } from '@/lib/archive';
import { useSaved } from '@/lib/saved';
import { firstName, getUserMeta, useSession } from '@/lib/auth';
import { useShell } from './Shell';


/** Saved and the account sit with the brand (Dec 15, 2026: Ask is the search; Privacy moves into the account sheet on phones). 44px targets. */
export function HeaderActions() {
  const shell = useShell(), { items } = useSaved(), session = useSession();
  // The header shows the name saved in Settings › Profile (auth user_metadata); read it once per session (Dec 15, 2026).
  useEffect(() => { if (session && session.meta === undefined) void getUserMeta().catch(() => {}); }, [session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // History follows the member: bring in their account's conversations once per sign-in (merged with this device's).
  useEffect(() => { if (session) void archive.pull(); }, [session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex items-center gap-1">
      <button type="button" className="btn-icon" aria-haspopup="dialog" aria-label="History" title="History" onClick={() => shell.openHistory()}>
        <History size={20} aria-hidden />
      </button>
      <button type="button" className="btn-icon" aria-haspopup="dialog" onClick={() => shell.openSaved()}
        aria-label={items.length ? `Saved, ${items.length} item${items.length === 1 ? '' : 's'}` : 'Saved'}>
        <Bookmark size={20} aria-hidden />
        <AnimatePresence initial={false}>
          {items.length > 0 && (
            <motion.span key="n" aria-hidden initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
              className="absolute right-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 text-[11px] font-semibold leading-none tabular-nums text-on-accent">
              {items.length > 99 ? '99+' : items.length}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      <Link href="/settings/privacy" aria-label="Privacy settings" className="max-sm:hidden inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full text-ink-soft transition-colors duration-150 hover:bg-ink/[0.05] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-3 sm:text-sm sm:font-medium">
        <ShieldCheck size={20} aria-hidden /><span className="hidden sm:inline">Privacy</span>
      </Link>
      <button type="button" onClick={() => shell.openSignIn()} aria-haspopup="dialog" aria-label={session ? 'Your account' : 'Sign in'} className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full text-ink-soft transition-colors duration-150 hover:bg-ink/[0.05] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-3 sm:text-sm sm:font-medium">
        <UserRound size={20} aria-hidden /><span className="hidden sm:inline">{session ? (firstName(session) || 'Account') : 'Sign in'}</span>
      </button>
    </div>
  );
}
