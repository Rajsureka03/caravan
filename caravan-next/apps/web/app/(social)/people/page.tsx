'use client';
import { Suspense } from 'react';
import { PeopleHub } from '@/components/social/people/PeopleHub';

/** People (Dec 16, 2026, Caravan v3): the real member directory when signed in; sample students for the preview profile. */
export default function Page() {
  return <Suspense fallback={null}><PeopleHub /></Suspense>;
}
