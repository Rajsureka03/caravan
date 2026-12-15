'use client';
import { Suspense } from 'react';
import { MarketPage } from '@/components/features/MarketPage';

/** Market (Dec 14, 2026 feature migration): its own page again, on Caravan's live data. */
export default function Page() {
  return <Suspense fallback={null}><MarketPage /></Suspense>;
}
