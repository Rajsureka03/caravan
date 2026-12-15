'use client';
import { Suspense } from 'react';
import { FeedPage } from '@/components/features/FeedPage';

/** Feed (Dec 14, 2026 feature migration): its own page again, on Caravan's live data. */
export default function Page() {
  return <Suspense fallback={null}><FeedPage /></Suspense>;
}
