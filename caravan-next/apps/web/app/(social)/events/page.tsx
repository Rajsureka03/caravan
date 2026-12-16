'use client';
import { Suspense } from 'react';
import { EventsHub } from '@/components/social/events/EventsHub';
import { EventsForYou } from '@/components/nav/EventsForYou';

/** Discover › Events (Dec 16, 2026): the Events heading and search first, then a folded "Picked for you" row, then real events. */
export default function Page() {
  return <Suspense fallback={null}><EventsHub picks={<EventsForYou />} /></Suspense>;
}
