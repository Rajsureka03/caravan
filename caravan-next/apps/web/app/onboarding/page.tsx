'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Sign-up lives in the main Caravan app (Dec 14, 2026); this preview only signs existing members in. The old onboarding
 * screen wrote to the v3 API, which isn't deployed. Since Dec 17, 2026 this address opens Welcome back · Ask me anything (/).
 */
export default function Onboarding() {
  const router = useRouter();
  useEffect(() => { router.replace('/'); }, [router]);
  return null;
}
