'use client';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, Search, ShieldCheck, UserRound } from 'lucide-react';
import { useSaved } from '@/lib/saved';
import { useShell } from './Shell';

/**
 * The existing Caravan app, where real accounts, messages and saved items live (Dec 14, 2026, Raj). Absolute on purpose:
 * on the preview site a plain "/#home" would land back in this app. Its #home route skips the live site's front-door move.
 */
const ACCOUNT_URL = 'https://caravan.rajsureka03.workers.dev/#home';

/** Search and Saved sit with the brand at the top; Privacy and your real account stay one tap away. All 44px targets. */
export function HeaderActions() {
  const shell = useShell(), { items } = useSaved();
  return (
    <div className="flex items-center gap-1">
      <button type="button" className="btn-icon" aria-label="Search Caravan" aria-haspopup="dialog" onClick={() => shell.openSearch()}><Search size={20} aria-hidden /></button>
      <button type="button" className="btn-icon" aria-haspopup="dialog" onClick={() => shell.openSaved()}
        aria-label={items.length ? `Saved, ${items.length} item${items.length === 1 ? '' : 's'}` : 'Saved'}>
        <Bookmark size={20} aria-hidden />
        <AnimatePresence initial={false}>
          {items.length > 0 && (
            <motion.span key="n" aria-hidden initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
              className="absolute right-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 text-[11px] font-semibold leading-none tabular-nums text-zinc-950">
              {items.length > 99 ? '99+' : items.length}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      <Link href="/settings/privacy" aria-label="Privacy settings" className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full text-ink-soft transition-colors duration-150 hover:bg-ink/[0.05] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-3 sm:text-sm sm:font-medium">
        <ShieldCheck size={20} aria-hidden /><span className="hidden sm:inline">Privacy</span>
      </Link>
      <a href={ACCOUNT_URL} aria-label="Your account, in the Caravan app" className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full text-ink-soft transition-colors duration-150 hover:bg-ink/[0.05] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-3 sm:text-sm sm:font-medium">
        <UserRound size={20} aria-hidden /><span className="hidden sm:inline">Your account</span>
      </a>
    </div>
  );
}
