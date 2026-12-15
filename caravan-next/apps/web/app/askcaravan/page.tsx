'use client';
import { Suspense } from 'react';
import { GoTo } from '@/components/sections/GoTo';

/**
 * Consolidated (Dec 14, 2026, Raj): the one Ask Caravan AI page is /chat. This address lands on its Ask section.
 * The workspace component (components/askcaravan/Workspace) is kept, unused.
 */
export default function AskCaravanPage() { return <Suspense fallback={null}><GoTo section="ask" /></Suspense>; }
