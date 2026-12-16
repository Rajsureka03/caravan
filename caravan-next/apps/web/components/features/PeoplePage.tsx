'use client';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BadgeCheck, Check, MessageCircle, UserPlus } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { ErrorBox, Skeleton } from '@/components/States';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useToast } from '@/components/shell/Toast';
import { useAsync } from '@/lib/hooks';
import { useSession } from '@/lib/auth';
import { rpc, sayError } from '@/lib/sb';
import { Empty, LinkBtn, MessageSheet, PageHeader, SearchField, SignInCard } from './common';
import { SHOW_FILTER_PILLS } from '@/lib/uiFlags';

/** One row of student_directory(): only members who chose "Show me to other members"; surname initial until connected. */
export interface Member {
  id: string; first_name: string | null; last_name: string | null; country: string | null; home_city: string | null; current_city: string | null;
  school: string | null; school_unitid: number | null; degree: string | null; grad_year: string | null; major: string | null; avatar_url: string | null; bio: string | null;
  ask_me_about: string[] | null; open_to: string[] | null; interests: string[] | null; hobbies?: string[] | null; field?: string | null; languages: string[] | null; contact_handle: string | null;
  verified: boolean; state: 'connected' | 'incoming' | 'pending' | 'none'; request_id: string | null; request_note: string | null; hidden: boolean;
}
export const name = (m: Member) => [m.first_name, m.last_name].filter(Boolean).join(' ').trim() || 'Caravan member';
const OPEN_TO: Record<string, string> = { coffee: 'Coffee chat', arrival: 'Arrival help', roommate: 'Roommates', study_partner: 'Study partner', local_guide: 'Local guide' };
export const openTo = (k: string) => OPEN_TO[k] ?? k.replace(/_/g, ' ');

type Filter = 'school' | 'country' | 'major';

/**
 * People (Dec 14, 2026 migration): the main Caravan app's member directory and connection flow. Matching uses only what
 * members wrote on their own profiles; nothing is guessed. Connect, Accept, Decline and Message go through the database's
 * own functions (send_connection_request, respond_connection_request, send_message), which check every permission.
 */
export function PeoplePage({ compact = false }: { compact?: boolean }) {
  const session = useSession(), toast = useToast(), sp = useSearchParams();
  const res = useAsync(() => session ? rpc<Member[]>('student_directory') : Promise.resolve([] as Member[]), [session?.user.id]);
  const [rows, setRows] = useState<Member[]>([]);
  useEffect(() => { if (res.data) setRows(res.data.filter(m => !m.hidden)); }, [res.data]);
  const [q, setQ] = useState(sp?.get('q') ?? ''), [filters, setFilters] = useState<Filter[]>([]);
  const [view, setView] = useState<Member | null>(null), [connect, setConnect] = useState<Member | null>(null), [msg, setMsg] = useState<Member | null>(null);
  const me = session?.profile;
  const words = q.toLowerCase().split(/\s+/).filter(w => w.length > 1);
  const list = useMemo(() => rows.filter(m =>
    (!filters.includes('school') || (!!me?.school_unitid && m.school_unitid === me.school_unitid)) &&
    (!filters.includes('country') || (!!me?.country && m.country === me.country)) &&
    (!filters.includes('major') || (!!me?.major && (m.major ?? '').toLowerCase() === me.major.toLowerCase())) &&
    words.every(w => [name(m), m.school, m.major, m.country, m.home_city, m.current_city, ...(m.languages ?? []), ...(m.ask_me_about ?? []), ...(m.interests ?? [])].join(' ').toLowerCase().includes(w)),
  ), [rows, filters, words.join(' '), me]); // eslint-disable-line react-hooks/exhaustive-deps
  const incoming = rows.filter(m => m.state === 'incoming');
  const setState = (id: string, state: Member['state']) => setRows(r => r.map(m => m.id === id ? { ...m, state } : m));

  const respond = async (m: Member, accept: boolean) => {
    if (!m.request_id) return;
    setState(m.id, accept ? 'connected' : 'none');
    try { await rpc('respond_connection_request', { p_id: m.request_id, p_accept: accept }); toast(accept ? `You’re connected with ${m.first_name ?? 'them'}.` : 'Request declined.'); }
    catch (e) { setState(m.id, 'incoming'); toast(sayError(e)); }
  };
  const toggle = (f: Filter) => setFilters(x => x.includes(f) ? x.filter(y => y !== f) : [...x, f]);

  const Action = ({ m }: { m: Member }) => m.state === 'connected'
    ? <button type="button" className="btn-secondary h-11 px-4" onClick={() => setMsg(m)}><MessageCircle size={16} aria-hidden />Message</button>
    : m.state === 'incoming'
      ? <span className="flex gap-2"><button type="button" className="btn-primary h-11 px-4" onClick={() => respond(m, true)}>Accept</button><button type="button" className="btn-secondary h-11 px-4" onClick={() => respond(m, false)}>Decline</button></span>
      : m.state === 'pending'
        ? <span className="inline-flex min-h-11 items-center gap-1 text-[14px] text-ink-faint"><Check size={16} aria-hidden />Request sent</span>
        : <button type="button" className="btn-secondary h-11 px-4" onClick={() => setConnect(m)}><UserPlus size={16} aria-hidden />Connect</button>;

  const Card = ({ m }: { m: Member }) => {
    const line = [m.major, m.grad_year ? `’${String(m.grad_year).slice(-2)}` : null, m.school].filter(Boolean).join(' · ');
    return (
      <article className="glass-card grid h-full gap-2 rounded-xl2 p-4">
        <button type="button" onClick={() => setView(m)} className="flex min-w-0 items-start gap-3 rounded-xl text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
          {m.avatar_url ? <img src={m.avatar_url} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />
            : <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-[15px] font-semibold text-ink">{name(m).slice(0, 1)}</span>}
          <span className="min-w-0">
            <span className="flex items-center gap-1 font-semibold text-ink"><span className="truncate">{name(m)}</span>{m.verified && <BadgeCheck size={16} className="shrink-0 text-ink-soft" aria-label="School email verified" />}</span>
            <span className="block text-[14px] text-ink-soft">{line || 'Caravan member'}</span>
          </span>
        </button>
        {m.country && <p className="text-[13px] text-ink-faint">From {m.country} (on their profile){m.current_city ? ` · lives in ${m.current_city}` : ''}</p>}
        {(m.open_to ?? []).length > 0 && <p className="text-[13px] text-ink-soft">Open to: {(m.open_to ?? []).map(openTo).join(', ')}</p>}
        {m.state === 'incoming' && m.request_note && <p className="rounded-xl bg-white/[0.05] px-3 py-2 text-[14px] text-ink">“{m.request_note}”</p>}
        <div className="mt-auto pt-1"><Action m={m} /></div>
      </article>
    );
  };

  if (!session) return (
    <div className={compact ? '' : 'mx-auto grid w-full max-w-5xl gap-4'}>
      {!compact && <PageHeader title="People" intro="Caravan members who chose to be shown to other members." />}
      <SignInCard text="Sign in to see Caravan members and connect with them." />
    </div>
  );
  return (
    <div className={compact ? 'grid min-w-0 gap-3' : 'mx-auto grid w-full max-w-5xl gap-4'}>
      {!compact && <PageHeader title="People" intro="Caravan members who chose to be shown to other members. Matches use only what people wrote on their own profiles." />}
      {incoming.length > 0 && (
        <section aria-labelledby="pp-req" className="grid gap-2">
          <h2 id="pp-req" className="text-[17px] font-semibold text-ink">Requests for you <span className="tabular-nums text-ink-faint">{incoming.length}</span></h2>
          <ul className="grid gap-3 sm:grid-cols-2">{incoming.map(m => <li key={m.id}><Card m={m} /></li>)}</ul>
        </section>
      )}
      <div className="grid gap-3">
        <SearchField value={q} onChange={setQ} label="Search people" placeholder="Search by name, school, major, country or language" />
        {SHOW_FILTER_PILLS && (
          <div role="group" aria-label="Show people" className="flex flex-wrap gap-2">
            {me?.school_unitid ? <Chip on={filters.includes('school')} onClick={() => toggle('school')}>My school</Chip> : null}
            {me?.country ? <Chip on={filters.includes('country')} onClick={() => toggle('country')}>From {me.country}</Chip> : null}
            {me?.major ? <Chip on={filters.includes('major')} onClick={() => toggle('major')}>My major</Chip> : null}
          </div>
        )}
      </div>
      {res.loading && !res.data ? <Skeleton rows={3} /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : list.length ? (
        <>
          <p className="text-sm text-ink-soft" aria-live="polite"><span className="tabular-nums">{list.length}</span> member{list.length === 1 ? '' : 's'}</p>
          <ul aria-label="Caravan members" className={`grid gap-3 ${compact ? '' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>{list.slice(0, compact ? 4 : 90).map(m => <li key={m.id} className="min-w-0"><Card m={m} /></li>)}</ul>
        </>
      ) : <Empty action={q || filters.length ? <LinkBtn onClick={() => { setQ(''); setFilters([]); }}>Clear filters</LinkBtn> : undefined}>{rows.length ? 'No members match these filters.' : 'No other members are shown yet.'}</Empty>}

      <GlassSheet open={!!view} onClose={() => setView(null)} title={view ? name(view) : ''} description={view ? [view.school, view.major].filter(Boolean).join(' · ') || 'Caravan member' : undefined}
        footer={view && <div className="flex justify-end"><Action m={rows.find(r => r.id === view.id) ?? view} /></div>}>
        {view && (
          <dl className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-2 text-[15px]">
            {view.bio && <><dt className="text-ink-faint">About</dt><dd className="whitespace-pre-line text-ink">{view.bio}</dd></>}
            {view.country && <><dt className="text-ink-faint">From</dt><dd className="text-ink">{[view.home_city, view.country].filter(Boolean).join(', ')}</dd></>}
            {view.current_city && <><dt className="text-ink-faint">Lives in</dt><dd className="text-ink">{view.current_city}</dd></>}
            {view.degree && <><dt className="text-ink-faint">Studying</dt><dd className="text-ink">{[view.degree, view.grad_year].filter(Boolean).join(', class of ')}</dd></>}
            {(view.languages ?? []).length > 0 && <><dt className="text-ink-faint">Speaks</dt><dd className="text-ink">{view.languages!.join(', ')}</dd></>}
            {(view.ask_me_about ?? []).length > 0 && <><dt className="text-ink-faint">Ask me about</dt><dd className="text-ink">{view.ask_me_about!.join(', ')}</dd></>}
            {(view.open_to ?? []).length > 0 && <><dt className="text-ink-faint">Open to</dt><dd className="text-ink">{view.open_to!.map(openTo).join(', ')}</dd></>}
            {(view.interests ?? []).length > 0 && <><dt className="text-ink-faint">Interests</dt><dd className="text-ink">{view.interests!.join(', ')}</dd></>}
            {view.contact_handle && <><dt className="text-ink-faint">Contact</dt><dd className="text-ink">{view.contact_handle}</dd></>}
          </dl>
        )}
      </GlassSheet>
      <ConnectSheet m={connect} onClose={() => setConnect(null)} onSent={(id, connected) => { setState(id, connected ? 'connected' : 'pending'); setConnect(null); }} />
      <MessageSheet open={!!msg} onClose={() => setMsg(null)} to={msg ? { id: msg.id, name: msg.first_name || 'them' } : null} />
    </div>
  );
}

/** A connection request with an optional note (250 characters, the database's limit). Nothing connects without their yes. */
export function ConnectSheet({ m, onClose, onSent }: { m: Member | null; onClose: () => void; onSent: (id: string, connected: boolean) => void }) {
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const toast = useToast();
  useEffect(() => { setNote(''); setErr(''); }, [m?.id]);
  const send = async () => {
    if (!m) return;
    setBusy(true); setErr('');
    try {
      const r = await rpc<string>('send_connection_request', { p_to: m.id, p_note: note.trim() || null });
      const connected = r === 'connected' || r === 'already_friends';
      toast(connected ? `You’re connected with ${m.first_name ?? 'them'}.` : `Request sent to ${m.first_name ?? 'them'}.`);
      onSent(m.id, connected);
    } catch (e) { setErr(sayError(e, 'Couldn’t send the request. Try again.')); }
    finally { setBusy(false); }
  };
  return (
    <GlassSheet open={!!m} onClose={onClose} title={m ? `Connect with ${m.first_name ?? 'this member'}` : 'Connect'} variant="dialog" initialFocus="#cn-note"
      description="They’ll see your request and can accept or decline it."
      footer={<div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="btn-secondary h-11 px-4">Cancel</button>
        <button type="button" onClick={send} disabled={busy} className="btn-primary h-11 px-5">{busy ? 'Sending…' : 'Send request'}</button></div>}>
      <label htmlFor="cn-note" className="text-sm font-medium text-ink">Add a note <span className="font-normal text-ink-faint">(optional)</span></label>
      <textarea id="cn-note" value={note} onChange={e => setNote(e.target.value)} maxLength={250} rows={3} className="field mt-1.5 w-full rounded-2xl px-4 py-3 text-base"
        placeholder="Hi! I’m also new here and looking for a study partner." />
      <p className="mt-1 text-right text-[13px] tabular-nums text-ink-faint">{note.length}/250</p>
      {err && <p role="alert" className="mt-1 text-sm text-warm">{err}</p>}
    </GlassSheet>
  );
}
