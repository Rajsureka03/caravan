'use client';
import { Suspense } from 'react';
import { EventsPage } from '@/components/features/EventsPage';

/** Events (Dec 14, 2026 feature migration): its own page again, on Caravan's live data. */
export default function Page() {
  return <Suspense fallback={null}><EventsPage /></Suspense>;
}
