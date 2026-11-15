/**
 * Caravan student connection card + Connect popup: React 18 + Tailwind 3 reference (Nov 10, 2026).
 * The live prototype implements the same flow in plain JS: caravan-connect-dialog.js (popup + saved preference),
 * the card templates in index.html, and the meetup gates in caravan-meetup.js / caravan-chat.js.
 *
 * Flow: Connect -> popup with "Allow future in-person meetup requests" (checkbox, OFF by default) -> Connect / Cancel.
 *       The choice is stored on the connection as { allowMeetups: boolean } (false unless turned on).
 *       The card then reads "✓ Connected" either way: no badge or label for declined meetups.
 * Names render without a verified checkmark: the name row holds only the name, so nothing is left to pad.
 *
 * Contrast (WCAG AA, >= 4.5:1), light / dark:
 *   card text  slate-800 on white 14.6:1  /  gray-200 on gray-900 14.3:1
 *   muted text stone-600 on white  7.6:1  /  gray-400 on gray-900  7.0:1
 *   Connect    white on orange-700 5.2:1   /  gray-950 on orange-500 7.2:1
 *   Connected  orange-800 on orange-50 6.9:1 / orange-200 on orange-500/15 over gray-900 10.7:1
 *
 * <StudentCard student={...} connection={state.connections[student.id]} onConnect={(id, allowMeetups) => ...} onMessage={...} />
 */
import { useEffect, useId, useReducer, useRef, useState, type KeyboardEvent } from 'react';

export interface Student { id: string; name: string; school: string; type: 'incoming' | 'current'; gradYear: string; country?: string; major?: string }
export type ConnectionStatus = 'none' | 'pending' | 'incoming' | 'connected';
export interface Connection { status: ConnectionStatus; allowMeetups: boolean }

const first = (n: string) => n.split(' ')[0] || n;
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');
const NO_CONNECTION: Connection = { status: 'none', allowMeetups: false };

/* ---------- prototype state handler: connections keyed by student id ---------- */
export type ConnectionsState = Record<string, Connection>;
export type ConnectionsAction =
  | { type: 'connect'; id: string; allowMeetups: boolean; accepted: boolean }   // accepted: sample profiles / accepting their request
  | { type: 'accepted'; id: string }                                            // the other student accepted your request
  | { type: 'setAllowMeetups'; id: string; allowMeetups: boolean };

export function connectionsReducer(state: ConnectionsState, a: ConnectionsAction): ConnectionsState {
  const cur = state[a.id] ?? NO_CONNECTION;
  switch (a.type) {
    case 'connect': return { ...state, [a.id]: { status: a.accepted ? 'connected' : 'pending', allowMeetups: a.allowMeetups === true } };
    case 'accepted': return { ...state, [a.id]: { ...cur, status: 'connected' } };
    case 'setAllowMeetups': return { ...state, [a.id]: { ...cur, allowMeetups: a.allowMeetups === true } };
  }
}
export const useConnections = (initial: ConnectionsState = {}) => useReducer(connectionsReducer, initial);
/** Meetup gate: plans from this connection only show as invitations when the student allowed them. */
export const meetupsAllowed = (c?: Connection) => !!c && c.status === 'connected' && c.allowMeetups;

/* ---------- Connect popup ---------- */
export function ConnectDialog({ student, incoming, onConfirm, onCancel }: {
  student: Student; incoming?: boolean; onConfirm: (allowMeetups: boolean) => void; onCancel: () => void;
}) {
  const [allowMeetups, setAllowMeetups] = useState(false);   // OFF by default
  const box = useRef<HTMLDivElement>(null), go = useRef<HTMLButtonElement>(null), back = useRef<Element | null>(null);
  const ids = { t: useId(), s: useId(), cb: useId(), h: useId() };
  const nm = first(student.name);

  useEffect(() => {
    back.current = document.activeElement; go.current?.focus();
    return () => { (back.current as HTMLElement | null)?.focus?.(); };
  }, []);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); onCancel(); return; }
    if (e.key !== 'Tab' || !box.current) return;
    const fs = [...box.current.querySelectorAll<HTMLElement>('input,button')];
    if (e.shiftKey && document.activeElement === fs[0]) { e.preventDefault(); fs[fs.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === fs[fs.length - 1]) { e.preventDefault(); fs[0].focus(); }
  };

  return (
    <div className="fixed inset-0 z-50" onKeyDown={onKey}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm motion-safe:animate-[fadeIn_.18s_ease-out]" aria-hidden="true" onClick={onCancel} />
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={ids.t} aria-describedby={ids.s}
        className="absolute inset-x-0 bottom-0 rounded-t-[20px] border border-stone-200 bg-white p-[22px] pb-[calc(22px+env(safe-area-inset-bottom))] text-slate-800 shadow-2xl
                   sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[420px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[20px] sm:pb-[22px]
                   dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
        <h2 id={ids.t} className="m-0 font-serif text-[21px] font-semibold leading-tight dark:text-white">
          {incoming ? `Accept ${nm}’s request?` : `Connect with ${student.name}?`}
        </h2>
        <p id={ids.s} className="mt-1.5 text-sm leading-normal text-stone-600 dark:text-gray-400">
          {incoming ? 'You’ll be connected' : `${nm} will see your request`} and you can message each other at {student.school}.
        </p>
        <label htmlFor={ids.cb} className="mt-4 flex cursor-pointer items-start gap-3 rounded-[14px] border border-stone-300 px-3.5 py-3 dark:border-gray-700">
          <input id={ids.cb} type="checkbox" checked={allowMeetups} onChange={(e) => setAllowMeetups(e.target.checked)} aria-describedby={ids.h}
            className="mt-px h-5 w-5 flex-none cursor-pointer accent-[var(--accent,#C2410C)] dark:accent-orange-500" />
          <span>
            <b className="block text-[14.5px] font-semibold">Allow future in-person meetup requests</b>
            <span id={ids.h} className="mt-0.5 block text-[13px] leading-snug text-stone-600 dark:text-gray-400">
              Leave this off and {nm} can still message you, but meetup invitations from {nm} won’t come through. {nm} isn’t told.
            </span>
          </span>
        </label>
        <div className="mt-[18px] flex gap-2.5">
          <button type="button" onClick={onCancel}
            className="min-h-[46px] flex-1 rounded-xl border border-stone-300 bg-transparent font-semibold dark:border-gray-600">Cancel</button>
          <button ref={go} type="button" onClick={() => onConfirm(allowMeetups)}
            className="min-h-[46px] flex-1 rounded-xl bg-[var(--accent,#C2410C)] font-semibold text-white dark:bg-orange-500 dark:text-gray-950">
            {incoming ? 'Accept' : 'Connect'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- card ---------- */
export function StudentCard({ student, connection = NO_CONNECTION, onConnect, onMessage, className }: {
  student: Student; connection?: Connection;
  onConnect: (id: string, allowMeetups: boolean) => void | Promise<void>;
  onMessage: (id: string) => void; className?: string;   // className: custom card colours from the theme
}) {
  const [asking, setAsking] = useState(false);
  const [err, setErr] = useState('');
  const initials = student.name.split(' ').map((w) => w[0]).join('').slice(0, 2);
  const done = connection.status === 'connected' || connection.status === 'pending';

  const confirm = async (allowMeetups: boolean) => {
    setAsking(false); setErr('');
    try { await onConnect(student.id, allowMeetups); }
    catch (e) { setErr(e instanceof Error ? e.message : 'The request didn’t go through. Try again.'); }
  };

  return (
    <article className={cx('relative flex flex-col gap-3.5 rounded-2xl border border-stone-200 bg-white p-5 text-slate-800 shadow-sm dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200', className)}>
      <div className="flex items-center gap-3.5">
        <span aria-hidden="true" className="grid h-11 w-11 flex-none place-items-center rounded-full bg-amber-200 font-serif text-base font-bold text-slate-800">{initials}</span>
        <div className="flex min-w-0 flex-col gap-0.5">
          {/* name only: no verified checkmark, so there is no icon gap to collapse */}
          <h3 className="m-0 truncate font-serif text-lg font-semibold">{student.name}</h3>
          <span className="text-[13px] text-stone-600 dark:text-gray-400">{student.school}</span>
        </div>
      </div>
      <span className="self-start rounded-md bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700 dark:bg-gray-800 dark:text-gray-300">
        {student.type === 'current' ? 'Current student' : 'Incoming student'} · Class of {student.gradYear}
      </span>
      <div className="mt-auto flex gap-2">
        {done ? (
          <span role="status" className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-orange-50 text-sm font-semibold text-orange-800 dark:bg-orange-500/15 dark:text-orange-200">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
            {connection.status === 'connected' ? 'Connected' : 'Request sent'}
          </span>
        ) : (
          <button type="button" onClick={() => setAsking(true)}
            className="min-h-[44px] flex-1 rounded-[10px] bg-[var(--accent,#C2410C)] px-3 text-sm font-semibold text-white dark:bg-orange-500 dark:text-gray-950">
            {connection.status === 'incoming' ? 'Accept' : 'Connect'}
          </button>
        )}
        <button type="button" onClick={() => onMessage(student.id)} aria-label={`Message ${student.name}`}
          className="min-h-[44px] flex-1 rounded-[10px] border border-[var(--accent,#C2410C)] bg-white px-3 text-sm font-semibold text-[var(--accent,#C2410C)] dark:border-orange-400 dark:bg-transparent dark:text-orange-300">
          Message
        </button>
      </div>
      {err && <p role="alert" className="m-0 text-[13px] leading-snug text-red-800 dark:text-red-300">{err}</p>}
      {asking && <ConnectDialog student={student} incoming={connection.status === 'incoming'} onConfirm={confirm} onCancel={() => setAsking(false)} />}
    </article>
  );
}

/* ---------- example wiring ---------- */
export function StudentGrid({ students, send }: { students: Student[]; send?: (id: string, allowMeetups: boolean) => Promise<'pending' | 'connected'> }) {
  const [connections, dispatch] = useConnections();
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
      {students.map((s) => (
        <StudentCard key={s.id} student={s} connection={connections[s.id]} onMessage={() => {}}
          onConnect={async (id, allowMeetups) => {
            const r = send ? await send(id, allowMeetups) : 'connected';   // no backend: sample profiles accept at once
            dispatch({ type: 'connect', id, allowMeetups, accepted: r === 'connected' });
          }} />
      ))}
    </div>
  );
}
