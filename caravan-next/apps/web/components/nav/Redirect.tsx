'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Static-export redirect: replaces the current history entry, so Back never lands on the bare address again. */
export function Redirect({ to }: { to: string }) {
  const router = useRouter();
  useEffect(() => { router.replace(`${to}${location.search}${location.hash}`); }, [router, to]);
  return null;
}
