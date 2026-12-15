/**
 * When the map shows (Dec 15, 2026, Raj's split-drawer spec). The map drawer is hidden until a question needs a place,
 * and hides again (pins and route cleared) when the next question doesn't. The member can close it at any time; a
 * "Show map" pill, a "Show on map" button on a card or pin, or a new location question brings it back.
 *
 *   prompt 1 "what's OPT?"                  → hidden
 *   prompt 2 "restaurants near me"          → opens (pins)
 *   member taps Hide map                    → hidden, manuallyClosed; pins kept for "Show map"
 *   member taps "Show on map" on a card     → opens on that pin
 *   prompt 3 "how do I renew my I-20?"      → hidden, pins and route cleared
 *   prompt 4 "events this weekend"          → opens when the results come back with events
 */
import type { Intent } from '@/components/chat/intents';
import type { SearchResponse } from '@/lib/search';
import { mapStore, type Pin } from './store';

export interface PromptMeta { intent?: Intent | null; search?: SearchResponse | null }

/** Words that point at a physical place, getting somewhere, or something happening somewhere. */
const PLACE_WORDS = /\b(map|where|wheres|near|nearby|nearest|closest|around|close to|directions?|route|walk|walking|bus|buses|train|trains|subway|metro|marta|transit|commute|commuting|station|stop|venue|address|located|location|restaurants?|cafes?|coffee|bars?|clubs?|food|eat|eating|dinner|lunch|brunch|campus|downtown|neighbou?rhood|get to|getting to|how (do|can) i get|meet ?ups?|in person|events?|happening|tonight|this weekend|parks?|library|gym|grocery|groceries|store|shop)\b/;
/** Paperwork, policy and other questions with no place in them. */
const NO_PLACE = /\b(visa|opt|cpt|stem opt|h-?1b|i-?20|i-?94|sevis|ead|green card|uscis|immigration|status|tax(es)?|paperwork|policy|policies|forms?|application|apply|resume|cv|cover letter|interview|deadline|gpa|transcript|grades?|credit score|insurance claim)\b/;
/** Strong place words win even inside a paperwork question ("where is the USCIS office"). */
const STRONG_PLACE = /\b(map|where|wheres|near|nearby|nearest|closest|directions?|route|walk|bus|train|subway|transit|commute|get to|how (do|can) i get|address|located|location)\b/;
const ONLINE_ONLY = /\b(online|virtual|webinar|zoom|remote)\b/;

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim()} `;

/** Does this question (and, once it's back, its answer) need the map? */
export function shouldShowMap(prompt: string, meta: PromptMeta = {}): boolean {
  const t = norm(prompt), it = meta.intent;
  if (it) {
    if (it.kind === 'map' || it.kind === 'discover') return true;
    if (it.kind === 'events') return !ONLINE_ONLY.test(t);
    if (it.kind === 'people') return /\b(near|nearby|around|meet ?ups?|in person|close to|on the map)\b/.test(t);
    if (it.kind === 'buy' || it.kind === 'sell' || it.kind === 'market' || it.kind === 'feed' || it.kind === 'checklist') return STRONG_PLACE.test(t);
  }
  // Results decide when they're in: events with somewhere to be, unless the member asked for online ones.
  const ev = meta.search?.events;
  if (ev && !ONLINE_ONLY.test(t) && [...ev.exact, ...ev.web].some(e => e.online !== 'Online')) return true;
  if (STRONG_PLACE.test(t)) return true;
  if (NO_PLACE.test(t)) return false;
  return PLACE_WORDS.test(t);
}

/** A short header for the drawer ("Restaurants near you", "Ponce City Market"). */
function titleFor(prompt: string, meta: PromptMeta): string {
  const it = meta.intent;
  if (it?.kind === 'map') {
    if (it.show === 'food') return 'Restaurants near you';
    if (it.show === 'events') return 'Events near you';
    if (it.show === 'circle') return 'Your circle';
    if (it.target) return it.target.replace(/\b\p{L}/gu, c => c.toUpperCase());
  }
  if (it?.kind === 'discover') return 'Places near you';
  if (it?.kind === 'events' || meta.search?.events) return meta.search?.events?.place ? `Events · ${meta.search.events.place}` : 'Events';
  const p = prompt.trim();
  return p.length > 40 ? `${p.slice(0, 39)}…` : p;
}

/**
 * Every new question goes through here. Location question: open (a new question always beats an earlier Hide).
 * Anything else: hide and clear the map so the chat is back to full width.
 */
export function handleNewPrompt(prompt: string, meta: PromptMeta = {}): boolean {
  const show = shouldShowMap(prompt, meta);
  if (show) mapStore.setDrawer({ open: true, manuallyClosed: false, collapsed: false, title: titleFor(prompt, meta) });
  else { mapStore.clearAll(); mapStore.setDrawer({ open: false, manuallyClosed: false, collapsed: false, title: null }); }
  return show;
}

/** The answer to the same question arrived (search results): open for events, unless the member closed it meanwhile. */
export function handleResults(prompt: string, meta: PromptMeta): boolean {
  const d = mapStore.get().drawer;
  if (d.open || d.manuallyClosed || !shouldShowMap(prompt, meta)) return d.open;
  mapStore.setDrawer({ open: true, title: titleFor(prompt, meta) });
  return true;
}

/** The drawer's Hide map button. Pins stay, so "Show map" brings the same view back. */
export function closeMapDrawer() {
  mapStore.setDrawer({ open: false, manuallyClosed: true });
}

/** "Show map" pill, or "Show on map" on a card or pin: open, and focus that pin when there is one. */
export function reopenMapDrawer(pin?: Pin, zoom = 16) {
  const s = mapStore.get();
  mapStore.setDrawer({ open: true, manuallyClosed: false, collapsed: false, title: pin?.label ?? s.drawer.title ?? 'Map' });
  if (pin) {
    // An earlier answer's pin may have been cleared by a later question: put it back before focusing it.
    if (!mapStore.allPins().some(p => p.id === pin.id)) mapStore.setPins('focus', [...(s.pins.focus ?? []), pin]);
    mapStore.focus(pin, zoom, pin.id);
  }
}

/** Pins inside the map's visible area (all of them before the map has settled). */
export function inView<T extends { lat: number; lng: number }>(items: T[], b = mapStore.get().bounds): T[] {
  if (!b) return items;
  const lngIn = (x: number) => b.west <= b.east ? x >= b.west && x <= b.east : x >= b.west || x <= b.east;
  return items.filter(p => p.lat >= b.south && p.lat <= b.north && lngIn(p.lng));
}

/** Folds the open map into its header bar, or unfolds it (the toggle in the map's header). Pins stay. */
export function setMapCollapsed(collapsed: boolean) { mapStore.setDrawer({ collapsed }); }

/** Leaving the chat (another tab, or Archive): hide the map and clear its pins, selection and route. */
export function clearMapForView() { mapStore.clearAll(); mapStore.setDrawer({ open: false, manuallyClosed: false, collapsed: false, title: null }); }
