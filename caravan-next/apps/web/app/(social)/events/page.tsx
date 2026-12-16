'use client';
import { Suspense } from 'react';
import { EventsHub } from '@/components/social/events/EventsHub';
import { EventsForYou } from '@/components/nav/EventsForYou';

/** Discover › Events (Dec 16, 2026): personalized picks first, then real events, one-tap going, event pass, activity. */
export default function Page() {
  return <Suspense fallback={null}><EventsForYou /><EventsHub /></Suspense>;
}
