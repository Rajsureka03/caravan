/**
 * One navigation model for the whole app. Every sub-tab keeps its own address (real routes, not ?tab=), so deep links,
 * filters in the query string (?q=, ?f=, ?visa=…) and the browser's Back button keep working.
 *
 * Dec 16, 2026 (Raj, "Chat as Community"): Community is the Ask Caravan conversation at / and the first tab; there is no
 * separate Chat tab. The old Community sub-tabs moved: People and Q&A to Discover, Messages to its own tab. Old
 * addresses still work: /chat and /askcaravan open Community, /options too, /connect is People, /questions is Q&A.
 */
/** Dec 19, 2026 (violet glass shell): the dock is Community · Feed · [AI] · Events · Messages. Community is the members and
 *  circles page at /; Ask Caravan (the conversation) moved to /askcaravan, the raised centre button. Account and About are
 *  reached from the header, so they are tabs for matching and titles but not in the dock. `discover` keeps its id and is
 *  labelled Events (its sub-tabs Events · Jobs · People · Q&A are unchanged). */
export type PrimaryNavTab = 'community' | 'feed' | 'ai' | 'discover' | 'messages' | 'account' | 'about';
export type DiscoverSubTab = 'events' | 'jobs' | 'people' | 'questions';
/** Messages tab (Dec 17, 2026, Raj): two pills, Messages and Marketplace, flip between the two pages. */
export type MessagesSubTab = 'messages' | 'market';
export type SubTab = DiscoverSubTab | MessagesSubTab;

export interface SubTabDef<T extends SubTab> { id: T; label: string; href: string; match: readonly string[] }
export interface PrimaryTabDef { id: PrimaryNavTab; label: string; /** Shorter label under the icon in the bottom bar. */ short?: string; href: string; match: readonly string[] }

/** Discover opens Events. */
export const DISCOVER_DEFAULT: SubTabDef<DiscoverSubTab> = { id: 'events', label: 'Events', href: '/events/', match: ['/events'] };

export const DISCOVER_TABS: readonly SubTabDef<DiscoverSubTab>[] = [
  DISCOVER_DEFAULT,
  { id: 'jobs', label: 'Jobs', href: '/jobs/', match: ['/jobs'] },
  { id: 'people', label: 'People', href: '/people/', match: ['/people', '/connect'] },
  { id: 'questions', label: 'Q&A', href: '/ask/', match: ['/ask', '/questions'] },
];

export const MESSAGES_TABS: readonly SubTabDef<MessagesSubTab>[] = [
  { id: 'messages', label: 'Messages', href: '/messages/', match: ['/messages'] },
  { id: 'market', label: 'Marketplace', href: '/market/', match: ['/market'] },
];

/** The dock, in order. Community comes first: it is the page Caravan opens on. */
export const PRIMARY_TABS: readonly PrimaryTabDef[] = [
  { id: 'community', label: 'Community', href: '/', match: ['/', '/community', '/options'] },
  { id: 'feed', label: 'Feed', href: '/feed/', match: ['/feed'] },
  { id: 'ai', label: 'Ask Caravan', short: 'Ask', href: '/askcaravan/', match: ['/askcaravan', '/chat'] },
  { id: 'discover', label: 'Events', href: DISCOVER_DEFAULT.href, match: ['/discover', ...DISCOVER_TABS.flatMap(t => t.match)] },
  { id: 'messages', label: 'Messages', href: '/messages/', match: MESSAGES_TABS.flatMap(t => t.match) },
];
/** Header destinations: not in the dock, but they still name the page and light nothing in the dock. */
export const HEADER_TABS: readonly PrimaryTabDef[] = [
  { id: 'account', label: 'Account', href: '/profile/', match: ['/profile', '/settings'] },
  { id: 'about', label: 'About', href: '/about/', match: ['/about'] },
];
const ALL_TABS = [...PRIMARY_TABS, ...HEADER_TABS];

const hit = (path: string, match: readonly string[]) => match.some(m => path === m || (m !== '/' && (path.startsWith(`${m}/`) || path.startsWith(`${m}?`) || path.startsWith(`${m}#`))));

export function primaryTabOf(path: string): PrimaryNavTab | null {
  return ALL_TABS.find(t => hit(path, t.match))?.id ?? null;
}
export function discoverSubTabOf(path: string): DiscoverSubTab | null {
  return DISCOVER_TABS.find(t => hit(path, t.match))?.id ?? null;
}
export function messagesSubTabOf(path: string): MessagesSubTab | null {
  return MESSAGES_TABS.find(t => hit(path, t.match))?.id ?? null;
}
/** The Community page's address, with or without a trailing slash or query. */
export const isCommunityPath = (path: string) => primaryTabOf(path) === 'community';
/** The visible page name: the sub-tab when there is one, else the primary tab. */
export function pageTitleOf(path: string): string {
  const sub = DISCOVER_TABS.find(t => hit(path, t.match)) ?? MESSAGES_TABS.find(t => hit(path, t.match));
  if (sub) return sub.label;
  return ALL_TABS.find(t => hit(path, t.match))?.label ?? 'Caravan';
}
