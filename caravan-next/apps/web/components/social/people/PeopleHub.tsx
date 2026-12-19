'use client';
import { useEffect, useMemo, useState } from 'react';
import { ASK_FILTER_EVENT, readAskParams, type AskFilterDetail } from '@/lib/askFilter';
import { publishResults } from '@/lib/askResults';
import { BadgeCheck, Check, MessageCircle, UserPlus } from 'lucide-react';
import { ErrorBox, Skeleton } from '@/components/States';
import { useToast } from '@/components/shell/Toast';
import { Empty, LinkBtn, MessageSheet, PageHeader, SearchField, SignInCard } from '@/components/features/common';
import { ConnectSheet, name, openTo, type Member } from '@/components/features/PeoplePage';
import { useAsync } from '@/lib/hooks';
import { useSession } from '@/lib/auth';
import { rpc, sayError } from '@/lib/sb';
import { InviteBanner, InviteButton } from './InviteSheet';
import { useListMotion } from '@/components/motion/useListMotion';

type Cohort = 'all' | 'current' | 'alumni' | 'requests';
const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b));
const year = new Date().getFullYear();
const gradYear = (m: Member) => Number(String(m.grad_year ?? '').slice(0, 4)) || null;
/** Current = graduating this year or later; alumni = graduated before this year. Members without a year count as current. */
const cohortOf = (m: Member): 'current' | 'alumni' => { const y = gradYear(m); return y && y < year ? 'alumni' : 'current'; };

/** "Mumbai, India → New York", from what the member wrote on their profile. */
function Route({ m }: { m: Member }) {
  const from = [m.home_city, m.country].filter(Boolean).join(', ');
  if (!from && !m.current_city) return null;
  return <p className="text-[14px] text-ink-soft">{from || 'Home not listed'} <span aria-hidden>→</span><span className="sr-only">, now in</span> {m.current_city || 'US city not listed'}</p>;
}

/**
 * People (Dec 16, 2026): Caravan's real member directory (student_directory(): members who chose "Show me to other members").
 * Each card shows the member's route (home → US city) and stage (degree, class year), with University, Home country and
 * Class year filters. Connect, Accept, Decline and Message use the database's own functions, which check every permission.
 * No sample profiles: signed out, the page asks the member to sign in.
 */
export function PeopleHub() {
  const peopleRef = useListMotion(), requestsRef = useListMotion();
  const session = useSession(), toast = useToast();
  const res = useAsync(() => session ? rpc<Member[]>('student_directory') : Promise.resolve([] as Member[]), [session?.user.id]);
  const [rows, setRows] = useState<Member[]>([]);
  useEffect(() => { if (res.data) setRows(res.data.filter(m => !m.hidden)); }, [res.data]);
  const [q, setQ] = useState(''), [tab, setTab] = useState<Cohort>('all'), [sameHome, setSameHome] = useState(false);
  const [school, setSchool] = useState(''), [country, setCountry] = useState(''), [klass, setKlass] = useState('');
  const [connect, setConnect] = useState<Member | null>(null), [msg, setMsg] = useState<Member | null>(null);
  const me = session?.profile;
  const opts = useMemo(() => ({
    school: uniq(rows.map(m => m.school)), country: uniq(rows.map(m => m.country)),
    klass: uniq(rows.map(m => gradYear(m)?.toString())).sort(),
  }), [rows]);
  const incoming = rows.filter(m => m.state === 'incoming');
  const words = q.toLowerCase().split(/\s+/).filter(w => w.length > 1);
  const list = useMemo(() => rows.filter(m =>
    (tab === 'all' || (tab === 'requests' ? m.state === 'incoming' || m.state === 'pending' : cohortOf(m) === tab)) &&
    (!sameHome || (!!me?.country && m.country === me.country)) && (!school || m.school === school) &&
    (!country || m.country === country) && (!klass || String(gradYear(m)) === klass) &&
    words.every(w => [name(m), m.school, m.major, m.degree, m.country, m.home_city, m.current_city, ...(m.languages ?? []), ...(m.interests ?? [])].join(' ').toLowerCase().includes(w))),
  [rows, tab, sameHome, school, country, klass, words.join(' '), me?.country]); // eslint-disable-line react-hooks/exhaustive-deps
  const filtered = !!(q || tab !== 'all' || sameHome || school || country || klass);
  // Dec 16, 2026: no chip or dropdown rows; Ask Caravan sets cohort, home country, school, class and search (?cohort, ?home, …).
  useEffect(() => {
    const ci = (v: string | undefined, pool: string[]) => !v ? '' : pool.find(o => o.toLowerCase() === v.toLowerCase()) ?? pool.find(o => o.toLowerCase().includes(v.toLowerCase())) ?? v;
    const apply = (p: Record<string, string>) => {
      setQ(p.q ?? ''); setTab(p.cohort === 'current' || p.cohort === 'alumni' || p.cohort === 'requests' ? p.cohort : 'all');
      setSameHome(p.home === '1'); setSchool(ci(p.school, opts.school)); setCountry(ci(p.country, opts.country)); setKlass(p.class ?? '');
    };
    const init = readAskParams('people'); if (Object.keys(init).length) apply(init);
    const on = (e: Event) => { const d = (e as CustomEvent<AskFilterDetail>).detail; if (d?.section === 'people') apply(d.params); };
    window.addEventListener(ASK_FILTER_EVENT, on);
    return () => window.removeEventListener(ASK_FILTER_EVENT, on);
  }, [opts]);
  useEffect(() => {
    publishResults({ section: 'people', loading: !!session && res.loading, count: list.length, total: rows.length,
      items: list.slice(0, 5).map(m => ({ id: m.id, title: name(m), sub: [[m.major, m.school].filter(Boolean).join(' @ '), m.country].filter(Boolean).join(' · ') })) });
  }, [list, rows.length, res.loading, session]);
  const summary = [tab === 'current' ? 'Current students' : tab === 'alumni' ? 'Alumni' : tab === 'requests' ? 'Requests' : '', sameHome && me?.country ? `From ${me.country}` : '', country && `From ${country}`, school, klass && `Class of ${klass}`].filter(Boolean).join(' · ');
  const reset = () => { setQ(''); setTab('all'); setSameHome(false); setSchool(''); setCountry(''); setKlass(''); };
  const setState = (id: string, state: Member['state']) => setRows(r => r.map(m => m.id === id ? { ...m, state } : m));
  const respond = async (m: Member, accept: boolean) => {
    if (!m.request_id) return;
    setState(m.id, accept ? 'connected' : 'none');
    try { await rpc('respond_connection_request', { p_id: m.request_id, p_accept: accept }); toast(accept ? `You’re connected with ${m.first_name ?? 'them'}.` : 'Request declined.'); }
    catch (e) { setState(m.id, 'incoming'); toast(sayError(e)); }
  };

  const Action = ({ m }: { m: Member }) => m.state === 'connected'
    ? <button type="button" className="btn-secondary h-11 w-full justify-center font-medium" onClick={() => setMsg(m)}><MessageCircle size={16} aria-hidden />Message</button>
    : m.state === 'incoming'
      ? <span className="grid grid-cols-2 gap-2"><button type="button" className="btn-primary h-11 justify-center" onClick={() => respond(m, true)}>Accept</button><button type="button" className="btn-secondary h-11 justify-center" onClick={() => respond(m, false)}>Decline</button></span>
      : m.state === 'pending'
        ? <span className="inline-flex min-h-11 items-center gap-1 text-[14px] text-ink-faint"><Check size={16} aria-hidden />Request sent</span>
        : <button type="button" className="btn-primary h-11 w-full justify-center" onClick={() => setConnect(m)}><UserPlus size={16} aria-hidden />Connect</button>;

  const Card = ({ m }: { m: Member }) => {
    const stage = [m.degree, gradYear(m) ? `Class of ${gradYear(m)}` : null].filter(Boolean).join(' · ');
    return (
      <article className="glass-card grid h-full content-start gap-2.5 rounded-xl2 p-4" aria-label={name(m)}>
        <div>
          <p className="flex items-center gap-1 text-[16px] font-semibold text-ink"><span className="truncate">{name(m)}</span>{m.verified && <BadgeCheck size={16} className="shrink-0 text-ink-soft" aria-label="School email verified" />}</p>
          <p className="text-[13px] text-ink-faint">{[m.major, m.school].filter(Boolean).join(' @ ') || 'Caravan member'}</p>
        </div>
        <Route m={m} />
        <p className="flex flex-wrap gap-1.5">
          {stage && <span className="inline-flex h-6 items-center rounded-md bg-white/[0.1] px-2 text-[12px] font-semibold text-ink">{stage}</span>}
          {(m.open_to ?? []).slice(0, 2).map(t => <span key={t} className="inline-flex h-6 items-center rounded-md border border-white/15 px-2 text-[12px] text-ink-soft">{openTo(t)}</span>)}
        </p>
        {m.state === 'incoming' && m.request_note && <p className="rounded-xl bg-white/[0.05] px-3 py-2 text-[14px] text-ink">“{m.request_note}”</p>}
        <div className="mt-auto pt-1"><Action m={m} /></div>
      </article>
    );
  };

  return (
    <div className="grid gap-5">
      <PageHeader title="People" intro="International students and alumni on Caravan who chose to be shown to other members.">
        <InviteButton />
      </PageHeader>
      {!session ? <SignInCard text="Sign in to see Caravan members and connect with them." /> : (
        <section aria-label="Find people" className="grid gap-3">
          <SearchField value={q} onChange={setQ} label="Search people" placeholder="Search by name, school, major, country or language" />
          {res.loading && !res.data ? <Skeleton rows={3} /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : <>
            {incoming.length > 0 && tab === 'all' && !filtered && (
              <section aria-labelledby="pp-req" className="grid gap-2">
                <h2 id="pp-req" className="text-[17px] font-semibold text-ink">Requests for you <span className="tabular-nums text-ink-faint">{incoming.length}</span></h2>
                <ul ref={requestsRef} className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{incoming.map(m => <li key={m.id}><Card m={m} /></li>)}</ul>
              </section>
            )}
            <p className="text-sm text-ink-soft" aria-live="polite">
              <span className="tabular-nums">{list.length}</span> member{list.length === 1 ? '' : 's'}{summary && ` · ${summary}`}
              {filtered && <> · <button type="button" onClick={reset} className="min-h-11 font-medium text-ink underline decoration-white/30 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Reset filters</button></>}
            </p>
            {list.length ? (
              <ul ref={peopleRef} aria-label="Caravan members" className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{list.slice(0, 90).map(m => <li key={m.id} className="min-w-0"><Card m={m} /></li>)}</ul>
            ) : <Empty action={filtered ? <LinkBtn onClick={reset}>Reset filters</LinkBtn> : undefined}>{rows.length ? 'No members match these filters.' : 'No other members are shown yet. Invite a classmate below.'}</Empty>}
          </>}
        </section>
      )}
      <InviteBanner />
      <ConnectSheet m={connect} onClose={() => setConnect(null)} onSent={(id, connected) => { setState(id, connected ? 'connected' : 'pending'); setConnect(null); }} />
      <MessageSheet open={!!msg} onClose={() => setMsg(null)} to={msg ? { id: msg.id, name: msg.first_name || 'them' } : null} />
    </div>
  );
}
