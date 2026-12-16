'use client';
import { CommunityHub } from './CommunityHub';
import { findSources } from './ChatHome';

/** Feed (Dec 16, 2026): the community stream as its own primary tab. The hub's own tab bar is off (hideNav); the app's one
 *  navigation and the floating Ask Caravan button take over, so the hub’s own "Ask Caravan" button is not shown. */
export function FeedHome() {
  return <CommunityHub hideNav findSources={findSources} />;
}
