'use client';
import { Suspense } from 'react';
import { SignUpPage } from '@/components/auth/AuthPages';

/** Sign up (Dec 14, 2026): the same Caravan accounts as the main app, in the /chat look. */
export default function Page() {
  return <Suspense fallback={null}><SignUpPage /></Suspense>;
}
