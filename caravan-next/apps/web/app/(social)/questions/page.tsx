'use client';
import { Suspense } from 'react';
import { QuestionsHub } from '@/components/social/questions/QuestionsHub';

/** Questions (Dec 16, 2026, Caravan v3): immigration and admissions questions, answered from official pages. */
export default function Page() {
  return <Suspense fallback={null}><QuestionsHub /></Suspense>;
}
