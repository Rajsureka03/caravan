'use client';
import { CommunityHub } from './CommunityHub';
import { findSources } from './ChatHome';
import { useSocialFeedV2 } from '@/lib/rollout';

/** Feed (Dec 16, 2026): the community stream as its own primary tab. The hub's own tab bar is off (hideNav); the app's one
 *  navigation and the floating Ask Caravan button take over, so the hub’s own "Ask Caravan" button is not shown.
 *  Dec 16, 2026 audit: one side menu (the app rail); channels and Hot/New/Top sit in one chip row at every size.
 *  Dec 18, 2026: the hub-first Feed (team guides with photos, hub filter, detail drawer) when lib/rollout says so. */
export function FeedHome() {
  const v2 = useSocialFeedV2();
  return <CommunityHub hideNav title="Feed" findSources={findSources} v2={v2} />;
}
