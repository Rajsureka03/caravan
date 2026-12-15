'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Feed is no longer a page of its own (Dec 15, 2026): member posts show in Discover, your own posts in My history. */
export default function Page() {
  const router = useRouter();
  useEffect(() => { router.replace('/chat/'); }, [router]);
  return null;
}
