'use client';
import { Suspense } from 'react';
import { PeopleHub } from '@/components/social/people/PeopleHub';

/** People (Dec 16, 2026): the real member directory; signed out, a sign-in card. */
export default function Page() {
  return <Suspense fallback={null}><PeopleHub /></Suspense>;
}
