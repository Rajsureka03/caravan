'use client';
import { Suspense } from 'react';
import { EventsHub } from '@/components/social/events/EventsHub';

/** Events (Dec 16, 2026, Caravan v3): the landing page. Real events, one-tap going, event pass, activity. */
export default function Page() {
  return <Suspense fallback={null}><EventsHub /></Suspense>;
}
