import { Suspense } from 'react';
import { CommunityChat } from '@/components/community/CommunityChat';

/** /askcaravan (Dec 19, 2026): the Ask Caravan conversation, the raised centre button of the dock. Until Dec 19 it was the
 *  page at /; old /?q= links and questions handed over from the Feed are forwarded here by Community. */
export default function AskCaravanPage() { return <Suspense fallback={null}><CommunityChat /></Suspense>; }
