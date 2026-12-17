'use client';
import { useEffect, useMemo, useState } from 'react';
import { Users } from 'lucide-react';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { erKeys } from '@/components/features/EventsPage';
import { missingFn, rpc } from '@/lib/sb';
import type { EventHit } from '@/lib/search';

/**
 * Who's going (Dec 17, 2026): "Friends going" on each event card and a "Who's going" sheet with other attendees.
 * Data comes straight from Supabase as the signed-in member (`event_attendance`, supabase-migrations/20261217_event_attendance.sql):
 * friends = your connections (both directions), others = members who chose "Show me in the community", everyone else only
 * counts toward the total. Blocked people never appear. Before that function is installed, `friends_going` (already live)
 * still fills the friends part; the total and other attendees then read as not available.
 */
export interface Attendee { id?: string; first_name: string; last_initial: string; avatar_url: string | null }
export interface Attendance { total: number | null; friends: Attendee[]; others: Attendee[] }
type Row = { event_id: string; total: number; friends: Attendee[] | null; others: Attendee[] | null };
type FgRow = { event_key: string; user_id: string; first_name: string; last_initial: string };

const nameOf = (a: Attendee) => `${a.first_name}${a.last_initial ? ` ${a.last_initial}.` : ''}`;

/** Loads attendance for up to 60 events (the page shows 12 at a time). Returns a map of event id → attendance. */
export async function loadAttendance(events: EventHit[]): Promise<Map<string, Attendance>> {
  const list = events.slice(0, 60).map(e => ({ id: e.id, keys: erKeys(e.url ?? '', e.title, e.start).slice(0, 8) })).filter(x => x.keys.length);
  const out = new Map<string, Attendance>();
  if (!list.length) return out;
  try {
    const rows = await rpc<Row[] | null>('event_attendance', { p_events: list });
    for (const r of rows ?? []) out.set(r.event_id, { total: r.total, friends: r.friends ?? [], others: r.others ?? [] });
    return out;
  } catch (e) {
    if (!missingFn(e)) throw e;
  }
  // Fallback until the new function is installed: friends only, no totals.
  const byKey = new Map<string, string>();
  for (const x of list) for (const k of x.keys) if (!byKey.has(k)) byKey.set(k, x.id);
  const rows = await rpc<FgRow[] | null>('friends_going', { p_keys: [...byKey.keys()] });
  for (const r of rows ?? []) {
    const id = byKey.get(r.event_key); if (!id) continue;
    const a = out.get(id) ?? { total: null, friends: [], others: [] };
    if (!a.friends.some(f => f.id === r.user_id)) a.friends.push({ id: r.user_id, first_name: r.first_name, last_initial: r.last_initial, avatar_url: null });
    out.set(id, a);
  }
  return out;
}

/** Attendance for the events on screen, signed-in members only. `version` reloads it (e.g. after "I'm going"). */
export function useAttendance(events: EventHit[], signedIn: boolean, version: unknown) {
  const [map, setMap] = useState<Map<string, Attendance>>(new Map());
  const ids = events.map(e => e.id).join('|');
  useEffect(() => {
    if (!signedIn || !events.length) { setMap(new Map()); return; }
    let live = true;
    loadAttendance(events).then(m => { if (live) setMap(m); }, () => { if (live) setMap(new Map()); });
    return () => { live = false; };
  }, [ids, signedIn, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return map;
}

export function Avatar({ a, size = 24 }: { a: Attendee; size?: number }) {
  const photo = a.avatar_url && /^https:\/\//.test(a.avatar_url) ? a.avatar_url : null;
  return (
    <span aria-hidden className="inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-white/[0.18] bg-white/[0.12] font-semibold text-ink"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}>
      {photo ? <img src={photo} alt="" className="h-full w-full object-cover" loading="lazy" /> : (a.first_name[0] ?? '?').toUpperCase()}
    </span>
  );
}

/** Up to three faces, then "+N" for the rest (Dec 17, 2026). */
export function Faces({ list, size = 24 }: { list: Attendee[]; size?: number }) {
  const more = list.length - 3;
  return (
    <span aria-hidden className="flex shrink-0 -space-x-1.5">
      {list.slice(0, 3).map((f, i) => <Avatar key={f.id ?? i} a={f} size={size} />)}
      {more > 0 && <span className="inline-grid shrink-0 place-items-center rounded-full border border-white/[0.18] bg-zinc-800 px-1 font-semibold tabular-nums text-ink"
        style={{ minWidth: size, height: size, fontSize: Math.round(size * 0.42) }}>+{more}</span>}
    </span>
  );
}

/** "Priya and Sam are going" / "Priya, Sam and 3 other friends are going". */
export function friendsLine(fr: Attendee[]) {
  const n = fr.map(f => f.first_name);
  if (n.length === 1) return `${n[0]} is going`;
  if (n.length === 2) return `${n[0]} and ${n[1]} are going`;
  if (n.length === 3) return `${n[0]}, ${n[1]} and ${n[2]} are going`;
  return `${n[0]}, ${n[1]} and ${n.length - 2} other friends are going`;
}

/** The strip on an event card: friends' faces and names, or the headcount, plus a "Who's going" button. */
export function FriendsGoing({ a, onOpen }: { a: Attendance | undefined; onOpen: () => void }) {
  if (!a || (!a.friends.length && !a.total)) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {a.friends.length > 0 ? (
        <p className="flex min-w-0 items-center gap-2 text-[14px] text-ink" aria-label={`Friends going: ${friendsLine(a.friends)}`}>
          <Faces list={a.friends} />
          <span className="min-w-0 font-medium">{friendsLine(a.friends)}</span>
        </p>
      ) : (
        a.others.length > 0 ? (
          <p className="flex min-w-0 items-center gap-2 text-[14px] text-ink" aria-label={`Your network: ${a.others.length} going`}>
            <Faces list={a.others} /><span className="min-w-0 font-medium">{a.others.length} {a.others.length === 1 ? 'person' : 'people'} in your network {a.others.length === 1 ? 'is' : 'are'} going</span>
          </p>
        ) : <p className="flex items-center gap-1.5 text-[14px] text-ink-soft"><Users size={16} aria-hidden /><span className="tabular-nums">{a.total}</span> going on Caravan</p>
      )}
      <button type="button" onClick={onOpen}
        className="min-h-11 text-[14px] font-medium text-ink underline decoration-white/30 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
        Who’s going
      </button>
    </div>
  );
}

function People({ list, label }: { list: Attendee[]; label: string }) {
  return (
    <ul className="grid gap-2" aria-label={label}>
      {list.map((p, i) => (
        <li key={p.id ?? `${p.first_name}-${i}`} className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.06] px-3 py-2">
          <Avatar a={p} size={32} /><span className="text-[15px] text-ink">{nameOf(p)}</span>
        </li>
      ))}
    </ul>
  );
}

/** "Who's going": friends first, then other attendees who list themselves, then how many keep their plans private. */
export function WhoIsGoing({ e, a, youGoing, onClose }: { e: EventHit | null; a: Attendance | undefined; youGoing: boolean; onClose: () => void }) {
  const friends = a?.friends ?? [], others = a?.others ?? [], total = a?.total ?? null;
  const hidden = useMemo(() => total === null ? 0 : Math.max(0, total - friends.length - others.length - (youGoing ? 1 : 0)), [total, friends.length, others.length, youGoing]);
  return (
    <GlassSheet open={!!e} onClose={onClose} title="Who’s going" description={e?.title}>
      {e && (
        <div className="grid gap-5">
          <p className="text-[14px] text-ink-soft">
            {total === null ? 'Headcount isn’t available yet.' : total === 0 ? 'No one on Caravan has said they’re going yet.'
              : <><span className="font-semibold tabular-nums text-ink">{total}</span> going on Caravan{youGoing ? ', including you' : ''}.</>}
          </p>
          <section aria-labelledby="wg-friends" className="grid gap-2">
            <h3 id="wg-friends" className="text-[15px] font-semibold text-ink">Friends going{friends.length ? <span className="tabular-nums text-ink-faint"> · {friends.length}</span> : null}</h3>
            {friends.length ? <People list={friends} label="Friends going" />
              : <p className="text-[14px] text-ink-faint">None of your connections are going yet.</p>}
          </section>
          <section aria-labelledby="wg-others" className="grid gap-2">
            <h3 id="wg-others" className="text-[15px] font-semibold text-ink">In your wider network{others.length ? <span className="tabular-nums text-ink-faint"> · {others.length}</span> : null}</h3>
            {total === null ? <p className="text-[14px] text-ink-faint">Your wider network isn’t available yet.</p>
              : others.length ? <People list={others} label="In your wider network" />
              : hidden ? null : <p className="text-[14px] text-ink-faint">No one else in your network has shared that they’re going.</p>}
            {hidden > 0 && <p className="text-[13px] text-ink-faint"><span className="tabular-nums">{hidden}</span> more {hidden === 1 ? 'person keeps their' : 'people keep their'} plans private.</p>}
          </section>
          <p className="text-[12px] text-ink-faint">Names appear only for people who chose to share their plans with you. Blocked and hidden people never appear.</p>
        </div>
      )}
    </GlassSheet>
  );
}
