'use client';
/**
 * People view (Dec 15, 2026): close matches near the member's OWN location (profile city, or "Use where I am now"),
 * never their school's, unless the prompt names a place or asks for remote/online. Caravan members first; people from
 * LinkedIn providers (lib/linkedin/providers.ts) join only when the member has turned one on, scored by the same rules
 * (lib/matching.ts) and shown with where they came from. Every card says why it matched.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { BadgeCheck, Check, ExternalLink, MapPin, MessageCircle, UserPlus } from 'lucide-react';
import { ErrorBox, Skeleton } from '@/components/States';
import { useToast } from '@/components/shell/Toast';
import { useAsync } from '@/lib/hooks';
import { MAIN_APP, useSession } from '@/lib/auth';
import { rpc, sayError, select, update } from '@/lib/sb';
import { ConnectSheet, type Member } from '@/components/features/PeoplePage';
import { MessageSheet } from '@/components/features/common';
import {
  SOURCE_LABEL, desiredBackground, fromDirectory, rankCandidates, resolveLocation,
  type CandidateMatchProfile, type DirectoryRow, type Seeker,
} from '@/lib/matching';
import { useFlag } from '@/lib/flags';
import { blocksAndMutes, setBlocked, setMuted } from '@/lib/agentApi';
import { gatherExternal, linkedinImport, parseConnectionsCsv } from '@/lib/linkedin/providers';

const HERE_KEY = 'caravan-next.where-now';
const readHere = () => { try { return sessionStorage.getItem(HERE_KEY); } catch { return null; } };

type Me = { country: string | null; school: string | null; school_unitid: number | null; major: string | null; field: string | null; grad_year: string | null;
  languages: string[] | null; interests: string[] | null; hobbies: string[] | null; current_city: string | null };

export function PeopleFeed({ query }: { query: string }) {
  const session = useSession(), toast = useToast(), uid = session?.user.id ?? null;
  const [here, setHere] = useState<string | null>(readHere), [busy, setBusy] = useState(false), [v, setV] = useState(0);
  const res = useAsync(async () => {
    if (!uid) return null;
    const [rows, me] = await Promise.all([
      rpc<DirectoryRow[]>('student_directory'),
      select<Me[]>(`profiles?id=eq.${uid}&select=country,school,school_unitid,major,field,grad_year,languages,interests,hobbies,current_city`, true).then(r => r[0] ?? null).catch(() => null),
    ]);
    return { rows: rows.filter(r => !r.hidden && r.id !== uid), me };
  }, [uid]);
  const want = useMemo(() => desiredBackground(query), [query]);
  const me = res.data?.me ?? null;
  const loc = resolveLocation(query, { device: here, profile: me?.current_city ?? null }, want);
  const ext = useAsync(async () => uid ? gatherExternal({ userId: uid, query, city: loc.city, remote: loc.mode === 'remote' }) : { candidates: [], used: [] }, [uid, query, loc.city, v]);
  const [state, setState] = useState<Record<string, Member['state']>>({});
  const [connect, setConnect] = useState<Member | null>(null), [msg, setMsg] = useState<Member | null>(null), [all, setAll] = useState(false);
  // Block / mute (Dec 18, 2026, behind `introTiers`): hidden from this list at once; Settings › Privacy undoes it.
  const safety = useFlag('introTiers');
  const [gone, setGone] = useState<string[]>([]);
  useEffect(() => { if (safety && session) blocksAndMutes().then(b => setGone([...b.blocked, ...b.muted]), () => {}); }, [safety, session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const hide = async (id: string, how: 'block' | 'mute', who: string) => {
    setGone(g => [...g, id]);
    try { await (how === 'block' ? setBlocked(id, true) : setMuted(id, true)); toast(how === 'block' ? `Blocked ${who}.` : `Muted ${who}.`, { label: 'Undo', run: () => { void (how === 'block' ? setBlocked(id, false) : setMuted(id, false)).then(() => setGone(g => g.filter(x => x !== id))); } }); }
    catch (e) { setGone(g => g.filter(x => x !== id)); toast(sayError(e)); }
  };
  const file = useRef<HTMLInputElement>(null);
  const [city, setCity] = useState(''), [saving, setSaving] = useState(false);

  if (!session) return <p className="glass-card rounded-xl2 px-4 py-3 text-[15px] text-ink-soft">Sign in to see people near you with things in common. <a className="font-medium text-ink underline" href={`${MAIN_APP}/#login`}>Sign in</a></p>;
  if (res.loading && !res.data) return <Skeleton rows={2} />;
  if (res.error) return <ErrorBox error={res.error} retry={res.reload} />;

  const seeker: Seeker | null = me && {
    city: loc.city, school: me.school, schoolId: me.school_unitid, major: me.major || me.field, gradYear: Number((me.grad_year ?? '').match(/20\d{2}/)?.[0]) || null,
    country: me.country, languages: me.languages ?? [], interests: [...(me.interests ?? []), ...(me.hobbies ?? [])],
  };
  const byId = new Map((res.data?.rows ?? []).map(r => [r.id, r]));
  const pool: CandidateMatchProfile[] = [...(res.data?.rows ?? []).map(fromDirectory), ...(ext.data?.candidates ?? [])];
  const list = rankCandidates(pool, seeker, loc, want);
  const asMember = (c: CandidateMatchProfile) => byId.get(c.memberId!) as unknown as Member;
  const st = (c: CandidateMatchProfile) => (c.memberId && state[c.memberId]) || c.state || 'none';

  const useHere = async () => {
    setBusy(true);
    try {
      const r = await fetch('/api/where'); const j = await r.json() as { city?: string };
      if (!j.city) throw new Error('none');
      sessionStorage.setItem(HERE_KEY, j.city); setHere(j.city); toast(`Showing people near ${j.city}.`);
    } catch { toast('Couldn’t tell where you are. Using your profile city.'); }
    finally { setBusy(false); }
  };
  const respond = async (c: CandidateMatchProfile, accept: boolean) => {
    if (!c.requestId || !c.memberId) return;
    setState(s => ({ ...s, [c.memberId!]: accept ? 'connected' : 'none' }));
    try { await rpc('respond_connection_request', { p_id: c.requestId, p_accept: accept }); toast(accept ? `You’re connected with ${c.name.split(' ')[0]}.` : 'Request declined.'); }
    catch (e) { setState(s => ({ ...s, [c.memberId!]: 'incoming' })); toast(sayError(e)); }
  };
  const onFile = async (f: File | undefined) => {
    if (!f || !uid) return;
    try {
      const rows = parseConnectionsCsv(await f.text());
      linkedinImport.save(uid, rows); setV(x => x + 1);
      toast(`Added ${rows.length} LinkedIn connections, kept on this device.`);
    } catch { toast('That isn’t LinkedIn’s Connections.csv. Download it from LinkedIn › Settings › Data privacy › Get a copy of your data.'); }
  };
  const imported = uid ? linkedinImport.get(uid).length : 0;

  const saveCity = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = city.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (c.length < 2) { toast('Type your city, like “Atlanta”.'); return; }
    setSaving(true);
    try { await update(`profiles?id=eq.${uid}`, { current_city: c }); toast(`Saved. Showing people near ${c}.`); res.reload(); }
    catch (err) { toast(sayError(err)); }
    finally { setSaving(false); }
  };
  // No city on the profile and none from "where I am now": ask first, unless the prompt said where (or remote).
  if (loc.mode === 'unknown') return (
    <form onSubmit={saveCity} aria-label="Your city" className="glass-card grid gap-3 rounded-xl2 p-4">
      <div>
        <p className="font-semibold text-ink">Where do you live?</p>
        <p className="text-[14px] text-ink-soft">People are matched near you, so add your city first. It goes on your profile, and you can change it in Settings › Profile.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <input value={city} onChange={e => setCity(e.target.value)} placeholder="Your city, like Atlanta" aria-label="Your city" autoComplete="address-level2"
          className="h-11 min-w-0 flex-1 rounded-xl border border-white/15 bg-transparent px-3.5 text-[16px] text-ink placeholder:text-ink-faint" />
        <button type="submit" disabled={saving} className="btn-primary h-11 px-4">{saving ? 'Saving…' : 'Save city'}</button>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-ink-soft">
        <button type="button" onClick={useHere} disabled={busy} className="btn-secondary h-11 px-3.5">{busy ? 'Checking…' : 'Use where I am now'}</button>
        <span>Or search “people online” to meet anyone, anywhere.</span>
      </div>
    </form>
  );

  const where = loc.mode === 'remote' ? 'Anywhere, since you asked for online or remote.'
    : loc.mode === 'prompt' ? `Near ${loc.city}, as you asked.`
    : loc.mode === 'own' ? `Near you in ${loc.city}${loc.from === 'device' ? ' (where you are now)' : ' (your profile city)'}.`
    : '';

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px] text-ink-soft">
        <span className="inline-flex items-center gap-1.5"><MapPin size={16} aria-hidden />{where}</span>
        {loc.mode !== 'prompt' && loc.mode !== 'remote' && loc.from !== 'device' &&
          <button type="button" onClick={useHere} disabled={busy} className="btn-secondary h-11 px-3.5">{busy ? 'Checking…' : 'Use where I am now'}</button>}
        {loc.from === 'device' && <button type="button" onClick={() => { sessionStorage.removeItem(HERE_KEY); setHere(null); }} className="btn-secondary h-11 px-3.5">Use my profile city</button>}
      </div>

      {!list.length ? <p className="text-[15px] text-ink-soft">{want.name ? `No member named ${want.name} is on Caravan yet.` : 'No one matches that yet. Try fewer details, or “people online”.'}</p> : (
        <ul aria-label="People" className="grid gap-3 sm:grid-cols-2">
          {list.filter(({ c }) => !c.memberId || !gone.includes(c.memberId)).slice(0, all ? 60 : 6).map(({ c, reasons }) => {
            const s = st(c), m = c.memberId ? asMember(c) : null;
            return (
              <li key={c.key} className="glass-card grid min-w-0 content-start gap-2.5 rounded-xl2 p-4">
                <div className="flex min-w-0 items-start gap-3">
                  {c.avatarUrl ? <img src={c.avatarUrl} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />
                    : <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-[15px] font-semibold text-ink">{c.name.slice(0, 1)}</span>}
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 font-semibold text-ink"><span className="truncate">{c.name}</span>{c.verified && <BadgeCheck size={16} className="shrink-0 text-ink-soft" aria-label="School email verified" />}</p>
                    <p className="truncate text-[14px] text-ink-soft">{c.headline || (c.source === 'caravan' ? 'Caravan member' : '')}</p>
                  </div>
                  <span className="ml-auto shrink-0 rounded-md border border-white/15 px-2 py-0.5 text-[12px] font-medium text-ink-soft">{SOURCE_LABEL[c.source]}</span>
                </div>
                {reasons.length > 0 && (
                  <ul aria-label="Why this match" className="flex flex-wrap gap-1.5">
                    {reasons.slice(0, 5).map(r => <li key={r} className="rounded-lg bg-white/[0.07] px-2 py-1 text-[13px] font-medium text-ink">{r}</li>)}
                  </ul>
                )}
                <div className="flex flex-wrap gap-2 pt-0.5">
                  {!m ? (c.url ? <a href={c.url} target="_blank" rel="noopener noreferrer" className="btn-secondary h-11 px-4"><ExternalLink size={16} aria-hidden />Open on LinkedIn</a>
                      : <span className="text-[14px] text-ink-faint">Not on Caravan yet</span>)
                    : s === 'connected' ? <button type="button" className="btn-secondary h-11 px-4" onClick={() => setMsg(m)}><MessageCircle size={16} aria-hidden />Message</button>
                    : s === 'incoming' ? <span className="flex gap-2"><button type="button" className="btn-primary h-11 px-4" onClick={() => respond(c, true)}>Accept</button><button type="button" className="btn-secondary h-11 px-4" onClick={() => respond(c, false)}>Decline</button></span>
                    : s === 'pending' ? <span className="inline-flex min-h-11 items-center gap-1 text-[14px] text-ink-faint"><Check size={16} aria-hidden />Request sent</span>
                    : <button type="button" className="btn-primary h-11 px-4" onClick={() => setConnect(m)}><UserPlus size={16} aria-hidden />Connect</button>}
                  {m && c.url && <a href={c.url} target="_blank" rel="noopener noreferrer" className="btn-secondary h-11 px-4" aria-label={`${c.name} on LinkedIn (opens LinkedIn)`}><ExternalLink size={16} aria-hidden />LinkedIn</a>}
                  {safety && m && session && <span className="ml-auto flex gap-1">
                    <button type="button" className="btn-secondary h-11 px-3" onClick={() => hide(m.id, 'mute', c.name)} aria-label={`Mute ${c.name}`}>Mute</button>
                    <button type="button" className="btn-secondary h-11 px-3" onClick={() => hide(m.id, 'block', c.name)} aria-label={`Block ${c.name}`}>Block</button>
                  </span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {list.length > 6 && <button type="button" onClick={() => setAll(a => !a)} aria-expanded={all} className="btn-secondary h-11 w-full justify-center font-medium">{all ? 'Show fewer' : `Show all ${list.length}`}</button>}

      <details className="glass-card rounded-xl2 px-4 py-3 text-[14px] text-ink-soft">
        <summary className="min-h-11 cursor-pointer content-center font-medium text-ink">Add your LinkedIn connections{imported ? ` (${imported} added)` : ''}</summary>
        <div className="grid gap-2 pt-2">
          <p>LinkedIn doesn’t let apps search people, so Caravan never reads LinkedIn for you. You can add your own connections file: LinkedIn › Settings › Data privacy › Get a copy of your data › Connections. It stays on this device, email addresses are dropped, and you can remove it any time.</p>
          <div className="flex flex-wrap gap-2">
            <input ref={file} type="file" accept=".csv,text/csv" className="sr-only" aria-label="LinkedIn Connections.csv" onChange={e => onFile(e.target.files?.[0])} />
            <button type="button" className="btn-secondary h-11 px-4" onClick={() => file.current?.click()}>Choose Connections.csv</button>
            {imported > 0 && <button type="button" className="btn-secondary h-11 px-4" onClick={() => { linkedinImport.remove(uid!); setV(x => x + 1); toast('LinkedIn connections removed from this device.'); }}>Remove them</button>}
          </div>
        </div>
      </details>

      <ConnectSheet m={connect} onClose={() => setConnect(null)} onSent={(id, connected) => { setState(s => ({ ...s, [id]: connected ? 'connected' : 'pending' })); setConnect(null); }} />
      <MessageSheet open={!!msg} onClose={() => setMsg(null)} to={msg ? { id: msg.id, name: msg.first_name || 'them' } : null} />
    </div>
  );
}
