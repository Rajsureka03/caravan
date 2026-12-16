import { Suspense } from 'react';
import { CommunityChat } from '@/components/community/CommunityChat';

/** / = Community (Dec 16, 2026): the Ask Caravan conversation is Caravan's home page and the Community tab. */
export default function Page() { return <Suspense fallback={null}><CommunityChat /></Suspense>; }
