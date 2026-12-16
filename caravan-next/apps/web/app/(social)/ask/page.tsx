'use client';
import { Suspense } from 'react';
import { QuestionsHub } from '@/components/social/questions/QuestionsHub';

/** Ask (Dec 16, 2026): the Q&A hub for F-1, OPT, H-1B, O-1 and US admissions questions. /questions forwards here. */
export default function Page() {
  return <Suspense fallback={null}><QuestionsHub /></Suspense>;
}
