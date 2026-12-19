'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Shield, UserRound } from 'lucide-react';
import { apple } from '@/components/motion/primitives';
import { ProfileSettings } from './ProfileSettings';
import { WhereAndLinkedIn } from './WhereAndLinkedIn';
import { PrivacySettings } from './PrivacySettings';

/**
 * Settings (Dec 15, 2026): /settings?tab=profile | privacy. The tab lives in the address (router.replace, no scroll jump), so
 * "Edit profile" links straight to the Profile tab. /settings/privacy still works and opens the Privacy tab.
 */
const TABS = [{ id: 'profile', label: 'Profile', icon: UserRound }, { id: 'privacy', label: 'Privacy', icon: Shield }] as const;
type Tab = (typeof TABS)[number]['id'];

export function SettingsView({ fixed }: { fixed?: Tab }) {
  const params = useSearchParams(), router = useRouter();
  const asked = params.get('tab');
  const tab: Tab = fixed ?? (asked === 'privacy' ? 'privacy' : 'profile');
  const go = (t: Tab) => { if (t !== tab || fixed) router.replace(`/settings?tab=${t}`, { scroll: false }); };
  const key = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex(t => t.id === tab), n = TABS.length;
    const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n : -1;
    if (to < 0) return;
    e.preventDefault(); go(TABS[to]!.id);
    requestAnimationFrame(() => document.getElementById(`st-tab-${TABS[to]!.id}`)?.focus());
  };
  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="mt-5 text-[28px] font-semibold leading-tight tracking-display">Settings</h1>
      <div role="tablist" aria-label="Settings" onKeyDown={key} className="mt-3 flex gap-1">
        {TABS.map(t => {
          const on = t.id === tab;
          return (
            <div key={t.id} className="relative">
              {on && <motion.span layoutId="st-on" transition={apple} aria-hidden className="absolute inset-0 rounded-full glass-pill [background-color:var(--gp-fill-on)] [border-color:var(--gp-edge-on)]" />}
              <button id={`st-tab-${t.id}`} type="button" role="tab" aria-selected={on} aria-controls="st-panel" tabIndex={on ? 0 : -1} onClick={() => go(t.id)}
                className={`relative inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${on ? 'text-zinc-100' : 'text-ink-soft hover:text-ink'}`}>
                <t.icon size={16} aria-hidden />{t.label}
              </button>
            </div>
          );
        })}
      </div>
      <div id="st-panel" role="tabpanel" aria-labelledby={`st-tab-${tab}`} className="mt-1">
        {tab === 'profile' ? <><ProfileSettings key="profile" /><WhereAndLinkedIn /></> : <PrivacySettings key="privacy" />}
      </div>
    </div>
  );
}
