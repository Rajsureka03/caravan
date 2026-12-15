'use client';
import { Suspense } from 'react';
import { GoTo } from '@/components/sections/GoTo';

/** Old address: lands on its section of the one Ask Caravan page (/chat#feed), keeping its filters. */
export default function Page() { return <Suspense fallback={null}><GoTo section="feed" prefix="f_" /></Suspense>; }
