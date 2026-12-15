/**
 * Google Maps JavaScript API, loaded the current way (Dec 15, 2026): Google's dynamic bootstrap defines
 * google.maps.importLibrary(), and each library loads the first time it's asked for. No <script callback=…> tag.
 * The browser key comes from NEXT_PUBLIC_GOOGLE_MAPS_KEY at build time (kept out of git; restricted in Google Cloud
 * to Caravan's site and to the Maps JavaScript + Places (New) APIs). Without it the map shows the offline fallback.
 */
export const MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? '';
export const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || 'DEMO_MAP_ID';

export class MapsUnavailable extends Error { constructor(public reason: 'no_key' | 'load_failed' | 'auth') { super(reason); } }

type G = typeof globalThis & { google?: { maps?: { importLibrary?: (n: string) => Promise<unknown> } }; gm_authFailure?: () => void };
const authListeners = new Set<() => void>();
/** Google calls window.gm_authFailure when the key is refused (wrong site, API not enabled, billing). */
export const onAuthFailure = (f: () => void) => { authListeners.add(f); return () => { authListeners.delete(f); }; };

/** Google's recommended inline bootstrap loader, written out: defines importLibrary; the script loads on first use. */
function bootstrap(key: string) {
  const w = globalThis as G;
  if (w.google?.maps?.importLibrary) return;
  w.gm_authFailure = () => authListeners.forEach(f => f());
  const maps = (((w.google ??= {}) as { maps?: Record<string, unknown> }).maps ??= {}) as Record<string, unknown>;
  const libs = new Set<string>();
  let loading: Promise<void> | null = null;
  const load = () => loading ??= new Promise<void>((ok, fail) => {
    const p = new URLSearchParams({ key, v: 'weekly', libraries: [...libs].join(','), callback: 'google.maps.__ib__' });
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?${p.toString()}`;
    maps.__ib__ = ok;
    s.onerror = () => { loading = null; fail(new MapsUnavailable('load_failed')); };
    document.head.append(s);
  });
  // Once Google's script runs it replaces importLibrary with the real one, which this call then reaches.
  maps.importLibrary = (name: string, ...rest: unknown[]) => { libs.add(name); return load().then(() => (maps.importLibrary as (n: string, ...r: unknown[]) => Promise<unknown>)(name, ...rest)); };
}

/** Loads a Google Maps library ('maps', 'marker', 'places', 'routes', …). Throws MapsUnavailable without a key. */
export async function lib<T = Record<string, unknown>>(name: string): Promise<T> {
  if (!MAPS_KEY) throw new MapsUnavailable('no_key');
  bootstrap(MAPS_KEY);
  return (globalThis as G).google!.maps!.importLibrary!(name) as Promise<T>;
}
