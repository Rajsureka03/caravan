'use client';
import { Redirect } from '@/components/nav/Redirect';

/** Old address: the Q&A hub moved to /ask (Dec 16, 2026). */
export default function Page() { return <Redirect to="/ask/" />; }
