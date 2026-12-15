/**
 * Walking and transit routes from the member's location (Dec 15, 2026).
 * 1. Google's Routes library (google.maps.routes.Route.computeRoutes): needs the Routes API on the key.
 * 2. Google's Directions service: needs the Directions API on the key.
 * 3. Caravan's own estimate (straight line x 1.3 at walking pace; MARTA rail via the nearest stations), marked as an
 *    estimate, with a Google Maps link for the real thing. Which of these answered is always shown.
 */
import { lib } from './loader';
import { directionsLink, transitEstimate, walkEstimate, type LL } from './geo';

export interface TransitLeg { line: string; vehicle: string; from: string; to: string; stops?: number }
export interface RouteResult {
  mode: 'walk' | 'transit';
  minutes: number | null; meters: number | null;
  path: LL[];
  source: 'google' | 'estimate';
  /** Transit only: the rides in order, then walking minutes to the first stop. */
  legs?: TransitLeg[];
  note?: string;
  link: string;
}

/* Which Google service answered last time: skip the ones that failed so a refused API isn't retried on every tap. */
const broken = { routes: false, directions: false };

type AnyObj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ll = (p: AnyObj): LL => ({ lat: typeof p.lat === 'function' ? p.lat() : p.lat, lng: typeof p.lng === 'function' ? p.lng() : p.lng });

async function viaRoutes(mode: 'walk' | 'transit', from: LL, to: LL): Promise<Omit<RouteResult, 'link'> | null> {
  if (broken.routes) return null;
  try {
    const { Route } = await lib<AnyObj>('routes');
    if (!Route?.computeRoutes) { broken.routes = true; return null; }
    const req: AnyObj = {
      origin: from, destination: to, travelMode: mode === 'walk' ? 'WALKING' : 'TRANSIT',
      fields: ['durationMillis', 'distanceMeters', 'path', 'legs'],
    };
    if (mode === 'transit') req.transitPreference = { allowedTransitModes: ['BUS', 'SUBWAY', 'TRAIN', 'LIGHT_RAIL', 'RAIL'] };
    const { routes } = await Route.computeRoutes(req);
    const r = routes?.[0]; if (!r) return { mode, minutes: null, meters: null, path: [], source: 'google', note: 'Google found no route.' };
    const legs: TransitLeg[] = [];
    for (const leg of r.legs ?? []) for (const st of leg.steps ?? []) {
      const t = st.transitDetails; if (!t) continue;
      legs.push({ line: t.transitLine?.nameShort || t.transitLine?.name || 'Transit', vehicle: String(t.transitLine?.vehicle?.type ?? '').toLowerCase().replace(/_/g, ' '),
        from: t.stopDetails?.departureStop?.name ?? '', to: t.stopDetails?.arrivalStop?.name ?? '', stops: t.stopCount });
    }
    return { mode, minutes: r.durationMillis != null ? Math.round(r.durationMillis / 60000) : null, meters: r.distanceMeters ?? null, path: (r.path ?? []).map(ll), source: 'google', legs };
  } catch { broken.routes = true; return null; }
}

async function viaDirections(mode: 'walk' | 'transit', from: LL, to: LL): Promise<Omit<RouteResult, 'link'> | null> {
  if (broken.directions) return null;
  try {
    const { DirectionsService } = await lib<AnyObj>('routes');
    if (!DirectionsService) { broken.directions = true; return null; }
    const res: AnyObj = await new DirectionsService().route({
      origin: from, destination: to, travelMode: mode === 'walk' ? 'WALKING' : 'TRANSIT',
      ...(mode === 'transit' ? { transitOptions: { modes: ['BUS', 'RAIL', 'SUBWAY', 'TRAIN'] } } : {}),
    });
    const r = res.routes?.[0], leg = r?.legs?.[0]; if (!leg) return null;
    const legs: TransitLeg[] = (leg.steps ?? []).filter((s: AnyObj) => s.transit).map((s: AnyObj) => ({
      line: s.transit.line?.short_name || s.transit.line?.name || 'Transit', vehicle: String(s.transit.line?.vehicle?.type ?? '').toLowerCase().replace(/_/g, ' '),
      from: s.transit.departure_stop?.name ?? '', to: s.transit.arrival_stop?.name ?? '', stops: s.transit.num_stops,
    }));
    return { mode, minutes: Math.round((leg.duration?.value ?? 0) / 60), meters: leg.distance?.value ?? null, path: (r.overview_path ?? []).map(ll), source: 'google', legs };
  } catch (e) {
    // ZERO_RESULTS is a real answer (no transit there); anything else (REQUEST_DENIED: API off) means skip next time.
    if (String((e as AnyObj)?.code ?? (e as Error)?.message).includes('ZERO_RESULTS')) return { mode, minutes: null, meters: null, path: [], source: 'google', note: 'Google found no route.' };
    broken.directions = true; return null;
  }
}

export function estimateRoute(mode: 'walk' | 'transit', from: LL, to: LL): Omit<RouteResult, 'link'> {
  if (mode === 'walk') { const w = walkEstimate(from, to); return { mode, minutes: w.minutes, meters: w.meters, path: [from, to], source: 'estimate' }; }
  const t = transitEstimate(from, to);
  if (!t) return { mode, minutes: null, meters: null, path: [], source: 'estimate', note: 'No MARTA rail station close to both ends. Buses may run: check Google Maps.' };
  return {
    mode, minutes: t.totalMin, meters: null, path: [from, to], source: 'estimate',
    legs: [{ line: t.line, vehicle: 'rail', from: t.board, to: t.alight }],
    note: `Walk ${t.walkToMin} min to ${t.board}, ride about ${t.rideMin} min, walk ${t.walkFromMin} min.`,
  };
}

export async function route(mode: 'walk' | 'transit', from: LL, to: LL): Promise<RouteResult> {
  const r = (await viaRoutes(mode, from, to)) ?? (await viaDirections(mode, from, to)) ?? estimateRoute(mode, from, to);
  return { ...r, link: directionsLink(from, to, mode === 'walk' ? 'walking' : 'transit') };
}
/** Tests only. */
export const resetRoutes = () => { broken.routes = false; broken.directions = false; };
