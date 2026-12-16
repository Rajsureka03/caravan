'use client';
import { useSearchParams } from 'next/navigation';
import { CommunityHub } from '@/components/community/CommunityHub';
import { findSources } from '@/components/community/ChatHome';
import { YoursHub } from '@/components/profile/YoursHub';
import { ProfileScreen } from '@/components/profile/ProfileScreen';

/**
 * Account (Dec 16, 2026, Raj): your own profile (Yours: your posts and saved posts). Compare options was removed the same
 * day; old /profile/#compare and /chat#options links simply open Account.
 * /profile/?u=<handle> is still another student's public profile, view only.
 */
export function AccountHome() {
  const params = useSearchParams();
  if (params?.get('u')) return <ProfileScreen />;
  return <CommunityHub hideNav initialView="mine" findSources={findSources} yours={ctx => <YoursHub {...ctx} />} />;
}
