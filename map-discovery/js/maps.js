import { GOOGLE_MAPS_API_KEY, keyMissing } from './config.js';

/**
 * Google's recommended dynamic bootstrap loader (developers.google.com/maps/documentation/javascript/load-maps-js-api).
 * It defines google.maps.importLibrary() right away and fetches the API the first time a library is requested. No
 * <script src=…&callback=…> tag. If google.maps.importLibrary already exists (loaded elsewhere), nothing is redefined.
 */
function installBootstrap() {
  /* eslint-disable */
  ((g) => { var h, a, k, p = 'The Google Maps JavaScript API', c = 'google', l = 'importLibrary', q = '__ib__', m = document, b = window; b = b[c] || (b[c] = {}); var d = b.maps || (b.maps = {}), r = new Set(), e = new URLSearchParams(), u = () => h || (h = new Promise(async (f, n) => { await (a = m.createElement('script')); e.set('libraries', [...r] + ''); for (k in g) e.set(k.replace(/[A-Z]/g, (t) => '_' + t[0].toLowerCase()), g[k]); e.set('callback', c + '.maps.' + q); a.src = `https://maps.${c}apis.com/maps/api/js?` + e; d[q] = f; a.onerror = () => (h = n(Error(p + ' could not load.'))); a.nonce = m.querySelector('script[nonce]')?.nonce || ''; m.head.append(a); })); d[l] ? console.warn(p + ' only loads once. Ignoring:', g) : (d[l] = (f, ...n) => r.add(f) && u().then(() => d[l](f, ...n))); })({ key: GOOGLE_MAPS_API_KEY, v: 'weekly' });
  /* eslint-enable */
}

/**
 * Loads the three libraries the app uses. Rejects with a readable reason when there's no key, the script can't load,
 * or Google refuses the key (gm_authFailure is Google's global hook for invalid keys, billing and referrer problems).
 */
export async function loadGoogleMaps() {
  const preloaded = !!window.google?.maps?.importLibrary;
  if (!preloaded && keyMissing()) throw Object.assign(new Error('Add your Google Maps API key in js/config.js.'), { kind: 'no-key' });
  if (!preloaded) installBootstrap();

  const authFailed = new Promise((_, no) => {
    window.gm_authFailure = () => {
      const err = Object.assign(new Error('Google rejected the API key. Check that Maps JavaScript API is enabled, billing is on, and this address is allowed in the key’s restrictions.'), { kind: 'auth' });
      document.dispatchEvent(new CustomEvent('maps-auth-failure', { detail: err }));
      no(err);
    };
  });
  const timeout = new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('The Google Maps API took too long to load. Check your connection.'), { kind: 'timeout' })), 15000));

  const libs = Promise.all([
    google.maps.importLibrary('maps'),
    google.maps.importLibrary('marker'),
    google.maps.importLibrary('core'),
  ]).then(([maps, marker, core]) => ({ maps, marker, core }));
  const loaded = await Promise.race([libs, authFailed, timeout]);

  // Places is optional: only the "Jump to a place" box needs it, and the map keeps working without it.
  loaded.places = await google.maps.importLibrary('places').catch(() => null);
  return loaded;
}
