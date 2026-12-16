'use client';
import { useEffect, useRef } from 'react';
import { profileRepo } from '@/lib/profile/store';
import type { ProfilePrivacy, StudentProfile } from '@/lib/profile/types';
import { ProfileSheet, Switch } from './ProfileSheet';

const ROWS: [keyof ProfilePrivacy, string][] = [
  ['show_home_city', 'Show Home City'],
  ['edu_only_visibility', '.edu Verified Only'],
  ['allow_direct_messages', 'Allow DMs'],
];

/** Privacy switches save the moment they change. Cancel puts back what was there when the sheet opened; Done keeps it. */
export function PrivacySheet({ open, profile, onClose }: { open: boolean; profile: StudentProfile; onClose: () => void }) {
  const before = useRef(profile.privacy);
  useEffect(() => { if (open) before.current = profile.privacy; }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <ProfileSheet open={open} title="Privacy" onCancel={() => { profileRepo.setPrivacy(before.current); onClose(); }} onDone={onClose}>
      <div className="pf-group mt-3 divide-y overflow-hidden rounded-2xl py-1 [&>*]:border-[color:var(--pf-edge)]">
        {ROWS.map(([k, label]) => <Switch key={k} label={label} checked={profile.privacy[k]} onChange={v => profileRepo.setPrivacy({ [k]: v })} />)}
      </div>
    </ProfileSheet>
  );
}
