/**
 * Campus lookup (Dec 15, 2026): major US campuses with a centre point and a geofence radius, used to scope the Feed and the
 * Marketplace to one campus. Names and coordinates come from IPEDS HD2024 (U.S. Department of Education), the same list as
 * Caravan's school search, so `name` matches the school names stored on profiles and listings.
 */
export interface Campus { id: string; name: string; aliases: string[]; lat: number; lng: number; radiusKm: number; city: string; state: string }

export const CAMPUS_LIST: Campus[] = [
  { id: 'gatech', name: "Georgia Institute of Technology", aliases: ["Georgia Tech", "GT", "GA Tech"], lat: 33.772, lng: -84.395, radiusKm: 8, city: "Atlanta", state: 'GA' },
  { id: 'uga', name: "University of Georgia", aliases: ["UGA", "Georgia"], lat: 33.956, lng: -83.374, radiusKm: 12, city: "Athens", state: 'GA' },
  { id: 'emory', name: "Emory University", aliases: ["Emory"], lat: 33.79, lng: -84.326, radiusKm: 8, city: "Atlanta", state: 'GA' },
  { id: 'gsu', name: "Georgia State University", aliases: ["Georgia State", "GSU"], lat: 33.753, lng: -84.387, radiusKm: 8, city: "Atlanta", state: 'GA' },
  { id: 'kennesaw', name: "Kennesaw State University", aliases: ["Kennesaw State", "KSU", "Kennesaw"], lat: 34.039, lng: -84.583, radiusKm: 12, city: "Kennesaw", state: 'GA' },
  { id: 'berkeley', name: "University of California-Berkeley", aliases: ["UC Berkeley", "Berkeley", "Cal", "UCB"], lat: 37.872, lng: -122.26, radiusKm: 12, city: "Berkeley", state: 'CA' },
  { id: 'stanford', name: "Stanford University", aliases: ["Stanford"], lat: 37.429, lng: -122.167, radiusKm: 12, city: "Stanford", state: 'CA' },
  { id: 'ucla', name: "University of California-Los Angeles", aliases: ["UCLA"], lat: 34.072, lng: -118.442, radiusKm: 12, city: "Los Angeles", state: 'CA' },
  { id: 'usc', name: "University of Southern California", aliases: ["USC"], lat: 34.021, lng: -118.284, radiusKm: 8, city: "Los Angeles", state: 'CA' },
  { id: 'nyu', name: "New York University", aliases: ["NYU"], lat: 40.729, lng: -73.997, radiusKm: 8, city: "New York", state: 'NY' },
  { id: 'columbia', name: "Columbia University in the City of New York", aliases: ["Columbia", "Columbia University"], lat: 40.808, lng: -73.962, radiusKm: 8, city: "New York", state: 'NY' },
  { id: 'utaustin', name: "The University of Texas at Austin", aliases: ["UT Austin", "UT", "Texas", "University of Texas at Austin"], lat: 30.283, lng: -97.738, radiusKm: 12, city: "Austin", state: 'TX' },
  { id: 'uiuc', name: "University of Illinois Urbana-Champaign", aliases: ["UIUC", "Illinois", "University of Illinois", "University of Illinois at Urbana-Champaign", "U of I"], lat: 40.105, lng: -88.229, radiusKm: 12, city: "Champaign", state: 'IL' },
  { id: 'umich', name: "University of Michigan-Ann Arbor", aliases: ["Michigan", "UMich", "University of Michigan", "U of M"], lat: 42.278, lng: -83.735, radiusKm: 12, city: "Ann Arbor", state: 'MI' },
  { id: 'purdue', name: "Purdue University", aliases: ["Purdue"], lat: 40.428, lng: -86.914, radiusKm: 12, city: "West Lafayette", state: 'IN' },
  { id: 'mit', name: "Massachusetts Institute of Technology", aliases: ["MIT"], lat: 42.359, lng: -71.093, radiusKm: 8, city: "Cambridge", state: 'MA' },
  { id: 'harvard', name: "Harvard University", aliases: ["Harvard"], lat: 42.374, lng: -71.118, radiusKm: 8, city: "Cambridge", state: 'MA' },
  { id: 'cmu', name: "Carnegie Mellon University", aliases: ["CMU", "Carnegie Mellon"], lat: 40.444, lng: -79.942, radiusKm: 8, city: "Pittsburgh", state: 'PA' },
  { id: 'cornell', name: "Cornell University", aliases: ["Cornell"], lat: 42.447, lng: -76.483, radiusKm: 12, city: "Ithaca", state: 'NY' },
  { id: 'upenn', name: "University of Pennsylvania", aliases: ["UPenn", "Penn"], lat: 39.951, lng: -75.194, radiusKm: 8, city: "Philadelphia", state: 'PA' },
  { id: 'northeastern', name: "Northeastern University", aliases: ["Northeastern", "NEU"], lat: 42.34, lng: -71.089, radiusKm: 8, city: "Boston", state: 'MA' },
  { id: 'bu', name: "Boston University", aliases: ["BU"], lat: 42.351, lng: -71.108, radiusKm: 8, city: "Boston", state: 'MA' },
  { id: 'uw', name: "University of Washington-Seattle Campus", aliases: ["UW", "University of Washington", "UDub"], lat: 47.655, lng: -122.305, radiusKm: 12, city: "Seattle", state: 'WA' },
  { id: 'ucsd', name: "University of California-San Diego", aliases: ["UCSD", "UC San Diego"], lat: 32.878, lng: -117.236, radiusKm: 12, city: "La Jolla", state: 'CA' },
  { id: 'asu', name: "Arizona State University", aliases: ["ASU", "Arizona State"], lat: 33.418, lng: -111.934, radiusKm: 12, city: "Tempe", state: 'AZ' },
  { id: 'tamu', name: "Texas A&M University-College Station", aliases: ["Texas A&M", "TAMU", "Texas A&M University"], lat: 30.619, lng: -96.336, radiusKm: 12, city: "College Station", state: 'TX' },
  { id: 'osu', name: "Ohio State University", aliases: ["Ohio State", "OSU", "The Ohio State University"], lat: 40.0, lng: -83.008, radiusKm: 12, city: "Columbus", state: 'OH' },
  { id: 'umd', name: "University of Maryland-College Park", aliases: ["UMD", "Maryland", "University of Maryland"], lat: 38.988, lng: -76.945, radiusKm: 12, city: "College Park", state: 'MD' },
  { id: 'rutgers', name: "Rutgers University-New Brunswick", aliases: ["Rutgers"], lat: 40.499, lng: -74.446, radiusKm: 12, city: "New Brunswick", state: 'NJ' },
  { id: 'psu', name: "Pennsylvania State University", aliases: ["Penn State", "PSU"], lat: 40.797, lng: -77.863, radiusKm: 12, city: "University Park", state: 'PA' },
  { id: 'uflorida', name: "University of Florida", aliases: ["UF", "Florida"], lat: 29.646, lng: -82.348, radiusKm: 12, city: "Gainesville", state: 'FL' },
  { id: 'utd', name: "The University of Texas at Dallas", aliases: ["UT Dallas", "UTD"], lat: 32.985, lng: -96.75, radiusKm: 12, city: "Richardson", state: 'TX' },
  { id: 'uic', name: "University of Illinois Chicago", aliases: ["UIC"], lat: 41.872, lng: -87.651, radiusKm: 8, city: "Chicago", state: 'IL' },
  { id: 'northwestern', name: "Northwestern University", aliases: ["Northwestern"], lat: 42.05, lng: -87.68, radiusKm: 12, city: "Evanston", state: 'IL' },
  { id: 'uchicago', name: "University of Chicago", aliases: ["UChicago"], lat: 41.788, lng: -87.6, radiusKm: 8, city: "Chicago", state: 'IL' },
  { id: 'duke', name: "Duke University", aliases: ["Duke"], lat: 36.001, lng: -78.938, radiusKm: 12, city: "Durham", state: 'NC' },
  { id: 'unc', name: "University of North Carolina at Chapel Hill", aliases: ["UNC", "Chapel Hill", "UNC Chapel Hill"], lat: 35.912, lng: -79.051, radiusKm: 12, city: "Chapel Hill", state: 'NC' },
  { id: 'ncsu', name: "North Carolina State University at Raleigh", aliases: ["NC State", "NCSU", "North Carolina State University"], lat: 35.785, lng: -78.675, radiusKm: 12, city: "Raleigh", state: 'NC' },
  { id: 'vt', name: "Virginia Polytechnic Institute and State University", aliases: ["Virginia Tech", "VT"], lat: 37.229, lng: -80.424, radiusKm: 12, city: "Blacksburg", state: 'VA' },
  { id: 'uva', name: "University of Virginia", aliases: ["UVA", "Virginia"], lat: 38.036, lng: -78.503, radiusKm: 12, city: "Charlottesville", state: 'VA' },
  { id: 'wisc', name: "University of Wisconsin-Madison", aliases: ["UW-Madison", "Wisconsin", "UW Madison"], lat: 43.075, lng: -89.404, radiusKm: 12, city: "Madison", state: 'WI' },
  { id: 'umn', name: "University of Minnesota-Twin Cities", aliases: ["UMN", "Minnesota", "University of Minnesota"], lat: 44.973, lng: -93.235, radiusKm: 12, city: "Minneapolis", state: 'MN' },
  { id: 'uci', name: "University of California-Irvine", aliases: ["UCI", "UC Irvine"], lat: 33.648, lng: -117.841, radiusKm: 12, city: "Irvine", state: 'CA' },
  { id: 'ucdavis', name: "University of California-Davis", aliases: ["UC Davis", "Davis"], lat: 38.54, lng: -121.75, radiusKm: 12, city: "Davis", state: 'CA' },
  { id: 'jhu', name: "Johns Hopkins University", aliases: ["JHU", "Johns Hopkins", "Hopkins"], lat: 39.329, lng: -76.622, radiusKm: 8, city: "Baltimore", state: 'MD' },
  { id: 'gwu', name: "George Washington University", aliases: ["GWU", "GW", "George Washington"], lat: 38.899, lng: -77.048, radiusKm: 8, city: "Washington", state: 'DC' },
  { id: 'georgetown', name: "Georgetown University", aliases: ["Georgetown"], lat: 38.909, lng: -77.073, radiusKm: 8, city: "Washington", state: 'DC' },
  { id: 'yale', name: "Yale University", aliases: ["Yale"], lat: 41.311, lng: -72.927, radiusKm: 12, city: "New Haven", state: 'CT' },
  { id: 'princeton', name: "Princeton University", aliases: ["Princeton"], lat: 40.349, lng: -74.659, radiusKm: 12, city: "Princeton", state: 'NJ' },
  { id: 'brown', name: "Brown University", aliases: ["Brown"], lat: 41.826, lng: -71.404, radiusKm: 12, city: "Providence", state: 'RI' },
];

/** The same list by id (slug), e.g. CAMPUSES.gatech. */
export const CAMPUSES: Record<string, Campus> = Object.fromEntries(CAMPUS_LIST.map(c => [c.id, c]));

/** Lower case, "&" as "and", punctuation and a leading "the" removed, "-Main Campus" dropped: "The University of Texas at Austin" = "university of texas at austin". */
const norm = (s: string) => s.toLowerCase().replace(/&/g, ' and ').replace(/-?\s*main campus\b/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();
const INDEX = new Map<string, Campus>();
for (const c of CAMPUS_LIST) for (const k of [c.id, c.name, ...c.aliases]) { const n = norm(k); if (n && !INDEX.has(n)) INDEX.set(n, c); }

/** Case-insensitive match on name, slug or alias; null when the school isn't in the list (a custom school name). */
export function resolveCampusByName(input: string | null | undefined): Campus | null {
  if (!input) return null;
  return INDEX.get(norm(input)) ?? null;
}

/** Great-circle distance in kilometres (haversine). */
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371, rad = Math.PI / 180, dLat = (bLat - aLat) * rad, dLng = (bLng - aLng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The closest listed campus to a point, if it is within `maxRadiusKm`; otherwise null. */
export function findNearestCampus(lat: number, lng: number, maxRadiusKm = 25): { campus: Campus; distanceKm: number } | null {
  let best: { campus: Campus; distanceKm: number } | null = null;
  for (const c of CAMPUS_LIST) { const d = distanceKm(lat, lng, c.lat, c.lng); if (!best || d < best.distanceKm) best = { campus: c, distanceKm: d }; }
  return best && best.distanceKm <= maxRadiusKm ? best : null;
}

/** Short label for chips: the first alias ("Georgia Tech"), else the full name. */
export const campusLabel = (c: Campus) => c.aliases[0] ?? c.name;
