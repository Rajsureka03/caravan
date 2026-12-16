'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
/** /next opens on Events (Dec 16, 2026, Caravan v3); Chat stays one tap away in the section rail. */
export default function Home() {
  const router = useRouter();
  useEffect(() => { router.replace('/events/'); }, [router]);
  return null;
}
