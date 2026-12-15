'use client';
import { Suspense } from 'react';
import { GoTo } from '@/components/sections/GoTo';

/** Old address: lands on its section of the one Ask Caravan page (/chat#events), keeping its filters. */
export default function Page() { return <Suspense fallback={null}><GoTo section="events" prefix="e_" /></Suspense>; }
