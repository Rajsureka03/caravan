'use client';
import { Suspense } from 'react';
import { MessagesHub } from '@/components/social/messages/MessagesHub';

/** Messages (Dec 16, 2026): one-to-one conversations with your Caravan connections. */
export default function Page() {
  return <Suspense fallback={null}><MessagesHub /></Suspense>;
}
