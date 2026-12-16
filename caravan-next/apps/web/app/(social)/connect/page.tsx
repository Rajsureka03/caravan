'use client';
import { Suspense } from 'react';
import { PeopleHub } from '@/components/social/people/PeopleHub';

/** Old address of People (the reference app's /connect): the same page. */
export default function Page() {
  return <Suspense fallback={null}><PeopleHub /></Suspense>;
}
