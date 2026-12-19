'use client';
import { useEffect, useMemo, useState } from 'react';
import { Bus, CalendarDays, ExternalLink, Footprints, MapPin, UtensilsCrossed, Users } from 'lucide-react';
import { getSession, useSession } from '@/lib/auth';
import { select } from '@/lib/sb';
import { listEvents, type EventHit } from '@/lib/search';
import { DEFAULT_LOC, fmtDistance, fmtMinutes, meters, nearestStation, walkEstimate, type LL } from '@/lib/maps/geo';
import { findGoogle, findLocal, findVenue } from '@/lib/maps/find';
import { loadCircle } from '@/lib/maps/circle';
import { locate, locateIfAllowed, mapStore, planTrip, useMap, type Pin } from '@/lib/maps/store';
import { PLACES } from '@/lib/samples/places';
import type { Intent } from '@/components/chat/intents';
import { Chip } from '@/components/Chip';
import { Skeleton } from '@/components/States';
import { originLabel } from './LiveMap';
import { RouteSummary } from './RouteSummary';
import { InViewToggle, MapRow } from './MapList';
import { inView, reopenMapDrawer } from '@/lib/maps/drawer';
import { findArea, KIND_LABEL, miles, PAGE_SIZE, placeCards, placesNear, type Area, type PlaceCard, type PlaceKind } from '@/lib/places';

type MapIntent = Extract<Intent, { kind: 'map' }>;
type Show = 'events' | 'circle' | 'food' | null;

/**
 * Ask Caravan's map answer (Dec 15, 2026). Every map question works on the always-visible map: it adds pins, focuses
 * them and, when asked, plans a walk or bus/train trip from the member's location. The chat side holds the short list
 * and the trip; the map shows the same things.
 */
export function MapAnswer({ intent }: { intent: MapIntent }) {
  const [show, setShow] = useState<Show>(intent.show ?? null);
  const m = useMap();
  useEffect(() => {
    // A new question starts clean: the last answer's route line and selection go.
    mapStore.setTrip(null); mapStore.select(null);
    // A map question is the member acting, so ask for their location now (once); otherwise use it if already allowed.
    void (m.user.source === 'default' && (intent.travel || (intent.show === 'food' && !intent.near) || (!intent.target && !intent.show)) ? locate() : locateIfAllowed())
      .then(u => { if (!intent.target && !intent.show) mapStore.focus(u, 15); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="grid min-w-0 gap-3">
      {!intent.near && <p className="text-[13px] text-ink-faint">From <span className="text-ink-soft">{originLabel(m.user)}</span>{m.user.source === 'default' ? '. Allow location, or drag the dot on the map to where you are.' : ''}</p>}
      {intent.target && <Target q={intent.target} travel={intent.travel} />}
      {show === 'food' && (intent.near ? <FoodNear near={intent.near} kind={intent.placeKind ?? 'restaurant'} /> : <Food walk={intent.travel === 'walk'} />)}
      {show === 'events' && <Events />}
      {show === 'circle' && <Circle />}
      {!intent.target && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="On the map">
          <Chip on={show === 'food'} onClick={() => setShow(show === 'food' ? null : 'food')}><UtensilsCrossed size={15} aria-hidden className="mr-1" />Restaurants nearby</Chip>
          <Chip on={show === 'events'} onClick={() => setShow(show === 'events' ? null : 'events')}><CalendarDays size={15} aria-hidden className="mr-1" />Events for me</Chip>
          <Chip on={show === 'circle'} onClick={() => setShow(show === 'circle' ? null : 'circle')}><Users size={15} aria-hidden className="mr-1" />My circle</Chip>
        </div>
      )}
    </div>
  );
}

/** One place, found by name: Caravan's guide first, then Google. "closest MARTA station" means the nearest station. */
function Target({ q, travel }: { q: string; travel?: 'walk' | 'transit' }) {
  const [pins, setPins] = useState<Pin[] | null>(null), [note, setNote] = useState<string | null>(null);
  const user = useMap().user;
  useEffect(() => {
    let dead = false;
    (async () => {
      let found: Pin[] = [];
      if (/\b(closest|nearest)\b/.test(q) && /\b(marta|station|train|subway|rail)\b/.test(q)) {
        const s = nearestStation(user); if (s) found = findLocal(s.station.name);
      }
      if (!found.length) found = findLocal(q);
      if (!found.length) {
        const g = await findGoogle(q, user);
        if (g === null) setNote('Google’s place search isn’t switched on for this page, so only Caravan’s own places can be found.');
        found = g ?? [];
      }
      if (dead) return;
      found = found.slice(0, 5); setPins(found);
      mapStore.setPins('focus', found);
      if (found[0]) { mapStore.focus(found[0], 15, found[0].id); if (travel) void planTrip(found[0], travel); }
    })();
    return () => { dead = true; };
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!pins) return <Skeleton />;
  if (!pins.length) return <p className="text-[15px] text-ink-soft">I couldn’t find “{q}” on the map.{note ? ` ${note}` : ''}</p>;
  return <PinList pins={pins} />;
}

/** Restaurants near the starting spot, nearest first, each with its walking time. */
function Food({ walk }: { walk: boolean }) {
  const user = useMap().user;
  const [pins, setPins] = useState<Pin[] | null>(null), [fallback, setFallback] = useState(false);
  useEffect(() => {
    let dead = false;
    (async () => {
      const g = await findGoogle('restaurants', user, { type: 'restaurant', max: 8, radius: 1600 });
      if (dead) return;
      const list = g ?? PLACES.filter(p => p.kind === 'food').map((p): Pin => ({ id: p.id, kind: 'food', label: p.name, sub: p.area, lat: p.lat, lng: p.lon, sample: p.sample }));
      setFallback(g === null); setPins(list); mapStore.setPins('food', list);
      if (list[0]) { mapStore.focus(list[0], 15, list[0].id); if (walk) void planTrip(list[0], 'walk'); }
    })();
    return () => { dead = true; };
  }, [user.lat, user.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!pins) return <Skeleton />;
  return (
    <div className="grid gap-2">
      {fallback && <p className="text-[13px] text-ink-faint">Google’s place search isn’t switched on for this page, so this is Caravan’s own food guide.</p>}
      {pins.length ? <PinList pins={pins} walkTimes /> : <p className="text-[15px] text-ink-soft">No restaurants found within a mile.</p>}
    </div>
  );
}

/**
 * Places of one kind within an area's 2.5 miles, nearest to the area first (Dec 16, 2026). The list of places comes from
 * Caravan's collection (Google place IDs only); names and addresses are fetched live from Google a page at a time. An area
 * Caravan hasn't collected yet gets Google's own nearest 20, labelled as such, never the sample guide.
 */
function FoodNear({ near, kind }: { near: string; kind: PlaceKind }) {
  const [area, setArea] = useState<Area | null | undefined>(undefined);
  const [cards, setCards] = useState<PlaceCard[] | null>(null), [total, setTotal] = useState(0), [offset, setOffset] = useState(0);
  const [state, setState] = useState<'loading' | 'ok' | 'more' | 'nodetails' | 'live' | 'notfound' | 'error'>('loading');
  const [live, setLive] = useState<Pin[]>([]);
  const [one, many] = KIND_LABEL[kind];

  const page = async (a: Area, from: number, prev: PlaceCard[]) => {
    const { rows, total: t } = await placesNear(a.id, kind, from);
    if (from === 0) setTotal(t);
    const got = await placeCards(rows);
    if (got === null) { setState('nodetails'); return; }
    const all = [...prev, ...got];
    setCards(all); setOffset(from + rows.length); setState('ok');
    const pins = all.map((c): Pin => ({ id: `g-${c.id}`, kind: 'food', label: c.name, sub: `${miles(c.distance_m)} from ${a.label}`, lat: c.lat, lng: c.lng }));
    mapStore.setPins('food', pins);
    if (from === 0) mapStore.focus({ lat: a.anchor_lat, lng: a.anchor_lng }, 14);
  };

  useEffect(() => {
    let dead = false;
    (async () => {
      const a = await findArea(near);
      if (dead) return;
      setArea(a);
      if (a && a.place_count > 0) { try { await page(a, 0, []); } catch { if (!dead) setState('error'); } return; }
      // Not collected yet: find the place, then ask Google for the nearest ones there.
      const at = a ? { lat: a.anchor_lat, lng: a.anchor_lng } : findLocal(near)[0] ?? (await findGoogle(near, DEFAULT_LOC, { max: 1, radius: 50000 }))?.[0];
      if (dead) return;
      if (!at) { setState('notfound'); return; }
      const g = await findGoogle(KIND_LABEL[kind][1], at, { type: kind, max: 20, radius: a?.radius_m ?? 4023 });
      if (dead) return;
      if (!g) { setState('notfound'); return; }
      setLive(g); setState('live'); mapStore.setPins('food', g); mapStore.focus(at, 14);
    })();
    return () => { dead = true; };
  }, [near, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state === 'loading') return <Skeleton />;
  const label = area?.label ?? near;
  if (state === 'notfound') return <p className="text-[15px] text-ink-soft">I couldn’t find “{near}” on the map. Try the name of a university, a neighbourhood or a city.</p>;
  if (state === 'error') return <p className="text-[15px] text-ink-soft">Couldn’t load {many} near {label} right now. Try again in a moment.</p>;
  if (state === 'nodetails') return <p className="text-[15px] text-ink-soft">{total} {total === 1 ? one : many} within 2.5 mi of {label}, but Google’s place details aren’t available on this page, so their names can’t be shown here.</p>;
  if (state === 'live') return (
    <div className="grid gap-2">
      <p className="text-[13px] text-ink-faint">Caravan hasn’t collected every {one} around {label} yet. These are Google’s nearest {live.length}.</p>
      {live.length ? <PinList pins={live} /> : <p className="text-[15px] text-ink-soft">Google found no {many} there.</p>}
      <GoogleCredit />
    </div>
  );
  return (
    <div className="grid gap-2">
      <h4 className="text-[15px] font-semibold text-ink"><span className="tabular-nums">{total}</span> {total === 1 ? one : many} within 2.5 mi of {label}</h4>
      <p className="text-[13px] text-ink-faint">Nearest first, measured from {label}.</p>
      <ul className="grid gap-2" aria-label={`${many} near ${label}`}>
        {cards!.map(c => (
          <MapRow key={c.id} id={`g-${c.id}`} className="glass-chip grid gap-1 p-3">
            <button type="button" onClick={() => reopenMapDrawer({ id: `g-${c.id}`, kind: 'food', label: c.name, lat: c.lat, lng: c.lng })}
              className="min-h-11 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
              <span className="block text-[15px] font-semibold text-ink">{c.name}</span>
              <span className="block text-[13px] text-ink-soft"><span className="tabular-nums">{miles(c.distance_m)}</span>{c.type ? ` · ${c.type}` : ''}{c.address ? ` · ${c.address}` : ''}</span>
            </button>
            {c.mapsUri && <a href={c.mapsUri} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 w-fit items-center gap-1.5 text-[14px] text-ink-soft underline-offset-2 hover:underline">Open in Google Maps<ExternalLink size={14} aria-hidden /></a>}
          </MapRow>
        ))}
      </ul>
      {offset < total && (
        <button type="button" disabled={state === 'more'} onClick={() => { setState('more'); void page(area!, offset, cards!).catch(() => setState('error')); }}
          className="btn-secondary h-11 justify-center">{state === 'more' ? 'Loading…' : `Show ${Math.min(PAGE_SIZE, total - offset)} more`}</button>
      )}
      <GoogleCredit />
    </div>
  );
}
const GoogleCredit = () => <p className="text-[12px] text-ink-faint">Place details from Google Maps.</p>;

/** Upcoming events near the member that match their profile interests; venues go on the map. */
function Events() {
  const session = useSession(), user = useMap().user;
  const [rows, setRows] = useState<{ e: EventHit; why: string | null; at: LL | null }[] | null>(null);
  const [interests, setInterests] = useState<string[] | null>(null);
  useEffect(() => {
    let dead = false;
    (async () => {
      const s = getSession();
      const mine = s ? await select<{ interests: string[] | null; hobbies: string[] | null }[]>(`profiles?id=eq.${s.user.id}&select=interests,hobbies`, true).then(r => [...(r[0]?.interests ?? []), ...(r[0]?.hobbies ?? [])]).catch(() => []) : [];
      // Near the member's school when signed in (the API reads it from the session); otherwise the preview's city.
      const res = await listEvents(s?.profile?.school_unitid ? '' : 'events in Atlanta').catch(() => null);
      const words = mine.map(w => w.toLowerCase().trim()).filter(Boolean);
      const scored = (res?.exact ?? []).map(e => {
        const hay = `${e.title} ${e.summary ?? ''} ${e.tags.join(' ')}`.toLowerCase();
        const hit = words.find(w => hay.includes(w));
        return { e, why: hit ? hit.replace(/^./, c => c.toUpperCase()) : null };
      });
      // Interest matches first, then the soonest; eight at most so the map stays readable.
      const picked = (words.length && scored.some(x => x.why) ? scored.filter(x => x.why) : scored).slice(0, 8);
      const placed = await Promise.all(picked.map(async x => ({
        ...x, at: x.e.ll ? { lat: x.e.ll[0], lng: x.e.ll[1] } : x.e.venue && x.e.venue !== 'Not specified' && x.e.venue !== 'Online' ? await findVenue(x.e.venue, x.e.city, user) : null,
      })));
      if (dead) return;
      setInterests(words); setRows(placed);
      const pins = placed.filter(x => x.at).map((x): Pin => ({ id: `ev-${x.e.id}`, kind: 'event', label: x.e.title, sub: [when(x.e.start), x.e.venue].join(' · '), ...x.at! }));
      mapStore.setPins('events', pins);
      if (pins[0]) mapStore.focus(pins[0], 13, null);
    })();
    return () => { dead = true; };
  }, [session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows) return <Skeleton />;
  const matched = rows.some(r => r.why);
  return (
    <div className="grid gap-2">
      <p className="text-[13px] text-ink-faint">
        {!session ? 'Sign in to match events to your interests.' : !interests?.length ? 'Add interests to your profile to match events to them.' : matched ? 'Matched to your interests.' : 'Nothing matches your interests yet; here’s what’s coming up.'}
      </p>
      {rows.length ? (
        <ul className="grid gap-2" aria-label="Events on the map">
          {rows.map(({ e, why, at }) => (
            <MapRow key={e.id} id={at ? `ev-${e.id}` : null} className="flex items-start gap-3 glass-chip p-3">
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-ink">{e.title}</p>
                <p className="text-[13px] text-ink-soft">{when(e.start)} · {e.venue}{at ? ` · ${fmtDistance(meters(user, at))} away` : ''}</p>
                <p className="mt-1 flex flex-wrap gap-1.5 text-[12px]">
                  <span className="rounded-full border border-white/15 px-2 py-0.5 text-ink-soft">{e.sources[0]?.name.replace(/Campus Engage|Localist|iCal/, 'Campus') ?? 'Caravan'}</span>
                  {e.cost === 'Free' && <span className="rounded-full border border-white/15 px-2 py-0.5 text-ink-soft">Free</span>}
                  {why && <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-semibold text-zinc-950">{why}</span>}
                </p>
              </div>
              {at ? <button type="button" onClick={() => reopenMapDrawer({ id: `ev-${e.id}`, kind: 'event', label: e.title, sub: [when(e.start), e.venue].join(' · '), ...at })} className="btn-secondary h-11 shrink-0 gap-1.5"><MapPin size={16} aria-hidden />Show on map</button>
                : e.url ? <a href={e.url} target="_blank" rel="noopener noreferrer" className="btn-secondary h-11 shrink-0">Details</a> : null}
            </MapRow>
          ))}
        </ul>
      ) : <p className="text-[15px] text-ink-soft">No upcoming events found near you.</p>}
    </div>
  );
}

/** Circle members on the map: only those who share their location with their circle. */
function Circle() {
  const m = useMap();
  useEffect(() => {
    let dead = false;
    mapStore.setCircle(true, 'Loading your circle…');
    loadCircle().then(c => { if (dead) return; mapStore.setPins('circle', c.pins); mapStore.setCircle(true, c.note); if (c.pins[0]) mapStore.focus(c.pins[0], 13); })
      .catch(() => { if (!dead) mapStore.setCircle(true, 'Couldn’t load your circle. Try again.'); });
    return () => { dead = true; };
  }, []);
  const pins = m.pins.circle ?? [];
  return (
    <div className="grid gap-2">
      <p className="text-[15px] text-ink-soft">{m.circleNote ?? 'Loading your circle…'}</p>
      <p className="text-[13px] text-ink-faint">Caravan only shows members who choose to share their location with their circle. Nobody else’s location is ever shown.</p>
      {pins.length > 0 && <PinList pins={pins} />}
      <button type="button" onClick={() => mapStore.setCircle(!m.circle)} aria-pressed={m.circle} className="btn-secondary h-11 w-fit">{m.circle ? 'Hide my circle' : 'Show my circle'}</button>
    </div>
  );
}

/** Found places as rows: tap to show on the map; Walk / Bus or train plan a trip from the starting spot. */
function PinList({ pins, walkTimes = false }: { pins: Pin[]; walkTimes?: boolean }) {
  const m = useMap();
  const est = useMemo(() => new Map(pins.map(p => [p.id, walkEstimate(m.user, p)])), [pins, m.user]);
  const [only, setOnly] = useState(false);
  const list = only ? inView(pins, m.bounds) : pins;
  return (
    <div className="grid gap-1">
    <InViewToggle pins={pins} only={only} setOnly={setOnly} />
    <ul className="grid gap-2" aria-label="On the map">
      {list.map(p => {
        const on = m.selected === p.id, trip = m.trip?.to.id === p.id ? m.trip : null, w = est.get(p.id)!;
        return (
          <MapRow key={p.id} id={p.id} className={`grid gap-2 p-3 ${on ? 'glass-pill [background-color:var(--gp-fill-on)]' : 'glass-chip'}`}>
            <button type="button" onClick={() => reopenMapDrawer(p)} aria-pressed={on} className="min-h-11 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
              <span className="block text-[15px] font-semibold text-ink">{p.label}{p.sample && <span className="font-normal text-ink-faint"> · Sample</span>}</span>
              <span className="block text-[13px] text-ink-soft">
                {walkTimes && <span className="tabular-nums">About {fmtMinutes(w.minutes)} walk · </span>}{fmtDistance(meters(m.user, p))} away{p.sub ? ` · ${p.sub}` : ''}
              </span>
            </button>
            {p.kind !== 'circle' && (
              <div className="flex gap-2">
                <button type="button" onClick={() => { reopenMapDrawer(p); void planTrip(p, 'walk'); }} aria-pressed={trip?.mode === 'walk'} className="btn-secondary h-11 flex-1 justify-center gap-1.5"><Footprints size={16} aria-hidden />Walk</button>
                <button type="button" onClick={() => { reopenMapDrawer(p); void planTrip(p, 'transit'); }} aria-pressed={trip?.mode === 'transit'} className="btn-secondary h-11 flex-1 justify-center gap-1.5"><Bus size={16} aria-hidden />Bus or train</button>
              </div>
            )}
            {trip && <RouteSummary trip={trip} />}
          </MapRow>
        );
      })}
    </ul>
    </div>
  );
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
