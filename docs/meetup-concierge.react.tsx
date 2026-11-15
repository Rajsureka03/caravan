/**
 * Caravan Meetup Concierge card: React 18 + Tailwind 3 reference (Nov 10, 2026).
 * The live prototype implements the same flow in caravan-meetup.js (plain JS). Accent: CSS variable --accent.
 *
 * Flow: one-time card after a new connection -> what you bring each other + icebreaker -> suggested spot or event
 *       (Change: every spot, this week's events, or your own place) -> time -> one tap "Propose meetup" -> sent:
 *       Add to calendar / Open chat. Esc or "Not now" closes; it doesn't come back for this pair.
 *
 * <MeetupConcierge me={...} friend={...} suggestions={...} onRequestLocation={...} onPropose={...} onDismiss={...} onOpenChat={...} />
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';

export interface Student { id: string; name: string; school?: string; major?: string; type?: 'incoming' | 'current' | 'prospective' | 'advisor' | string; degree?: string; gradYear?: string; country?: string; orgs?: string[] }
export interface Venue { id: string; name: string; kind: 'cafe' | 'study' | 'outdoor' | 'student_center' | 'dining' | 'other'; school: string; note?: string; metresFromYou?: number | null; metresFair?: number | null }
export interface CampusEvent { id?: string; title: string; start: string; end?: string; venue: string; url?: string; free?: boolean }
export interface Suggestions { basis: 'midpoint' | 'you' | 'campus' | 'away'; venues: Venue[]; events: CampusEvent[]; loading?: boolean }
export interface Plan { kind: 'spot' | 'event' | 'custom'; place: string; area?: string; title?: string; when: string | null; end?: string | null; url?: string }
type Pick = { kind: 'spot'; venue: Venue } | { kind: 'event'; event: CampusEvent } | { kind: 'custom' };

const TYPE: Record<string, string> = { incoming: 'Incoming', current: 'Current student', prospective: 'Prospective', advisor: 'Advisor' };
const KIND: Record<Venue['kind'], string> = { cafe: 'Cafe', study: 'Study spot', outdoor: 'Outdoors', student_center: 'Student center', dining: 'Dining', other: 'Spot' };
const norm = (v?: string) => (v ?? '').replace(/[’‘]/g, "'").trim().toLowerCase();
const first = (n: string) => n.split(' ')[0] || n;
const walk = (m?: number | null) => (m == null ? '' : m > 3600 ? `${(m / 1609).toFixed(1)} mi away` : `~${Math.max(1, Math.round(m / 80))} min walk`);
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Time to decide in chat');
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

/** What two students bring each other (shareable profile fields only, never ethnicity), plus icebreakers. */
export function bridge(a: Student, b: Student) {
  const chips: string[] = [], ice: string[] = [], fb = first(b.name);
  if (a.major && b.major && norm(a.major) !== norm(b.major)) { chips.push(`${a.major} × ${b.major}`); ice.push(`Ask ${fb} what pulled them into ${b.major}, and share the one ${a.major} class you’d recommend to anyone.`); }
  if (a.type && b.type && a.type !== b.type) {
    chips.push(`${TYPE[a.type] ?? a.type} × ${TYPE[b.type] ?? b.type}`);
    if (a.type === 'incoming' && b.type === 'current') ice.push(`Ask ${fb}: what do you wish you’d known in your first month?`);
    if (a.type === 'current' && b.type === 'incoming') ice.push(`Tell ${fb} the one thing you wish you’d known your first month.`);
  }
  if (a.school && b.school && norm(a.school) !== norm(b.school)) { chips.push(`${a.school} × ${b.school}`); ice.push('Trade your favourite hidden spot on each campus.'); }
  if (a.country && b.country && norm(a.country) !== norm(b.country)) { chips.push(`${a.country} × ${b.country}`); ice.push('Swap the snack you miss most from home.'); }
  const org = (b.orgs ?? []).find((o) => !(a.orgs ?? []).some((x) => norm(x) === norm(o)));
  if (org) { chips.push(`${fb} is in ${org}`); ice.push(`Ask ${fb} what a normal week in ${org} looks like.`); }
  if (!ice.length) ice.push(`Ask ${fb} about the best thing they’ve done on campus this month.`);
  return { chips: chips.slice(0, 3).length ? chips.slice(0, 3) : ['Same path, different stories'], ice };
}

function slots() {
  const at = (days: number, h: number, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const out: { label: string; at: string | null }[] = [];
  if (new Date().getHours() < 14) out.push({ label: 'Today, 4 PM', at: at(0, 16) });
  out.push({ label: 'Tomorrow, 12:30 PM', at: at(1, 12, 30) });
  const later = at(2, 17); out.push({ label: `${new Date(later).toLocaleDateString([], { weekday: 'short' })}, 5 PM`, at: later });
  out.push({ label: 'Decide in chat', at: null });
  return out;
}

export function icsFor(plan: Plan, withName: string): string | null {
  if (!plan.when) return null;
  const s = new Date(plan.when), e = plan.end ? new Date(plan.end) : new Date(s.getTime() + 45 * 60e3);
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (t: string) => t.replace(/([,;\\])/g, '\\$1');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Caravan//Meetup//EN', 'BEGIN:VEVENT', `UID:${f(s)}-${Math.random().toString(36).slice(2)}@caravan`, `DTSTAMP:${f(new Date())}`,
    `DTSTART:${f(s)}`, `DTEND:${f(e)}`, `SUMMARY:${esc(plan.kind === 'event' ? plan.title ?? 'Event' : `Meet ${withName}`)}`, `LOCATION:${esc(plan.place)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

export function MeetupConcierge({ me, friend, suggestions, isSample, onRequestLocation, onPropose, onDismiss, onOpenChat }: {
  me: Student; friend: Student; suggestions: Suggestions; isSample?: boolean;
  onRequestLocation: () => Promise<void>; onPropose: (plan: Plan) => Promise<void>; onDismiss: () => void; onOpenChat: () => void;
}) {
  const br = useMemo(() => bridge(me, friend), [me, friend]);
  const times = useMemo(slots, []);
  const [ice, setIce] = useState(0);
  const [mode, setMode] = useState<'suggest' | 'change' | 'sent'>('suggest');
  const [pick, setPick] = useState<Pick | null>(null);
  const [slot, setSlot] = useState(0);
  const [custom, setCustom] = useState('');
  const [q, setQ] = useState('');
  const [loc, setLoc] = useState<'idle' | 'asking' | 'denied' | 'ok'>('idle');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState<Plan | null>(null);
  const panel = useRef<HTMLDivElement>(null), opener = useRef<HTMLElement | null>(null);
  const fn = first(friend.name);

  useEffect(() => { opener.current = document.activeElement as HTMLElement; panel.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus(); return () => opener.current?.focus?.(); }, []);
  useEffect(() => { panel.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus(); }, [mode]);

  const current: Pick = pick ?? (suggestions.venues[0] ? { kind: 'spot', venue: suggestions.venues[0] } : suggestions.events[0] ? { kind: 'event', event: suggestions.events[0] } : { kind: 'custom' });
  const planOf = (p: Pick): Plan => p.kind === 'event'
    ? { kind: 'event', place: p.event.venue, title: p.event.title, when: p.event.start, end: p.event.end ?? null, url: p.event.url }
    : p.kind === 'spot' ? { kind: 'spot', place: p.venue.name, area: p.venue.school, when: times[slot].at } : { kind: 'custom', place: custom.trim(), when: times[slot].at };

  const why = (v: Venue) => suggestions.basis === 'midpoint' ? `Halfway between you · ${walk(v.metresFair)} each` : suggestions.basis === 'you' ? `${walk(v.metresFromYou)} from you`
    : suggestions.basis === 'away' ? 'For when you’re both on campus' : 'Central on campus';

  async function locate() { setLoc('asking'); try { await onRequestLocation(); setLoc('ok'); setPick(null); } catch { setLoc('denied'); } }
  async function propose() {
    const plan = planOf(current);
    if (plan.kind === 'custom' && !plan.place) { setErr('Type where you’d like to meet.'); return; }
    setBusy(true); setErr('');
    try { await onPropose(plan); setSent(plan); setMode('sent'); } catch (e) { setErr(e instanceof Error ? e.message : 'That didn’t send. Try again.'); } finally { setBusy(false); }
  }
  function saveIcs(plan: Plan) {
    const text = icsFor(plan, friend.name); if (!text) return;
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'text/calendar' })), download: 'caravan-meetup.ics' });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); onDismiss(); return; }
    if (e.key !== 'Tab' || !panel.current) return;
    const f = [...panel.current.querySelectorAll<HTMLElement>('button:not([disabled]),input,a[href]')];
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1)?.focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0]?.focus(); }
  }

  const btnGhost = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-gray-700 px-4 text-sm font-semibold transition hover:bg-gray-800 active:scale-[.97]';
  const btnGo = 'inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[color:var(--accent)] px-4 text-[15px] font-bold text-[#07090E] transition hover:shadow-[0_10px_24px_-12px_var(--accent)] active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50';
  const q2 = q.trim().toLowerCase();

  return (
    <div className="fixed inset-0 z-50" onKeyDown={onKeyDown}>
      <div className="absolute inset-0 bg-[#07090E]/50 backdrop-blur-sm motion-safe:animate-[fade_.2s_ease-out]" onClick={onDismiss} aria-hidden />
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="mt-h" aria-describedby="mt-d"
        className="absolute inset-x-0 bottom-0 max-h-[92vh] overflow-y-auto rounded-t-3xl border border-gray-700 bg-gray-900 p-6 text-gray-100 shadow-2xl motion-safe:animate-[sheet_.32s_cubic-bezier(.2,1.1,.4,1)] sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[480px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
        <div className="text-center">
          <div aria-hidden className="mb-3 flex items-center justify-center gap-1.5 text-[color:var(--accent)]">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-indigo-800 font-bold text-white ring-[3px] ring-gray-900">{me.name.slice(0, 1)}</span>
            <span className="w-6 border-t-2 border-dotted border-current" />📍<span className="w-6 border-t-2 border-dotted border-current" />
            <span className="grid h-11 w-11 place-items-center rounded-full bg-rose-800 font-bold text-white ring-[3px] ring-gray-900">{friend.name.slice(0, 1)}</span>
          </div>
          <h2 id="mt-h" className="text-[22px] font-semibold text-white">{mode === 'sent' ? `Sent to ${fn}` : `Meet ${fn} in person?`}</h2>
          <p id="mt-d" className="mx-auto mt-1.5 max-w-[38ch] text-sm leading-relaxed text-gray-400">{mode === 'sent' ? `It’s in your chat with ${fn}. They can say yes or suggest another time there.` : 'You just connected. A 20-minute coffee is the easiest way to turn a connection into a friend. No pressure: you can always skip.'}</p>
        </div>

        {mode === 'sent' && sent ? (
          <>
            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-emerald-600 text-white motion-safe:animate-[pop_.4s_cubic-bezier(.2,1.4,.4,1)]">✓</span>
              <div><b className="block">{sent.kind === 'event' ? sent.title : sent.place}</b><span className="text-sm text-gray-400">{sent.kind === 'event' ? `${sent.place} · ` : ''}{fmt(sent.when)}</span></div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {sent.when ? <button type="button" className={btnGhost} onClick={() => saveIcs(sent)}>Add to calendar</button> : <span />}
              <button type="button" data-autofocus className={btnGo} onClick={() => { onDismiss(); onOpenChat(); }}>Open chat</button>
            </div>
          </>
        ) : (
          <>
            <ul aria-label="What you bring each other" className="mt-4 flex flex-wrap justify-center gap-1.5">
              {br.chips.map((c) => <li key={c} className="rounded-full border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-1 text-[12.5px] font-semibold text-indigo-200">{c}</li>)}
            </ul>
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2.5 text-[13.5px] leading-snug">
              <span aria-hidden>✨</span><span className="flex-1" aria-live="polite">{br.ice[ice % br.ice.length]}</span>
              {br.ice.length > 1 && <button type="button" aria-label="Another icebreaker" className="-my-1 rounded-lg px-1.5 hover:bg-amber-400/20" onClick={() => setIce((i) => i + 1)}>⤮</button>}
            </div>

            {mode === 'change' ? (
              <div className="mt-4">
                <input data-autofocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search spots and events, or type your own place" aria-label="Search spots and events"
                  className="h-10 w-full rounded-xl border border-gray-700 bg-[#07090E] px-3 text-sm outline-none focus:border-[color:var(--accent)]" />
                <div role="listbox" aria-label="Places and events" className="mt-2 flex max-h-72 flex-col gap-0.5 overflow-y-auto">
                  {suggestions.venues.filter((v) => !q2 || `${v.name} ${v.kind}`.toLowerCase().includes(q2)).map((v) => (
                    <button key={v.id} type="button" role="option" aria-selected={pick?.kind === 'spot' && pick.venue.id === v.id} onClick={() => { setPick({ kind: 'spot', venue: v }); setMode('suggest'); }}
                      className="rounded-lg px-2 py-2 text-left hover:bg-gray-800"><b className="block text-sm">{v.name}</b><small className="text-gray-400">{KIND[v.kind]} · {v.school}{v.metresFromYou != null ? ` · ${walk(v.metresFromYou)}` : ''}</small></button>
                  ))}
                  {suggestions.events.filter((e) => !q2 || `${e.title} ${e.venue}`.toLowerCase().includes(q2)).map((e) => (
                    <button key={e.title + e.start} type="button" role="option" aria-selected={false} onClick={() => { setPick({ kind: 'event', event: e }); setMode('suggest'); }}
                      className="rounded-lg px-2 py-2 text-left hover:bg-gray-800"><b className="block text-sm">{e.title}</b><small className="text-gray-400">{fmt(e.start)} · {e.venue}</small></button>
                  ))}
                  <button type="button" role="option" aria-selected={false} onClick={() => { setCustom(q); setPick({ kind: 'custom' }); setMode('suggest'); }} className="rounded-lg px-2 py-2 text-left hover:bg-gray-800">
                    <b className="block text-sm">{q ? `Meet at “${q}”` : 'Somewhere else…'}</b><small className="text-gray-400">Type any place you both know</small></button>
                </div>
                <button type="button" onClick={() => setMode('suggest')} className="mt-2 text-sm font-semibold text-[color:var(--accent)] underline underline-offset-4">← Back to the suggestion</button>
              </div>
            ) : (
              <>
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-gray-500">
                    {current.kind === 'event' ? 'Suggested event' : 'Suggested spot'}
                    <button type="button" onClick={() => setMode('change')} className="text-[13.5px] normal-case tracking-normal text-[color:var(--accent)] underline underline-offset-4">Change</button>
                  </div>
                  <div className="flex gap-3 rounded-2xl border-[1.5px] border-[color:var(--accent)] bg-[color:var(--accent)]/10 p-3 motion-safe:animate-[pop_.35s_ease-out]">
                    {suggestions.loading ? <span className="h-14 flex-1 animate-pulse rounded-lg bg-gray-800" /> : current.kind === 'spot' ? (
                      <div className="flex flex-col gap-0.5"><b className="text-[15.5px]">{current.venue.name}</b><span className="text-[13px] text-gray-400">{KIND[current.venue.kind]} · {current.venue.school}</span>
                        <span className="mt-1 self-start rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-bold text-emerald-300">{why(current.venue)}</span>{current.venue.note && <span className="text-[12.5px] text-gray-500">{current.venue.note}</span>}</div>
                    ) : current.kind === 'event' ? (
                      <div className="flex flex-col gap-0.5"><span className="text-[11.5px] font-bold uppercase tracking-wider text-indigo-300">Happening soon · go together</span><b className="text-[15.5px]">{current.event.title}</b>
                        <span className="text-[13px] text-gray-400">{fmt(current.event.start)} · {current.event.venue}</span></div>
                    ) : (
                      <label className="flex flex-1 flex-col gap-1.5"><b>Somewhere you have in mind</b>
                        <input value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={120} placeholder="e.g. the cafe by the library" className="h-10 rounded-xl border border-gray-700 bg-[#07090E] px-3 text-sm outline-none focus:border-[color:var(--accent)]" /></label>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-col gap-1.5">
                  {loc !== 'ok' && loc !== 'denied' && <button type="button" onClick={locate} disabled={loc === 'asking'} className={cx(btnGhost, 'self-start')}>📍 {loc === 'asking' ? 'Locating…' : 'Use my location for a closer spot'}</button>}
                  <span role="status" className="text-[12.5px] text-gray-400">{loc === 'denied' ? 'Location is off, so we’re using the middle of campus.' : suggestions.basis === 'midpoint' ? `Halfway point from your location and ${fn}’s ${isSample ? 'simulated' : 'approximate'} area.` : suggestions.basis === 'away' ? 'Looks like you’re not on campus yet, so these are for when you arrive.' : ''}</span>
                  <span className="text-xs text-gray-500">🔒 {fn} never sees your exact location.</span>
                </div>

                {current.kind !== 'event' && (
                  <div className="mt-4">
                    <div className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">When</div>
                    <div role="radiogroup" aria-label="When" className="flex flex-wrap gap-1.5">
                      {times.map((t, i) => (
                        <button key={t.label} type="button" role="radio" aria-checked={slot === i} onClick={() => setSlot(i)}
                          className={cx('min-h-9 rounded-full border px-3 text-[13px] font-semibold transition', slot === i ? 'border-[color:var(--accent)] bg-[color:var(--accent)] text-[#07090E]' : 'border-gray-700 hover:bg-gray-800')}>{t.label}</button>
                      ))}
                    </div>
                  </div>
                )}
                {err && <p role="alert" className="mt-3 rounded-lg bg-red-400/15 px-3 py-2 text-sm">{err}</p>}
                <div className="mt-5 grid grid-cols-2 gap-2.5">
                  <button type="button" className={btnGhost} onClick={onDismiss}>Not now</button>
                  <button type="button" data-autofocus className={btnGo} disabled={busy || (current.kind === 'custom' && !custom.trim())} onClick={propose}>{busy ? 'Sending…' : 'Propose meetup'}</button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
/* tailwind.config.js -> theme.extend.keyframes:
   fade: { from: { opacity: 0 } }, sheet: { from: { opacity: 0, transform: 'translateY(24px)' } }, pop: { from: { opacity: 0, transform: 'scale(.9)' } } */
