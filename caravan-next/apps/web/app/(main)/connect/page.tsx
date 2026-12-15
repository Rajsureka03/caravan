'use client';
import { Suspense } from 'react';
import { PeoplePage } from '@/components/features/PeoplePage';

/** Old address of People (the reference app's /connect): the same page. */
export default function Page() {
  return <Suspense fallback={null}><PeoplePage /></Suspense>;
}
