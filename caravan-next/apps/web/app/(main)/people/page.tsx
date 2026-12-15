'use client';
import { Suspense } from 'react';
import { PeoplePage } from '@/components/features/PeoplePage';

/** People (Dec 14, 2026 feature migration): its own page again, on Caravan's live data. */
export default function Page() {
  return <Suspense fallback={null}><PeoplePage /></Suspense>;
}
