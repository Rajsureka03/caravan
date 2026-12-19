import { Suspense } from 'react';
import { CommunityHome } from '@/components/community/CommunityHome';

/** / = Community (Dec 19, 2026): the hub's circles, the Caravan team's guides and a way to find people. Ask Caravan, which
 *  was this page until Dec 19, is at /askcaravan. */
export default function Page() { return <Suspense fallback={null}><CommunityHome /></Suspense>; }
