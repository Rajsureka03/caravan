'use client';
import { askPlanShareIfDue } from '@/components/social/ActivityPrivacy';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Bookmark, BookmarkCheck, Check, Share2 } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { ErrorBox, Skeleton } from '@/components/States';
import { EventHitCard } from '@/components/search/UniversalResults';
import { useToast } from '@/components/shell/Toast';
import { useShell } from '@/components/shell/Shell';
import { useAsync } from '@/lib/hooks';
import { useSession } from '@/lib/auth';
import { useSaved } from '@/lib/saved';
import { listEvents, type EventHit } from '@/lib/search';
import { insert, remove, sayError, select } from '@/lib/sb';
import { Empty, LinkBtn, PageHeader, SearchField, useDebounced } from './common';
import { SHOW_FILTER_PILLS } from '@/lib/uiFlags';

/** Date windows the search Worker understands (criteria.ts dateWindow). */
const WHEN = [['', 'Any time'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['this weekend', 'This weekend'], ['this week', 'This week'], ['this month', 'This month']] as const;

/* ---- event registration keys: the same rules as the main app's erKeys() and the event-sync function ---- */
const erNorm = (t: string) => String(t || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export function erKeys(url: string, title: string, start: string) {
  const k: string[] = [];
  try {
    const u = new URL(url), host = u.hostname.replace(/^www\./, '').toLowerCase(), path = u.pathname.replace(/\/+$/, '');
    if (/(^|\.)eventbrite\./.test(host)) { const m = path.match(/(\d{9,})$/) || path.match(/(\d{9,})/); if (m) k.push('eb:' + m[1]); }
    else if (/(^|\.)meetup\.com$/.test(host)) { const m = path.match(/\/events\/(\d+)/); if (m) k.push('mu:' + m[1]); }
    const id = u.searchParams.get('id') || u.searchParams.get('event_id');
    if (id && /^\d+$/.test(id)) k.push('cg:' + host + ':' + id);
    else if (!k.length) k.push('u:' + host + path.toLowerCase());
  } catch { /* no url */ }
  const d = start ? new Date(start) : null;
  if (title && d && !isNaN(+d)) k.push('t:' + erNorm(title).slice(0, 120) + '|' + d.toISOString().slice(0, 10));
  return k;
}
const erSource = (url: string) => /eventbrite\./.test(url) ? 'eventbrite' : /meetup\.com/.test(url) ? 'meetup' : /lu\.ma|luma\.com/.test(url) ? 'luma' : /campusgroups|campuslabs|\.edu\//.test(url) ? 'campus' : 'web';

interface Reg { event_key: string; origin: string }

/** The member's own registrations (synced from Eventbrite / campus feeds, or marked here and in the main app). */
export function useRegistrations() {
  const session = useSession(), toast = useToast(), shell = useShell();
  const [rows, setRows] = useState<Reg[]>([]);
  useEffect(() => {
    if (!session) { setRows([]); return; }
    select<Reg[]>('event_registrations?select=event_key,origin', true).then(setRows).catch(() => setRows([]));
  }, [session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const find = useCallback((e: EventHit) => { const ks = erKeys(e.url ?? '', e.title, e.start); return rows.find(r => ks.includes(r.event_key)); }, [rows]);
  const toggle = useCallback(async (e: EventHit) => {
    if (!session) { shell.openSignIn(); return; }
    const had = find(e), key = erKeys(e.url ?? '', e.title, e.start)[0];
    if (!key) return;
    if (had && had.origin !== 'manual') { toast('This registration came from your event account, so it stays.'); return; }
    if (had) {
      setRows(r => r.filter(x => x !== had));
      try { await remove(`event_registrations?event_key=eq.${encodeURIComponent(had.event_key)}&origin=eq.manual`); toast('Removed from your registrations.'); }
      catch (err) { setRows(r => [...r, had]); toast(sayError(err)); }
      return;
    }
    const row = { event_key: key, origin: 'manual' };
    setRows(r => [...r, row]);
    try {
      await insert('event_registrations', { user_id: session.user.id, event_key: key, source: erSource(e.url ?? ''), origin: 'manual',
        url: /^https:\/\//.test(e.url ?? '') ? e.url!.slice(0, 1000) : null, title: e.title.slice(0, 300), starts_at: e.start }, 'user_id,event_key');
      toast('Marked as going. It shows on all your devices.');
      void askPlanShareIfDue(); // first sign-up: who may see your plans (once)
    } catch (err) { setRows(r => r.filter(x => x !== row)); toast(sayError(err)); }
  }, [session, find, toast, shell]);
  return { find, toggle };
}

/** I'm going · Save · Share, under each event. */
export function EventActions({ e, reg }: { e: EventHit; reg: ReturnType<typeof useRegistrations> }) {
  const saved = useSaved(), toast = useToast();
  const going = !!reg.find(e), isSaved = saved.has('event', e.id);
  const share = async () => {
    const url = e.url || location.href;
    try { if (navigator.share) { await navigator.share({ title: e.title, url }); return; } await navigator.clipboard.writeText(url); toast('Link copied.'); }
    catch { /* cancelled */ }
  };
  return (
    <div className="-mb-1 flex flex-wrap gap-1 border-t border-white/[0.06] pt-2">
      <LinkBtn onClick={() => reg.toggle(e)} pressed={going}>{going && <Check size={16} aria-hidden />}{going ? 'Going' : 'I’m going'}</LinkBtn>
      <LinkBtn pressed={isSaved} onClick={() => { const on = saved.toggle({ kind: 'event', id: e.id, title: e.title, meta: e.venue, href: `/events/?q=${encodeURIComponent(e.title)}` }); toast(on ? 'Saved.' : 'Removed from Saved.'); }}>
        {isSaved ? <BookmarkCheck size={16} aria-hidden /> : <Bookmark size={16} aria-hidden />}{isSaved ? 'Saved' : 'Save'}
      </LinkBtn>
      <LinkBtn onClick={share}><Share2 size={16} aria-hidden />Share</LinkBtn>
    </div>
  );
}

/**
 * Events (Dec 14, 2026 migration): every upcoming event from Caravan's event sources (campus calendars, Eventbrite, Meetup,
 * Luma), near the member's school when signed in. Filters live in the URL so links, Back and Forward keep them.
 * Missing details read "Not specified"; nothing is filled in.
 */
/** `initialQuery`: the words of a workspace prompt (Dec 15, 2026), used in place of the address's ?q=. */
export function EventsPage({ initialQuery, bare = false }: { initialQuery?: string; /** no search field of its own: the workspace's one search box asks (Dec 15, 2026) */ bare?: boolean } = {}) {
  const sp = useSearchParams(), router = useRouter(), path = usePathname();
  const [typed, setTyped] = useState(initialQuery ?? sp.get('q') ?? '');
  const when = WHEN.some(w => w[0] === sp.get('when')) ? sp.get('when')! : '', free = sp.get('free') === '1', online = sp.get('online') === '1';
  const q = useDebounced(typed.trim());
  const setParam = useCallback((k: string, v: string) => {
    const p = new URLSearchParams(window.location.search); if (v) p.set(k, v); else p.delete(k);
    const s = p.toString(); router.replace(`${path}${s ? `?${s}` : ''}`, { scroll: false });
  }, [router, path]);
  useEffect(() => { if ((sp.get('q') ?? '') !== q) setParam('q', q); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const full = useMemo(() => [q, when, online ? 'online' : ''].filter(Boolean).join(' '), [q, when, online]);
  const res = useAsync(() => listEvents(full, free), [full, free]);
  const reg = useRegistrations();
  const [limit, setLimit] = useState(12);
  useEffect(() => setLimit(12), [full, free]);
  const items = res.data?.exact ?? [];
  const filtered = !!(q || when || free || online);
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-4">
      {!bare && <PageHeader title="Events" intro="Upcoming events from campus calendars, Eventbrite, Meetup and Luma. Details come from each event’s own page." />}
      <div className="grid gap-3">
        {!bare && <SearchField value={typed} onChange={setTyped} label="Search events" placeholder="Search events, like “career fair” or “Diwali”" />}
        {/* Under the page's own search bar the pills follow SHOW_FILTER_PILLS; inside an Ask answer (bare) they stay. */}
        {(bare || SHOW_FILTER_PILLS) && <>
          <div role="group" aria-label="When" className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {WHEN.map(([k, l]) => <Chip key={l} on={when === k} onClick={() => setParam('when', when === k ? '' : k)}>{l}</Chip>)}
          </div>
          <div role="group" aria-label="Cost and format" className="flex flex-wrap items-center gap-2">
            <Chip on={free} onClick={() => setParam('free', free ? '' : '1')}>Free</Chip>
            <Chip on={online} onClick={() => setParam('online', online ? '' : '1')}>Online</Chip>
            {filtered && <LinkBtn onClick={() => { setTyped(''); router.replace(path, { scroll: false }); }}>Clear filters</LinkBtn>}
          </div>
        </>}
      </div>
      {res.loading && !res.data ? <Skeleton /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : (
        <section aria-label="Event results" className="grid gap-3">
          <p className="text-sm text-ink-soft" aria-live="polite">
            <span className="tabular-nums">{items.length}</span> upcoming event{items.length === 1 ? '' : 's'}
            {res.data?.filters.length ? ` · ${res.data.filters.join(' · ')}` : ''}
            {res.data?.checkedAt ? ` · collected ${new Date(res.data.checkedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}
          </p>
          {items.length ? (
            <ul className="grid gap-3" aria-label="Events">
              {items.slice(0, limit).map(e => <li key={e.id}><EventHitCard e={e} actions={<EventActions e={e} reg={reg} />} /></li>)}
            </ul>
          ) : <Empty action={filtered ? <LinkBtn onClick={() => { setTyped(''); router.replace(path, { scroll: false }); }}>Clear filters</LinkBtn> : undefined}>No upcoming events match these filters.</Empty>}
          {items.length > limit && <button type="button" onClick={() => setLimit(l => l + 12)} className="btn-secondary h-11 w-full justify-center font-medium">Show more events</button>}
        </section>
      )}
    </div>
  );
}
