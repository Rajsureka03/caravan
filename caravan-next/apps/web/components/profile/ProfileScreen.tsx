'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { SampleTag } from '@/components/social/SampleTag';
import { useToast } from '@/components/shell/Toast';
import { SEED_PROFILES } from '@/lib/profile/seed';
import { profileRepo, useOwnerProfile, useProfileMode, useProfileTheme, useWaves } from '@/lib/profile/store';
import { EditProfileSheet } from './EditProfileSheet';
import { PrivacySheet } from './PrivacySheet';
import { ProfileActivityTabs } from './ProfileActivityTabs';
import { ProfileHeroCard } from './ProfileHeroCard';
import { ProfileHighlights } from './ProfileHighlights';
import { detent } from './ProfileSheet';

/** Preview switch (remove when auth is wired): Owner edits the stored profile; Visitor views another Sample student. */
function ModeSwitch({ mode }: { mode: 'owner' | 'visitor' }) {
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

export function ProfileScreen() {
  const owner = useOwnerProfile(), mode = useProfileMode(), theme = useProfileTheme(), waves = useWaves(), toast = useToast();
  const params = useSearchParams();
  const [sheet, setSheet] = useState<'edit' | 'privacy' | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const others = profileRepo.others();
  const visitTarget = others.find(o => o.handle === params?.get('u')) ?? others[0]!;
  const m = mounted ? mode : 'owner';
  const p = m === 'owner' ? (mounted ? owner : SEED_PROFILES[0]!) : visitTarget;
  const dark = !mounted || theme === 'dark';

  const share = async () => {
    const url = `${location.origin}${location.pathname}?u=${encodeURIComponent(p.handle)}`;
    try {
      if (navigator.share) { await navigator.share({ title: p.full_name, url }); return; }
      await navigator.clipboard.writeText(url); toast('Link copied');
    } catch { /* share sheet dismissed */ }
  };

  return (
    <div className="cv-profile mx-auto grid w-full max-w-[560px] gap-5 pb-4" data-theme={dark ? 'dark' : 'light'}>
      <div className="flex items-center justify-between gap-2">
        <SampleTag />
        <div className="flex items-center gap-1">
          <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={() => profileRepo.setTheme(dark ? 'light' : 'dark')}
            aria-label={dark ? 'Light appearance' : 'Dark appearance'} className="pf-ink2 pf-focus grid h-11 w-11 place-items-center rounded-full">
            {dark ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
          </motion.button>
          <ModeSwitch mode={m} />
        </div>
      </div>

      <ProfileHeroCard profile={p} mode={m} waved={!!waves[p.id]}
        onWave={() => profileRepo.toggleWave(p.id)} onEdit={() => setSheet('edit')} onPrivacy={() => setSheet('privacy')}
        onMessage={() => toast('Sample profile: messages aren’t sent')} onShare={() => void share()} />
      <ProfileHighlights key={p.id} profile={p} mode={m} onEdit={() => setSheet('edit')} />
      <ProfileActivityTabs key={`${p.id}-${m}`} profile={p} mode={m} />

      <EditProfileSheet open={sheet === 'edit'} profile={owner} onClose={() => setSheet(null)} onSaved={() => toast('Profile saved')} />
      <PrivacySheet open={sheet === 'privacy'} profile={owner} onClose={() => setSheet(null)} />
    </div>
  );
}
