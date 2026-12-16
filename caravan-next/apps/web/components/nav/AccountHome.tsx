'use client';
import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { CommunityHub } from '@/components/community/CommunityHub';
import { findSources } from '@/components/community/ChatHome';
import { YoursHub } from '@/components/profile/YoursHub';
import { ProfileScreen } from '@/components/profile/ProfileScreen';
import { OptionsHub } from '@/components/options/OptionsHub';

/**
 * Account (Dec 16, 2026, Raj): your own profile (Yours: your posts and saved posts) and Compare options.
 * /profile/?u=<handle> is still another student's public profile, view only.
 */
export function AccountHome() {
  const params = useSearchParams(), other = !!params?.get('u');
  // /profile/#compare (old /chat#options links land here): the browser's own jump runs before this client page has drawn
  // the section, so scroll to it once it exists (Dec 16, 2026 audit). Instant with reduced motion.
  useEffect(() => {
    if (other || location.hash !== '#compare') return;
    let tries = 0, t = 0;
    const go = () => {
      const el = document.getElementById('compare');
      if (el) { el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
      if (++tries < 20) t = requestAnimationFrame(go);
    };
    t = requestAnimationFrame(go);
    return () => cancelAnimationFrame(t);
  }, [other]);
  if (other) return <ProfileScreen />;
  return (
    <>
      <CommunityHub hideNav initialView="mine" findSources={findSources} yours={ctx => <YoursHub {...ctx} />} />
      <section id="compare" aria-label="Compare options" className="mt-10 scroll-mt-20"><OptionsHub embedded /></section>
    </>
  );
}
