/**
 * ============================================================================================
 *  GOOGLE MAPS SETUP: the only file you need to edit
 * ============================================================================================
 *  1. Google Cloud Console (console.cloud.google.com) → create or pick a project → enable billing.
 *  2. APIs & Services → Library → enable BOTH:
 *       • Maps JavaScript API
 *       • Places API (New)          (needed only for the "Jump to a place" box)
 *  3. APIs & Services → Credentials → Create credentials → API key.
 *     Restrict it: Application restrictions → Websites → add your site, e.g. http://localhost:8080/*
 *     API restrictions → Maps JavaScript API + Places API (New).
 *  4. Optional: Google Maps Platform → Map management → create a JavaScript **Vector** map ID and
 *     put it in MAP_ID (gives you cloud styling). "DEMO_MAP_ID" works for development.
 *  5. Paste the key below. Never commit a real key to a public repo.
 * ============================================================================================
 */
export const GOOGLE_MAPS_API_KEY = 'AIzaSyDPxGorZQ2IGOq-7-K1KR8wVVpTJxsoXYA';
export const MAP_ID = 'DEMO_MAP_ID';

/** Where the map opens, and where distances are measured from until the visitor shares their location. */
export const DEFAULT_CENTER = { lat: 33.7700, lng: -84.3800, label: 'Midtown Atlanta' };
export const DEFAULT_ZOOM = 12.6;

export const keyMissing = () => !GOOGLE_MAPS_API_KEY || GOOGLE_MAPS_API_KEY === 'YOUR_API_KEY';
