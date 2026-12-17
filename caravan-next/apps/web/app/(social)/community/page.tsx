'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * /community (Dec 17, 2026): Community is Caravan's home page at /, the page every sign-in lands on. This address opens
 * it too, so links and bookmarks to /community work. One Community page, so there's nothing to loop between.
 */
export default function CommunityAddress() {
  const router = useRouter();
  useEffect(() => { router.replace('/'); }, [router]);
  return null;
}
