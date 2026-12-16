'use client';
import { CommunityHub } from './CommunityHub';
import { findSources } from './ChatHome';

/** Feed (Dec 16, 2026): the community stream as its own primary tab. The hub's own tab bar is off (hideNav); the app's one
 *  navigation and the floating Ask Caravan button take over, so the hub’s own "Ask Caravan" button is not shown.
 *  Dec 16, 2026 audit: one side menu (the app rail); channels and Hot/New/Top sit in one chip row at every size. */
export function FeedHome() {
  return <CommunityHub hideNav title="Feed" findSources={findSources} />;
}
