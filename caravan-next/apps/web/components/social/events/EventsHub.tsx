'use client';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Bookmark, BookmarkCheck, CalendarPlus, Check, ExternalLink, Share2, Ticket } from 'lucide-react';
import { ErrorBox, Skeleton } from '@/components/States';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { EventHitCard } from '@/components/search/UniversalResults';
import { useToast } from '@/components/shell/Toast';
import { Empty, LinkBtn, PageHeader, SearchField, useAskSearch, useDebounced } from '@/components/features/common';
import { useRegistrations } from '@/components/features/EventsPage';
import { useAsync } from '@/lib/hooks';
import { useSession } from '@/lib/auth';
import { useSaved } from '@/lib/saved';
import { listEvents, type EventHit } from '@/lib/search';
import { caravanStore, useCaravan } from '@/lib/caravanStore';
import { downloadIcs } from '@/lib/ics';
import { ActivityFeed } from './ActivityFeed';
import { FriendsGoing, WhoIsGoing, useAttendance } from './Attendance';
import { ActivityPrivacyPrompt, useNudgeActivityPrivacy } from '@/components/social/ActivityPrivacy';
import { publishResults } from '@/lib/askResults';
import { type Anchor, distanceOf, fmtDistance, getAnchor } from '@/lib/anchor';
import { useListMotion } from '@/components/motion/useListMotion';

/** Filter chips: each adds words the search Worker already understands (criteria.ts) or its online/free switches. */
export const EVENT_FILTERS = [
  { k: 'foryou', label: 'For You', q: '' },
  { k: 'weekend', label: 'This Weekend', q: 'this weekend' },
  { k: 'visa', label: 'Visa Clinics', q: 'visa immigration' },
  { k: 'career', label: 'Tech & Career', q: 'career' },
  { k: 'social', label: 'Social & Mixers', q: 'social' },
  { k: 'virtual', label: 'Virtual', q: 'online' },
] as const;
type FilterKey = (typeof EVENT_FILTERS)[number]['k'];

/** Going: real registrations when signed in (Supabase, all devices); this device only for the preview profile. */
function useGoing() {
  const session = useSession(), reg = useRegistrations(), state = useCaravan(), toast = useToast();
  const isGoing = useCallback((e: EventHit) => session ? !!reg.find(e) : state.rsvps.includes(e.id), [session, reg, state.rsvps]);
  const toggle = useCallback(async (e: EventHit) => {
    if (session) { await reg.toggle(e); return; }
    const on = await caravanStore.toggleEventRsvp(e.id);
    toast(on ? 'Marked as going on this device (preview profile). Sign in to keep it on every device.' : 'Removed from your plans.');
  }, [session, reg, toast]);
  return { isGoing, toggle };
}

/** The event pass: when and where, add to calendar, and the host's page to finish registering. No ticket is issued by Caravan. */
function EventPass({ e, onClose }: { e: EventHit | null; onClose: () => void }) {
  const toast = useToast();
  return (
    <GlassSheet open={!!e} onClose={onClose} title="Your event pass" description={e ? e.title : undefined}>
      {e && (
        <div className="grid gap-4">
          <dl className="grid gap-1 text-[14px]">
            <div className="flex gap-2"><dt className="w-16 shrink-0 text-ink-faint">When</dt><dd className="text-ink">{new Date(e.start).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</dd></div>
            <div className="flex gap-2"><dt className="w-16 shrink-0 text-ink-faint">Where</dt><dd className="text-ink">{e.venue}</dd></div>
            <div className="flex gap-2"><dt className="w-16 shrink-0 text-ink-faint">Host</dt><dd className="text-ink">{e.host}</dd></div>
          </dl>
          <p className="text-[14px] text-ink-soft">Caravan keeps your plans. The host’s page is where you register or get a ticket.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" className="btn-secondary h-11 justify-center font-medium" onClick={() => { try { downloadIcs(e); toast('Calendar file downloaded.'); } catch { toast('This event has no start time to add.'); } }}>
              <CalendarPlus size={18} aria-hidden />Add to calendar
            </button>
            {e.url
              ? <a href={e.url} target="_blank" rel="noopener noreferrer" className="btn-primary h-11 justify-center">Register with the host<ExternalLink size={16} aria-hidden /></a>
              : <p className="text-[13px] text-ink-faint">This event didn’t list a page to register on.</p>}
          </div>
        </div>
      )}
    </GlassSheet>
  );
}

/**
 * Events (Dec 16, 2026, Caravan v3): the default landing page. Real upcoming events from Caravan's event sources, real counts
 * in the pulse strip, one-tap "I'm going", an event pass (calendar file + the host's page) and the member's own plans.
 */
/** `picks` (Dec 16, 2026 audit): the folded "Picked for you" row, shown under the search box while nothing is searched. */
export function EventsHub({ picks }: { picks?: ReactNode } = {}) {
  const eventsRef = useListMotion();
  const sp = useSearchParams(), router = useRouter(), path = usePathname();
  const [typed, setTyped] = useState(sp.get('q') ?? '');
  const filter = (EVENT_FILTERS.find(f => f.k === sp.get('f'))?.k ?? 'foryou') as FilterKey;
  const free = sp.get('free') === '1', near = sp.get('near') === '1';
  const q = useDebounced(typed.trim());
  useAskSearch('events', setTyped);
  const setParams = useCallback((patch: Record<string, string>) => {
    const p = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    const s = p.toString(); router.replace(`${path}${s ? `?${s}` : ''}`, { scroll: false });
  }, [router, path]);
  useEffect(() => { if ((sp.get('q') ?? '') !== q) setParams({ q }); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const fq = EVENT_FILTERS.find(f => f.k === filter)!.q;
  const full = useMemo(() => [q, fq].filter(Boolean).join(' '), [q, fq]);
  const res = useAsync(() => listEvents(full, free), [full, free]);
  const week = useAsync(() => listEvents('this week'), []);
  const going = useGoing(), saved = useSaved(), toast = useToast(), nudge = useNudgeActivityPrivacy();
  const [pass, setPass] = useState<EventHit | null>(null);
  const session = useSession();
  const [who, setWho] = useState<EventHit | null>(null);
  const [goingVer, setGoingVer] = useState(0);
  const [limit, setLimit] = useState(12);
  useEffect(() => setLimit(12), [full, free]);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  useEffect(() => { if (!near) { setAnchor(null); return; } let live = true; void getAnchor().then(a => { if (live) setAnchor(a); }); return () => { live = false; }; }, [near]);
  // Closest first (Ask: "near me"): events with a map location by distance, the rest after them by date.
  const items = useMemo(() => {
    const ex = res.data?.exact ?? [];
    if (!near || !anchor) return ex;
    const d = new Map(ex.map(e => [e.id, distanceOf(anchor, e.ll)] as const));
    return [...ex].sort((a, b) => (d.get(a.id) ?? Infinity) - (d.get(b.id) ?? Infinity) || Date.parse(a.start) - Date.parse(b.start));
  }, [res.data, near, anchor]);
  useEffect(() => {
    publishResults({ section: 'events', loading: res.loading || (near && !anchor), count: items.length, total: items.length,
      items: items.slice(0, 5).map(e => ({ id: e.id, title: e.title, sub: [new Date(e.start).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), e.venue].filter(Boolean).join(' · '), ll: e.ll ?? null, llp: e.llp, start: e.start })) });
  }, [items, res.loading, near, anchor]);
  const goingHere = items.filter(going.isGoing);
  const attendance = useAttendance(items.slice(0, limit), !!session, goingVer);
  const weekItems = week.data?.exact ?? [];
  const weekFree = weekItems.filter(e => /free|\$0\b/i.test(e.cost)).length;
  const filtered = !!(q || filter !== 'foryou' || free || near);
  const clear = () => { setTyped(''); router.replace(path, { scroll: false }); };

  const share = async (e: EventHit) => {
    const url = e.url || location.href;
    try { if (navigator.share) { await navigator.share({ title: e.title, url }); return; } await navigator.clipboard.writeText(url); toast('Link copied.'); } catch { /* cancelled */ }
  };

  return (
    <div className="grid gap-5">
      <PageHeader title="Events" intro="Upcoming campus and city events from campus calendars, Eventbrite, Meetup and Luma." />
      <ActivityPrivacyPrompt />

      <section aria-label="This week" className="glass-card grid grid-cols-3 divide-x divide-white/[0.08] rounded-xl2 py-3">
        {[
          [week.data ? String(weekItems.length) : week.error ? '—' : '…', 'events this week'],
          [week.data ? String(weekFree) : week.error ? '—' : '…', 'free this week'],
          [String(goingHere.length), 'you’re going to'],
        ].map(([n, l]) => (
          <p key={l} className="grid justify-items-center gap-0.5 px-2 text-center">
            <span className="text-[22px] font-semibold tabular-nums tracking-display text-ink">{n}</span>
            <span className="text-[12px] text-ink-faint">{l}</span>
          </p>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid content-start gap-4">
          <SearchField value={typed} onChange={setTyped} label="Search events" placeholder="Search events, like “career fair” or “Diwali”" />
          {!filtered && picks}
          {res.loading && !res.data ? <Skeleton /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : (
            <section aria-label="Event results" className="grid gap-3">
              <p className="text-sm text-ink-soft" aria-live="polite">
                <span className="tabular-nums">{items.length}</span> upcoming event{items.length === 1 ? '' : 's'}
                {filter !== 'foryou' && ` · ${EVENT_FILTERS.find(f => f.k === filter)!.label}`}{free && ' · Free'}
                {near && anchor && ` · closest first from ${anchor.source === 'geolocation' ? 'your location' : anchor.label}`}
                {res.data?.checkedAt ? ` · collected ${new Date(res.data.checkedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}
                {filtered && <> · <button type="button" onClick={clear} className="min-h-11 font-medium text-ink underline decoration-white/30 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Clear filters</button></>}
              </p>
              {items.length ? (
                <ul ref={eventsRef} className="grid gap-3" aria-label="Events">
                  {items.slice(0, limit).map(e => {
                    const on = going.isGoing(e), isSaved = saved.has('event', e.id);
                    return (
                      <li key={e.id}>
                        {near && anchor && distanceOf(anchor, e.ll) !== null && <p className="mb-1 text-[12px] font-medium tabular-nums text-ink-soft">{fmtDistance(distanceOf(anchor, e.ll)!, e.llp)} away</p>}
                        <EventHitCard e={e} actions={
                          <div className="-mb-1 grid gap-1 border-t border-white/[0.06] pt-2">
                          <FriendsGoing a={attendance.get(e.id)} onOpen={() => setWho(e)} />
                          <div className="flex flex-wrap items-center gap-1">
                            <button type="button" aria-pressed={on} onClick={async () => { const was = on; await going.toggle(e); setGoingVer(v => v + 1); if (!was) { setPass(e); if (session) nudge('event'); } }}
                              className={on ? 'btn-secondary h-11 px-4 font-semibold' : 'btn-primary h-11 px-4'}>
                              {on ? <><Check size={16} aria-hidden />Going</> : 'I’m going'}
                            </button>
                            {on && <LinkBtn onClick={() => setPass(e)}><Ticket size={16} aria-hidden />Pass</LinkBtn>}
                            <LinkBtn pressed={isSaved} onClick={() => { const s = saved.toggle({ kind: 'event', id: e.id, title: e.title, meta: e.venue, href: `/events/?q=${encodeURIComponent(e.title)}` }); toast(s ? 'Saved.' : 'Removed from Saved.'); }}>
                              {isSaved ? <BookmarkCheck size={16} aria-hidden /> : <Bookmark size={16} aria-hidden />}{isSaved ? 'Saved' : 'Save'}
                            </LinkBtn>
                            <LinkBtn onClick={() => share(e)}><Share2 size={16} aria-hidden />Share</LinkBtn>
                          </div>
                          </div>
                        } />
                      </li>
                    );
                  })}
                </ul>
              ) : <Empty action={filtered ? <LinkBtn onClick={clear}>Clear filters</LinkBtn> : undefined}>No upcoming events match these filters.</Empty>}
              {items.length > limit && <button type="button" onClick={() => setLimit(l => l + 12)} className="btn-secondary h-11 w-full justify-center font-medium">Show more events</button>}
            </section>
          )}
        </div>
        <ActivityFeed going={goingHere} />
      </div>
      <EventPass e={pass} onClose={() => setPass(null)} />
      <WhoIsGoing e={who} a={who ? attendance.get(who.id) : undefined} youGoing={!!who && going.isGoing(who)} onClose={() => setWho(null)} />
    </div>
  );
}
