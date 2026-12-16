'use client';
import { Suspense } from 'react';
import { JobsBoard } from '@/components/social/jobs/JobsBoard';

/** Jobs (Dec 16, 2026, Caravan v3): Caravan's real F-1/H-1B job list with visa filters. */
export default function Page() {
  return <Suspense fallback={null}><JobsBoard /></Suspense>;
}
