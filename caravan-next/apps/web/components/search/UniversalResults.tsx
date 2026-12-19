'use client';
import { useEffect, useState } from 'react';
import { BadgeCheck, CalendarClock, Check, ChevronDown, ExternalLink, Globe2, Landmark, LoaderCircle, MapPin, Search, Share2, ShieldCheck, UserPlus } from 'lucide-react';
import { findVenue } from '@/lib/maps/find';
import { inView, reopenMapDrawer } from '@/lib/maps/drawer';
import { mapStore, useMap, type Pin } from '@/lib/maps/store';
import { InViewToggle, MapRow } from '@/components/map/MapList';
import { ConnectSheet, type Member } from '@/components/features/PeoplePage';
import { EventActions, useRegistrations } from '@/components/features/EventsPage';
import type { EventHit, GeneralAnswer, ImmigrationAnswer, PeopleResult, PersonHit, PublicProfile, SearchResponse, Source } from '@/lib/search';
import { useListMotion } from '@/components/motion/useListMotion';

/**
 * Universal search results (Dec 14, 2026). One block per category the query asked for, in the order the search returned
 * them. Exact matches come first; related ones sit under their own "Related" heading with the reason on each card.
 * Every detail shown comes from the source; anything missing reads "Not specified".
 */

const MAIN_APP = 'https://caravan.rajsureka03.workers.dev';
const NS = 'Not specified';
const H = 'text-[17px] font-semibold tracking-tight text-ink';
const SUB = 'text-[14px] font-semibold text-ink-soft';
const LINK = 'inline-flex min-h-11 items-center gap-1 font-medium text-ink underline decoration-white/30 underline-offset-4 hover:decoration-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand';

export function UniversalResults({ r, uid, onClear, onSignIn, onMoreWeb }: { r: SearchResponse; uid: string; onClear: () => void; onSignIn: () => void; onMoreWeb?: () => void }) {
  return (
    <div className="grid min-w-0 gap-6" data-categories={r.categories.join(' ')}>
      {r.filters.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink-faint">
          <span>Filters: {r.filters.join(' · ')}{r.followUp ? ' (kept from your last search)' : ''}</span>
          <button type="button" onClick={onClear} className="min-h-11 font-medium text-ink-soft underline decoration-white/30 underline-offset-4 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Clear filters</button>
        </p>
      )}
      {r.categories.map(c => (
        <section key={c} aria-labelledby={`${uid}-${c}`} className="grid min-w-0 gap-3">
          {c === 'people' && r.people && <People p={r.people} id={`${uid}-${c}`} onSignIn={onSignIn} />}
          {c === 'events' && r.events && <Events e={r.events} id={`${uid}-${c}`} onMoreWeb={onMoreWeb} />}
          {c === 'immigration' && r.immigration && <Immigration a={r.immigration} id={`${uid}-${c}`} />}
          {c === 'general' && r.general && <General a={r.general} id={`${uid}-${c}`} />}
        </section>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ people */

export function People({ p, id, onSignIn }: { p: PeopleResult; id: string; onSignIn: () => void }) {
  return (
    <>
      <h3 id={id} className={H}>People</h3>
      {!p.signedIn ? (
        <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-xl2 px-4 py-3">
          <p className="text-[15px] text-ink-soft">Sign in to search Caravan members.</p>
          <button type="button" className="btn-tonal" onClick={onSignIn}>Sign in</button>
        </div>
      ) : p.exact.length ? (
        <ul className="grid gap-3 sm:grid-cols-2" aria-label="Caravan members">{p.exact.map(m => <li key={m.id} className="min-w-0"><PersonCard m={m} /></li>)}</ul>
      ) : <p className="text-[15px] text-ink-soft">No members match all of this yet.</p>}
      {p.related.length > 0 && <>
        <h4 className={SUB}>Related</h4>
        <ul className="grid gap-3 sm:grid-cols-2" aria-label="Related members">{p.related.map(m => <li key={m.id} className="min-w-0"><PersonCard m={m} /></li>)}</ul>
      </>}
      {p.publicProfiles.length > 0 && <>
        <h4 className={SUB}>Public profiles, not on Caravan</h4>
        <ul className="grid gap-3 sm:grid-cols-2" aria-label="Public profiles">{p.publicProfiles.map(x => <li key={x.url} className="min-w-0"><PublicCard x={x} /></li>)}</ul>
      </>}
    </>
  );
}

const CONNECT_LABEL: Record<PersonHit['connection'], string> = { connected: 'Message in Caravan', incoming: 'Answer their request', pending: 'Request sent', none: 'Connect in Caravan' };

function PersonCard({ m }: { m: PersonHit }) {
  const [conn, setConn] = useState(m.connection), [open, setOpen] = useState(false);
  const line = [m.school, m.major, m.gradYear ? `’${m.gradYear.slice(-2)}` : null].filter(Boolean).join(' · ');
  return (
    <article className="glass-card grid h-full gap-2 rounded-xl2 p-4">
      <div className="flex min-w-0 items-start gap-3">
        {m.avatarUrl
          ? <img src={m.avatarUrl} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />
          : <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-[15px] font-semibold text-ink">{m.name.slice(0, 1)}</span>}
        <div className="min-w-0">
          <p className="flex items-center gap-1 font-semibold text-ink">
            <span className="truncate">{m.name}</span>
            {m.verified && <BadgeCheck size={16} className="shrink-0 text-ink-soft" aria-label="School email verified" />}
          </p>
          <p className="text-[13px] text-ink-faint">Caravan member</p>
        </div>
      </div>
      {line && <p className="text-[14px] text-ink-soft">{line}</p>}
      {m.matched.length > 0 && <p className="text-[13px] text-ink-soft">Matched: {m.matched.join(' · ')}</p>}
      {m.askMeAbout.length > 0 && <p className="text-[13px] text-ink-faint">Ask me about: {m.askMeAbout.join(', ')}</p>}
      {m.why && <p className="text-[13px] text-ink-faint">{m.why}</p>}
      <div className="mt-auto pt-1">
        {conn === 'pending'
          ? <span className="inline-flex min-h-11 items-center gap-1 text-[14px] text-ink-faint"><Check size={16} aria-hidden />Request sent</span>
          : conn === 'none'
            ? <button type="button" className="btn-primary h-11 px-4" onClick={() => setOpen(true)}><UserPlus size={16} aria-hidden />Connect</button>
            : <a href={`/people/?q=${encodeURIComponent(m.name.split(' ')[0] ?? '')}`} className="btn-tonal">{CONNECT_LABEL[conn].replace(' in Caravan', '')}</a>}
      </div>
      <ConnectSheet m={open ? ({ id: m.id, first_name: m.name.split(' ')[0] ?? null } as Member) : null} onClose={() => setOpen(false)}
        onSent={(_, connected) => { setConn(connected ? 'connected' : 'pending'); setOpen(false); }} />
    </article>
  );
}

function PublicCard({ x }: { x: PublicProfile }) {
  return (
    <article className="glass-card grid h-full gap-1 rounded-xl2 p-4">
      <p className="font-semibold text-ink">{x.name}</p>
      <p className="text-[13px] text-ink-faint">Public profile · not a Caravan member</p>
      <p className="text-[14px] text-ink-soft">{[x.title, x.department].filter(Boolean).join(' · ') || NS}</p>
      <p className="text-[14px] text-ink-soft">{x.organization}</p>
      <a href={x.url} target="_blank" rel="noopener noreferrer" className={`${LINK} text-[14px]`}>View on {x.sourceHost}<ExternalLink size={14} aria-hidden /></a>
    </article>
  );
}

/* ------------------------------------------------------------------ events */

const fmtDay = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const fmtTime = (iso: string) => new Date(iso).toLocaleString(undefined, { hour: 'numeric', minute: '2-digit' });
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const sameDay = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString();

/** An event as a map pin, when it has a place: the source's venue point, else Google's match for the venue name. */
const evPin = (x: EventHit, at: { lat: number; lng: number }): Pin =>
  ({ id: `ev-${x.id}`, kind: 'event', label: x.title, sub: [fmtDay(x.start), x.venue].filter(v => v && v !== NS).join(' · '), ...at });
const placeable = (x: EventHit) => x.online !== 'Online' && x.venue !== NS && !/^online$/i.test(x.venue);
const SPARSE = 8;

function Events({ e, id, onMoreWeb }: { e: NonNullable<SearchResponse['events']>; id: string; onMoreWeb?: () => void }) {
  const eventsRef = useListMotion();
  const reg = useRegistrations(), m = useMap();
  const [nearby, setNearby] = useState(false), [only, setOnly] = useState(false), [asked, setAsked] = useState(false);
  const [at, setAt] = useState<Record<string, { lat: number; lng: number }>>(() =>
    Object.fromEntries([...e.exact, ...e.web, ...e.related].filter(x => x.ll).map(x => [x.id, { lat: x.ll![0], lng: x.ll![1] }])));
  const shownRelated = nearby ? e.related : e.related.slice(0, 2);
  const onMap = [...e.exact, ...e.web, ...(nearby ? e.related : [])];

  // Venues without a point: Google looks up a few (cached per visit), only once the map is open.
  useEffect(() => {
    if (!m.drawer.open) return;
    let dead = false;
    const todo = onMap.filter(x => !at[x.id] && placeable(x)).slice(0, 6);
    if (!todo.length) return;
    void Promise.all(todo.map(async x => [x.id, await findVenue(x.venue, x.city, m.user)] as const)).then(found => {
      if (dead) return;
      const add = Object.fromEntries(found.filter(([, v]) => v).map(([k, v]) => [k, { lat: v!.lat, lng: v!.lng }]));
      if (Object.keys(add).length) setAt(a => ({ ...a, ...add }));
    });
    return () => { dead = true; };
  }, [m.drawer.open, nearby]); // eslint-disable-line react-hooks/exhaustive-deps

  const pins = onMap.filter(x => at[x.id]).map(x => evPin(x, at[x.id]!));
  const pinKey = pins.map(p => p.id).join('|');
  useEffect(() => { mapStore.setPins('events', pins); }, [pinKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = async (x: EventHit) => {
    const spot = at[x.id] ?? (placeable(x) ? await findVenue(x.venue, x.city, m.user) : null);
    if (!spot) return false;
    if (!at[x.id]) setAt(a => ({ ...a, [x.id]: { lat: spot.lat, lng: spot.lng } }));
    reopenMapDrawer(evPin(x, { lat: spot.lat, lng: spot.lng }));
    return true;
  };
  const exact = only ? e.exact.filter(x => at[x.id] && inView([at[x.id]!], m.bounds).length) : e.exact;
  const card = (x: EventHit, actions?: React.ReactNode) => (
    <MapRow key={x.id} id={at[x.id] ? `ev-${x.id}` : null}>
      <EventHitCard e={x} actions={<>{actions}{placeable(x) && <ShowOnMap onShow={() => show(x)} />}</>} />
    </MapRow>
  );
  const total = e.exact.length + e.web.length;
  return (
    <>
      <header className="grid gap-0.5">
        <h3 id={id} className={H}>Events</h3>
        <p className="text-[13px] text-ink-faint">{e.place ? `${e.place} · ` : ''}Eventbrite, Luma, Meetup and campus calendars · updated {fmtDate(e.checkedAt)}</p>
      </header>
      {total < SPARSE && (
        <div role="status" className="grid gap-2 rounded-2xl border border-white/15 p-3">
          <p className="text-[14px] text-ink-soft">
            {total === 0 ? 'No events found' : `Only ${total} event${total === 1 ? '' : 's'} found`}{e.place ? ` near ${e.place}` : ''}. Campus calendars go quiet during breaks.
          </p>
          <div className="flex flex-wrap gap-2">
            {e.related.length > 2 && !nearby && <button type="button" onClick={() => setNearby(true)} className="btn-secondary h-11">Include nearby areas ({e.related.length})</button>}
            {e.webTried && !e.web.length && <p className="text-[14px] text-ink-soft">Looked on the web too: nothing upcoming that matches.</p>}
            {e.webOn && !e.webTried && !e.web.length && onMoreWeb && (asked
              ? <p className="text-[14px] text-ink-soft">Looking on the web: the answer appears below.</p>
              : <button type="button" onClick={() => { setAsked(true); onMoreWeb(); }} className="btn-secondary h-11 gap-1.5"><Globe2 size={15} aria-hidden />Look on the web for more</button>)}
          </div>
        </div>
      )}
      <InViewToggle pins={pins.filter(p => e.exact.some(x => `ev-${x.id}` === p.id))} only={only} setOnly={setOnly} />
      {exact.length
        ? <ul ref={eventsRef} className="grid gap-3" aria-label="Events">{exact.map(x => card(x, <EventActions e={x} reg={reg} />))}</ul>
        : <p className="text-[15px] text-ink-soft">{only ? 'None of these events are in the part of the map you’re looking at.' : 'No events match all your filters.'}</p>}
      {e.web.length > 0 && <>
        <h4 className={SUB}>From the web</h4>
        <ul className="grid gap-3" aria-label="Events from the web">{e.web.map(x => card(x))}</ul>
      </>}
      {shownRelated.length > 0 && <>
        <h4 className={SUB}>{nearby ? 'Nearby areas' : 'Related'}</h4>
        <ul className="grid gap-3" aria-label="Related events">{shownRelated.map(x => card(x))}</ul>
      </>}
    </>
  );
}

/** "Show on map" on an event card; says so plainly when Google can't place the venue. */
function ShowOnMap({ onShow }: { onShow: () => Promise<boolean> }) {
  const [state, setState] = useState<'idle' | 'busy' | 'none'>('idle');
  return (
    <p className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={state === 'busy'} onClick={async () => { setState('busy'); setState((await onShow()) ? 'idle' : 'none'); }}
        className="btn-secondary h-11 gap-1.5">
        {state === 'busy' ? <LoaderCircle size={15} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <MapPin size={15} aria-hidden />}Show on map
      </button>
      {state === 'none' && <span role="status" className="text-[13px] text-ink-faint">Couldn’t find this venue on the map.</span>}
    </p>
  );
}


/** The site an event is listed on, as members know it. School calendars (Localist, Campus Engage, iCal) read "Campus". */
export const sourceName = (n: string) => /eventbrite/i.test(n) ? 'Eventbrite' : /luma|lu\.ma/i.test(n) ? 'Luma' : /meetup/i.test(n) ? 'Meetup'
  : /localist|campus|engage|ical|\.edu/i.test(n) ? 'Campus' : n;
const isFree = (cost: string) => /^free\b|\bfree\b/i.test(cost) && !/\$\s*[1-9]/.test(cost);
const BADGE = 'inline-flex h-6 items-center rounded-md px-2 text-[12px] font-semibold';

/** `actions`: the Events page adds I'm going / Save / Share under the details. */
/** Round date disc (Dec 19, 2026): month over day. Decorative: the When pill carries the full date for screen readers. */
function DateDisc({ iso }: { iso: string }) {
  const d = new Date(iso), ok = !Number.isNaN(d.getTime());
  return (
    <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.08] text-center leading-none text-ink">
      {ok ? <span><span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-soft">{d.toLocaleString(undefined, { month: 'short' })}</span><span className="font-display block text-[20px] font-bold tabular-nums">{d.getDate()}</span></span> : <span className="text-[12px]">?</span>}
    </span>
  );
}

/** Share an event: the phone's share menu, else copy the link (the button says Copied for 2 seconds). */
function ShareEvent({ title, url }: { title: string; url: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 2000); return () => clearTimeout(t); }, [copied]);
  const share = async () => {
    try {
      if (typeof navigator.share === 'function') { await navigator.share({ title, url }); return; }
      await navigator.clipboard.writeText(url); setCopied(true);
    } catch { /* closed the share menu, or no clipboard: nothing to do */ }
  };
  return (
    <button type="button" onClick={share} aria-label={copied ? 'Link copied' : `Share ${title}`} title={copied ? 'Link copied' : 'Share'}
      className="glass-pill grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
      {copied ? <Check size={18} aria-hidden /> : <Share2 size={18} aria-hidden />}
    </button>
  );
}

const PILL_DETAIL = 'inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1 text-[13px] leading-snug text-ink-soft';

/**
 * Event card (Dec 19, 2026, violet glass): date disc left; title (and why it was picked) in the middle; round glass
 * Register and Share buttons right; the date, place, cost, format and host as pills; the sources and Free in the darker
 * strip underneath. Where and Cost say "Not specified" when the host didn't say; Format and Host show only when given.
 */
export function EventHitCard({ e, actions }: { e: EventHit; actions?: React.ReactNode }) {
  const when = e.end === NS ? `${fmtDay(e.start)} · end time not specified` : `${fmtDay(e.start)} – ${sameDay(e.start, e.end) ? fmtTime(e.end) : fmtDay(e.end)}`;
  const web = e.id.startsWith('web:');
  const details: [string, string, React.ReactNode][] = [['When', when, <CalendarClock key="i" size={14} aria-hidden className="shrink-0" />]];
  // Where and Cost always show, "Not specified" when the host didn't say; Format and Host only when given.
  for (const [k, v, icon] of [['Where', e.venue, <MapPin key="i" size={14} aria-hidden className="shrink-0" />], ['Cost', e.cost, null], ['Format', e.online, null], ['Host', e.host, null]] as const)
    if (v && (v !== NS || k === 'Where' || k === 'Cost')) details.push([k, v, icon]);
  return (
    <article className="glass-card grid overflow-hidden rounded-[22px]">
      <div className="grid gap-2.5 p-3.5">
        <div className="flex items-start gap-3">
          <DateDisc iso={e.start} />
          <div className="min-w-0 flex-1 self-center">
            <h4 className="text-[16px] font-semibold leading-snug text-ink">{e.title}</h4>
            {e.cancelled && <p className="text-[13px] font-semibold text-ink">Cancelled</p>}
            {e.why && <p className="text-[13px] text-ink-faint">{e.why}</p>}
          </div>
          {e.url && <div className="flex shrink-0 gap-1.5">
            <a href={e.url} target="_blank" rel="noopener noreferrer" aria-label={`Register / RSVP for ${e.title} (opens the host’s page)`} title="Register / RSVP"
              className="grid h-11 w-11 place-items-center rounded-full border border-[#A78BFA] bg-[#7C3AED] text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              <ExternalLink size={18} aria-hidden />
            </a>
            <ShareEvent title={e.title} url={e.url} />
          </div>}
        </div>
        <ul aria-label="Details" className="flex flex-wrap gap-1.5">
          {details.map(([k, v, icon]) => <li key={k} className={PILL_DETAIL}>{icon}<span className="sr-only">{k}: </span><span className={k === 'When' ? 'tabular-nums' : `min-w-0 [overflow-wrap:anywhere] ${v === NS ? 'text-ink-faint' : ''}`}>{v}</span></li>)}
        </ul>
        {e.summary && <p className="line-clamp-2 text-[14px] text-ink-soft">{e.summary}</p>}
        {actions}
      </div>
      <p className="glass-card-footer flex flex-wrap items-center gap-1.5 px-3.5 py-2 text-[12px] text-ink-soft">
        {web ? <span className={`${BADGE} bg-white/[0.07]`}>Web</span>
          : [...new Set(e.sources.map(s => sourceName(s.name)))].map(s => <span key={s} className={`${BADGE} bg-white/[0.1] text-ink`}>{s}</span>)}
        {isFree(e.cost) && <span className={`${BADGE} border border-white/20 text-ink`}>Free</span>}
        {web && <span>Found on the web, checked {fmtDate(e.checkedAt)}</span>}
      </p>
    </article>
  );
}

/* ------------------------------------------------------------------ immigration */

const STARTS: Source[] = [
  { url: 'https://studyinthestates.dhs.gov/', title: 'Study in the States (DHS)', host: 'studyinthestates.dhs.gov', official: true },
  { url: 'https://www.uscis.gov/', title: 'U.S. Citizenship and Immigration Services', host: 'www.uscis.gov', official: true },
];

/** A readable name when a page has no real title (the title is its address or bare site): "Senior checklist (PDF)". */
export function pageName(s: Source): string {
  const t = s.title.trim(), bare = !t || /^https?:\/\//i.test(t) || t.replace(/^www\./, '') === s.host.replace(/^www\./, '');
  if (!bare) return t;
  try {
    const u = new URL(s.url), seg = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? '');
    const pdf = /\.pdf$/i.test(seg), words = seg.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[-_+]+/g, ' ').trim();
    if (!words) return s.host.replace(/^www\./, '');
    return `${words.charAt(0).toUpperCase()}${words.slice(1)}${pdf ? ' (PDF)' : ''}`;
  } catch { return s.host; }
}

/** Long answers read in short paragraphs: about three sentences each (keeps "U.S." and "Dr." together). */
export function paragraphs(text: string, per = 3): string[] {
  const out: string[] = [];
  for (const block of text.split(/\n{2,}/).map(b => b.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)) {
    const sents = block.match(/[^.!?]+(?:[.!?]+(?=\s+[A-Z(“"]|$)|$)|[^.!?]*(?:\b(?:U\.S|Dr|Mr|Ms|St|No|vs|e\.g|i\.e)\.)[^.!?]*[.!?]?/g)?.map(x => x.trim()).filter(Boolean) ?? [block];
    // Re-join pieces that were split after an abbreviation.
    const joined: string[] = [];
    for (const x of sents) { const prev = joined[joined.length - 1]; if (prev && /\b(?:U\.S|Dr|Mr|Ms|St|No|vs|e\.g|i\.e)\.$/.test(prev)) joined[joined.length - 1] = `${prev} ${x}`; else joined.push(x); }
    for (let i = 0; i < joined.length; i += per) out.push(joined.slice(i, i + per).join(' '));
  }
  return out;
}

function Sources({ list }: { list: Source[] }) {
  return (
    <ul className="grid gap-1">
      {list.map(s => (
        <li key={s.url}>
          <a href={s.url} target="_blank" rel="noopener noreferrer" className={`${LINK} text-[14px]`}>
            {s.official ? <Landmark size={14} aria-hidden /> : <Globe2 size={14} aria-hidden />}
            <span className="min-w-0 break-words">{pageName(s)}</span>
          </a>
          <span className="block text-[12px] text-ink-faint">{s.host}{s.official ? ' · official' : ''}</span>
        </li>
      ))}
    </ul>
  );
}

/** The closing line under every written answer, word for word (Dec 15, 2026 spec). */
export const DISCLAIMER = "(informational only, not legal or official advice). For your specific situation, talk to your school's international student office (your dso) or an immigration attorney.";
const Disclaimer = () => <p role="note" className="border-t border-white/10 pt-3 text-[13px] leading-relaxed text-ink-faint">{DISCLAIMER}</p>;

type SrcKind = 'all' | 'official' | 'other';
/**
 * "Sources & links": collapsed by default so the answer stays short. Opens into the list of pages the answer came from,
 * with a filter box (title or site) once there are a few, and Official / Other when both kinds are present.
 */
function SourcesMenu({ list, note }: { list: Source[]; note?: string }) {
  const [q, setQ] = useState(''), [kind, setKind] = useState<SrcKind>('all');
  if (!list.length) return null;
  const mixed = list.some(s => s.official) && list.some(s => !s.official);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = list.filter(s => (kind === 'all' || (kind === 'official') === s.official)
    && words.every(w => `${pageName(s)} ${s.title} ${s.host}`.toLowerCase().includes(w)));
  return (
    <details className="group rounded-2xl border border-white/10 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-3 text-[14px] font-medium text-ink hover:bg-ink/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        <span>Sources &amp; links <span className="tabular-nums text-ink-faint">({list.length})</span></span>
        <ChevronDown size={18} aria-hidden className="shrink-0 text-ink-faint transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="grid gap-2 px-3 pb-3">
        {note && <p className="text-[13px] text-ink-faint">{note}</p>}
        {list.length > 3 && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/10 px-2.5">
              <Search size={15} aria-hidden className="shrink-0 text-ink-faint" />
              <span className="sr-only">Filter sources</span>
              <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Filter by title or site" autoComplete="off"
                className="h-10 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-zinc-500 focus:outline-none sm:text-[14px]" />
            </label>
            {mixed && (
              <div role="group" aria-label="Show" className="flex gap-1">
                {(['all', 'official', 'other'] as const).map(k => (
                  <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
                    className={`h-10 rounded-full px-3 text-[13px] font-medium transition-colors duration-150 ${kind === k ? 'bg-ink text-zinc-950' : 'text-ink-soft hover:bg-ink/[0.06]'}`}>
                    {k === 'all' ? 'All' : k === 'official' ? 'Official' : 'Other'}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {shown.length ? <Sources list={shown} /> : <p className="text-[14px] text-ink-faint">No sources match “{q}”.</p>}
      </div>
    </details>
  );
}

/** Paragraphs from a section (older cached answers may still be split into short lines: they are joined). */
const Para = ({ items, strong }: { items: string[]; strong?: boolean }) => items.length
  ? <>{paragraphs(items.join(' ')).map((x, i) => <p key={i} className={`text-[15px] leading-relaxed ${strong ? 'text-ink' : 'text-ink-soft'}`}>{x}</p>)}</> : null;

function Immigration({ a, id }: { a: ImmigrationAnswer; id: string }) {
  const head = <h3 id={id} className={`${H} flex items-center gap-2`}><ShieldCheck size={18} aria-hidden />Immigration</h3>;
  if (a.status !== 'answered') {
    const msg = a.status === 'limited'
      ? 'You’ve reached today’s limit for written answers from this connection; it resets tomorrow. These official sites answer most questions, and your international student office (DSO) can answer for your case.'
      : a.status === 'sources'
      ? 'These official pages cover your question. Read them for the details, and ask your international student office (DSO) about your own case.'
      : a.status === 'off'
      ? 'Written answers aren’t available right now. These official sites are the right place to start, and your international student office (DSO) can answer for your case.'
      : 'I couldn’t confirm this from official government or university pages, so I’m not giving an answer. Please ask your international student office (DSO).';
    return <>{head}<div className="glass-card grid gap-3 rounded-xl2 p-4"><p className="text-[15px] leading-relaxed text-ink-soft">{msg}</p>
      <SourcesMenu list={a.status === 'sources' && a.sources.length ? a.sources : STARTS} /><Disclaimer /></div></>;
  }
  return (
    <>
      {head}
      <article className="glass-card grid gap-3 rounded-xl2 p-4" aria-label={a.question}>
        <Para items={[a.shortAnswer]} strong />
        <Para items={a.eligibility} />
        <Para items={a.considerations} />
        <Para items={a.university} />
        <SourcesMenu list={a.sources} note={`Official pages, checked ${new Date(a.lastVerified).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.`} />
        <Disclaimer />
      </article>
    </>
  );
}

/* ------------------------------------------------------------------ general */

function General({ a, id }: { a: GeneralAnswer; id: string }) {
  return (
    <>
      <h3 id={id} className={H}>Answer</h3>
      <article className="glass-card grid gap-3 rounded-xl2 p-4">
        {a.status === 'answered' ? <>
          {/^- /.test(a.answer)
            ? <ul className="grid list-disc gap-1.5 pl-5 text-[15px] leading-relaxed text-ink marker:text-ink-faint">{a.answer.split('\n').map(l => l.replace(/^- /, '').trim()).filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}</ul>
            : paragraphs(a.answer).map((x, i) => <p key={i} className="text-[15px] leading-relaxed text-ink">{x}</p>)}
          <SourcesMenu list={a.sources} note={`Checked ${new Date(a.checkedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.`} />
          <Disclaimer />
        </> : <p className="text-[15px] text-ink-soft">{a.status === 'limited' ? 'You’ve reached today’s limit for written answers from this connection; it resets tomorrow. You can still search events, people and the Hub.' : a.status === 'off' ? 'Written answers aren’t available right now. You can still search events, people and the Hub.' : 'I couldn’t find a reliable answer to that. Try asking it another way, or name the school or office it’s about.'}</p>}
      </article>
    </>
  );
}
