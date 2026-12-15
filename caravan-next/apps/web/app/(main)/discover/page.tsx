'use client';
import { Suspense } from 'react';
import { DiscoverPage } from '@/components/features/DiscoverPage';

/** Discover (Dec 14, 2026 feature migration): its own page again, on Caravan's live data. */
export default function Page() {
  return <Suspense fallback={null}><DiscoverPage /></Suspense>;
}
