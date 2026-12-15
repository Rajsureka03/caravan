'use client';
import { Suspense } from 'react';
import { GoTo } from '@/components/sections/GoTo';

/**
 * Sign-up lives in the main Caravan app (Dec 14, 2026); this preview only signs existing members in. The old onboarding
 * screen wrote to the v3 API, which isn't deployed, so this address lands on the search page instead.
 */
export default function Onboarding() { return <Suspense fallback={null}><GoTo section="ask" /></Suspense>; }
