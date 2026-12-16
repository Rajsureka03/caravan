'use client';
import { motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { profileRepo } from '@/lib/profile/store';
import { detent } from './ProfileSheet';

/** Preview switch (remove when auth is wired): Owner edits the stored profile; Visitor shows how another student sees one. */
export function ModeSwitch({ mode }: { mode: 'owner' | 'visitor' }) {
  return (
    <div role="radiogroup" aria-label="Preview as" className="grid grid-cols-2 rounded-full p-0.5" style={{ background: 'var(--pf-seg)' }}>
      {(['owner', 'visitor'] as const).map(m => (
        <motion.button key={m} type="button" role="radio" aria-checked={mode === m} whileTap={{ scale: 0.97 }} onClick={() => profileRepo.setMode(m)}
          className={`pf-focus relative min-h-11 rounded-full px-3 text-[13px] font-semibold capitalize ${mode === m ? 'pf-ink' : 'pf-ink2'}`}>
          {mode === m && <motion.span layoutId="pf-mode" transition={detent} aria-hidden className="absolute inset-0 rounded-full border pf-hair" style={{ background: 'var(--pf-seg-on)' }} />}
          <span className="relative">{m}</span>
        </motion.button>
      ))}
    </div>
  );
}

export function ThemeToggle({ dark }: { dark: boolean }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={() => profileRepo.setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Light appearance' : 'Dark appearance'} className="pf-ink2 pf-focus grid h-11 w-11 place-items-center rounded-full">
      {dark ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
    </motion.button>
  );
}

/** A student's public profile link: /next/profile/?u=<handle>, from any page under /next. */
export async function shareProfile(handle: string, name: string, toast: (m: string) => void) {
  const base = location.pathname.match(/^(.*?)\/(chat|profile|events|jobs|people|questions)(\/|$)/)?.[1] ?? '';
  const url = `${location.origin}${base}/profile/?u=${encodeURIComponent(handle)}`;
  try {
    if (navigator.share) { await navigator.share({ title: name, url }); return; }
    await navigator.clipboard.writeText(url); toast('Link copied');
  } catch { /* share sheet dismissed */ }
}
