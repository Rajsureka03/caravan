/**
 * One navigation model for the whole app (Dec 16, 2026, Raj): four primary tabs, two of which carry sub-tabs.
 * Every sub-tab keeps its own address (real routes, not ?tab=), so deep links, filters in the query string
 * (?q=, ?f=, ?visa=…) and the browser's Back button keep working.
 */
export type PrimaryNavTab = 'feed' | 'discover' | 'options' | 'account';
export type DiscoverSubTab = 'events' | 'jobs';
export type OptionsSubTab = 'people' | 'questions' | 'chat' | 'messages';
export type SubTab = DiscoverSubTab | OptionsSubTab;

export interface SubTabDef<T extends SubTab> { id: T; label: string; href: string; match: readonly string[] }
export interface PrimaryTabDef { id: PrimaryNavTab; label: string; href: string; match: readonly string[] }

/** Defaults: Discover opens Events, Community (id 'options') opens People. */
export const DISCOVER_DEFAULT: SubTabDef<DiscoverSubTab> = { id: 'events', label: 'Events', href: '/events/', match: ['/events'] };
export const OPTIONS_DEFAULT: SubTabDef<OptionsSubTab> = { id: 'people', label: 'People', href: '/people/', match: ['/people', '/connect'] };

export const DISCOVER_TABS: readonly SubTabDef<DiscoverSubTab>[] = [
  DISCOVER_DEFAULT,
  { id: 'jobs', label: 'Jobs', href: '/jobs/', match: ['/jobs'] },
];
export const OPTIONS_TABS: readonly SubTabDef<OptionsSubTab>[] = [
  OPTIONS_DEFAULT,
  { id: 'questions', label: 'Q&A', href: '/ask/', match: ['/ask', '/questions'] },
  { id: 'chat', label: 'Chat', href: '/chat/', match: ['/chat'] },
  { id: 'messages', label: 'Messages', href: '/messages/', match: ['/messages'] },
];

/** The href of a primary tab is its default sub-tab: Discover opens Events, Community opens People. */
export const PRIMARY_TABS: readonly PrimaryTabDef[] = [
  { id: 'feed', label: 'Feed', href: '/feed/', match: ['/feed'] },
  { id: 'discover', label: 'Discover', href: DISCOVER_DEFAULT.href, match: ['/discover', ...DISCOVER_TABS.flatMap(t => t.match)] },
  // Shown as "Community" (Dec 16, 2026 audit: People, Questions and Chat aren't options). The id and the /options address
  // stay the same, so links and the /options redirect keep working.
  { id: 'options', label: 'Community', href: OPTIONS_DEFAULT.href, match: ['/options', ...OPTIONS_TABS.flatMap(t => t.match)] },
  { id: 'account', label: 'Account', href: '/profile/', match: ['/profile', '/settings'] },
];

const hit = (path: string, match: readonly string[]) => match.some(m => path === m || path.startsWith(`${m}/`) || path.startsWith(`${m}?`) || path.startsWith(`${m}#`));

export function primaryTabOf(path: string): PrimaryNavTab | null {
  return PRIMARY_TABS.find(t => hit(path, t.match))?.id ?? null;
}
export function discoverSubTabOf(path: string): DiscoverSubTab | null {
  return DISCOVER_TABS.find(t => hit(path, t.match))?.id ?? null;
}
export function optionsSubTabOf(path: string): OptionsSubTab | null {
  return OPTIONS_TABS.find(t => hit(path, t.match))?.id ?? null;
}
/** The visible page name: the sub-tab when there is one, else the primary tab. */
export function pageTitleOf(path: string): string {
  const sub = [...DISCOVER_TABS, ...OPTIONS_TABS].find(t => hit(path, t.match));
  if (sub) return sub.label;
  return PRIMARY_TABS.find(t => hit(path, t.match))?.label ?? 'Caravan';
}
