/**
 * Feature flags for the Caravan Search Agent (Dec 18, 2026). Every flag ships OFF. On one device a flag can be switched on
 * for testing with localStorage['caravan-next.flags'] = '{"actionCards":true}' (or ?flags=actionCards,tsentaHandoff once,
 * which saves it). Nothing here changes what other members see.
 */
import { useEffect, useState } from 'react';

export const FLAGS = {
  /** Action cards beside search results (events, jobs, peers). */
  actionCards: false,
  /** "Send to Tsenta" on matched roles. */
  tsentaHandoff: false,
  /** Opt-in auto-RSVP (Settings switch and the Events pass). */
  autoRsvp: false,
  /** Intro consent tiers, per-community privacy, block and mute. */
  introTiers: false,
  /** Account › Activity: the Action Receipt feed. */
  actionReceipts: false,
  /** Welcome back flag orb + the frosted backdrop on sign in / sign up (Dec 18, 2026). Since Dec 18 the orb is ON for members
   *  who joined in the last 14 days (Splash.NEW_MEMBER_DAYS); this flag turns it on for everyone on one device, for testing. */
  welcomeOrb: false,
  /** "Indigo glass" look (Dec 18, 2026): true black canvas, glass tokens, Electric Indigo accent, coloured category pills.
   *  Applied before first paint by LOOK_SCRIPT in app/layout.tsx (html[data-look="indigo"]); styles in globals.css. */
  /** Hub-first Feed / Community / Q&A (Dec 18, 2026): Caravan team guides with photos, the hub filter, the detail drawer.
   *  Who sees it is decided by lib/rollout.ts (public/rollout.json stage + kill switch); this flag is the per-device test switch. */
  socialFeedV2: false,
  indigoGlass: true, // on for everyone since Dec 18, 2026 (founder); a device can still save it off for comparison
  /** Violet glass (Dec 19, 2026, founder brief): electric violet → royal purple → obsidian canvas with grain, white-frosted
   *  cards, violet active tab, condensed display headings. Layered on the black glass look as html[data-skin="violet"];
   *  a device that saves it off gets the black look back. Styles in globals.css. */
  violetGlass: true,
} as const;
export type Flag = keyof typeof FLAGS;
const KEY = 'caravan-next.flags';

function overrides(): Partial<Record<Flag, boolean>> {
  if (typeof window === 'undefined') return {};
  try {
    const q = new URLSearchParams(window.location.search).get('flags');
    if (q !== null) {
      const on = Object.fromEntries(q.split(',').filter((f): f is Flag => f in FLAGS).map(f => [f, true]));
      window.localStorage.setItem(KEY, JSON.stringify(on));
      return on;
    }
    const raw = window.localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) as unknown : null;
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, b]) => k in FLAGS && typeof b === 'boolean')) : {};
  } catch { return {}; }
}

export function isOn(flag: Flag): boolean { return overrides()[flag] ?? FLAGS[flag]; }

/** For render: starts from the shipped default (so the static page and the first client render match), then reads overrides. */
export function useFlag(flag: Flag): boolean {
  const [on, setOn] = useState<boolean>(FLAGS[flag]);
  useEffect(() => { setOn(isOn(flag)); }, [flag]);
  return on;
}
