'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { SampleTag } from '@/components/social/SampleTag';
import { useToast } from '@/components/shell/Toast';
import { profileRepo, useProfileTheme, useWaves } from '@/lib/profile/store';
import { ProfileActivityTabs } from './ProfileActivityTabs';
import { shareProfile, ThemeToggle } from './ProfileControls';
import { ProfileHeroCard } from './ProfileHeroCard';
import { ProfileHighlights } from './ProfileHighlights';

/** Where your own profile lives now: Account (Dec 16, 2026). */
export const YOURS_PATH = '../profile/';

/**
 * /profile?u=<handle> (Dec 16, 2026): another student's public profile, view only. Your own profile moved into Yours
 * (Account, /profile/ with no handle), so an unknown handle, or your own, goes there.
 */
export function ProfileScreen() {
  const params = useSearchParams(), theme = useProfileTheme(), waves = useWaves(), toast = useToast();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const p = profileRepo.others().find(o => o.handle === params?.get('u'));
  useEffect(() => { if (!p) location.replace(new URL(`${YOURS_PATH}${location.hash}`, location.href).href); }, [p]);
  if (!p) return null;
  const dark = !mounted || theme === 'dark';

  return (
    <div className="cv-profile mx-auto grid w-full max-w-[560px] gap-5 pb-4" data-theme={dark ? 'dark' : 'light'}>
      <div className="flex items-center justify-between gap-2">
        <SampleTag />
        <ThemeToggle dark={dark} />
      </div>
      <ProfileHeroCard profile={p} mode="visitor" waved={!!waves[p.id]}
        onWave={() => profileRepo.toggleWave(p.id)} onEdit={() => {}} onPrivacy={() => {}}
        onMessage={() => toast('Sample profile: messages aren’t sent')} onShare={() => void shareProfile(p.handle, p.full_name, toast)} />
      <ProfileHighlights profile={p} mode="visitor" onEdit={() => {}} />
      <ProfileActivityTabs profile={p} mode="visitor" />
    </div>
  );
}
