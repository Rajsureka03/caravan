import { Suspense } from 'react';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { FeedHome } from '@/components/community/FeedHome';

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-jakarta', display: 'swap' });

/** Feed (Dec 16, 2026, Raj): the first of the four primary tabs. */
export default function Page() { return <div className={jakarta.variable}><Suspense fallback={null}><FeedHome /></Suspense></div>; }
