'use client';
import { useMemo, useState } from 'react';
import { Check, UserPlus } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useShell } from '@/components/shell/Shell';
import { useToast } from '@/components/shell/Toast';
import { Empty, LinkBtn, PageHeader, SearchField } from '@/components/features/common';
import { PeoplePage } from '@/components/features/PeoplePage';
import { useSession } from '@/lib/auth';
import { caravanStore, useCaravan } from '@/lib/caravanStore';
import { PREVIEW_PERSONA, SAMPLE_STUDENTS, VISA_STAGES, type Cohort, type SampleStudent } from '@/lib/samples/social';
import { SampleTag } from '../SampleTag';
import { InviteBanner, InviteButton } from './InviteSheet';
import { SHOW_FILTER_PILLS } from '@/lib/uiFlags';

type Tab = 'all' | Cohort | 'mine';
const TABS: { k: Exclude<Tab, 'mine'>; label: string }[] = [
  { k: 'all', label: 'All' }, { k: 'incoming', label: 'Incoming' }, { k: 'current', label: 'Current students' },
  { k: 'prospective', label: 'Prospective' }, { k: 'alumni', label: 'Alumni & mentors' },
];

/** What the preview profile (Rohan: India, NYU Tandon, New York, MS CS) shares with a sample student, strongest first. */
const ME = { country: 'India', school: 'NYU', city: 'New York', field: /\b(CS|computer|data|EECS|ECE)\b/i };
function overlap(s: SampleStudent): { score: number; why: string[] } {
  const why: [number, string][] = [];
  if (s.country === ME.country) why.push([3, 'Same home country']);
  if (s.school.startsWith(ME.school)) why.push([2, `Also at ${s.school}`]);
  if (s.city === ME.city) why.push([1.5, 'Also in New York']);
  if (ME.field.test(s.program)) why.push([1.2, 'Similar field']);
  if (s.cohort === 'incoming') why.push([0.5, 'Starting soon too']);
  return { score: why.reduce((a, [n]) => a + n, 0), why: why.sort((a, b) => b[0] - a[0]).map(([, w]) => w) };
}

/** Opening lines that fit the person; the member edits before saving. Never sent anywhere (sample profiles). */
function icebreakers(s: SampleStudent): string[] {
  const first = s.name.split(' ')[0];
  const out = [s.cohort === 'incoming' ? `Hi ${first}! I’m Rohan, starting MS CS at NYU Tandon this fall. When do you get to ${s.city}?`
    : s.cohort === 'prospective' ? `Hi ${first}! I’m Rohan, starting MS CS at NYU Tandon. Which schools are you looking at?`
    : `Hi ${first}! I’m Rohan, starting MS CS at NYU Tandon. How’s ${s.school} so far?`];
  if (s.tags.includes('Roommates') || s.tags.includes('Housing')) out.push(`Hey ${first}, are you still looking for housing or a roommate for ${s.intake}?`);
  if (s.cohort === 'prospective') out.push(`Hi ${first}! How are your applications going? Happy to share what worked for my I-20.`);
  if (s.cohort === 'alumni') out.push(`Hi ${first}, could I ask how you found your first job on ${s.stage}?`);
  if (s.country === ME.country) out.push(`Hey ${first}! I’m from Mumbai. Whereabouts in ${s.country} are you from?`);
  return out.slice(0, 3);
}

function SayHiSheet({ s, onClose }: { s: SampleStudent | null; onClose: () => void }) {
  const toast = useToast(), state = useCaravan();
  const [text, setText] = useState('');
  const options = s ? icebreakers(s) : [];
  const value = text || (s ? state.hellos[s.id]?.text ?? options[0] ?? '' : '');
  const close = () => { setText(''); onClose(); };
  return (
    <GlassSheet open={!!s} onClose={close} title={s ? `Say hi to ${s.name.split(' ')[0]}` : 'Say hi'} description="Pick an opener or write your own.">
      {s && (
        <form className="grid gap-3" onSubmit={async e => {
          e.preventDefault(); if (!value.trim()) return;
          await caravanStore.sayHi(s.id, value); close();
          toast(`Saved on this device. ${s.name.split(' ')[0]} is a sample profile, so nobody gets it.`);
        }}>
          <div role="group" aria-label="Openers" className="grid gap-2">
            {options.map(o => (
              <button key={o} type="button" aria-pressed={value === o} onClick={() => setText(o)}
                className={`rounded-xl border px-3 py-2.5 text-left text-[14px] transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${value === o ? 'border-white/40 bg-white/[0.08] text-ink' : 'border-white/10 text-ink-soft hover:border-white/25'}`}>{o}</button>
            ))}
          </div>
          <label className="grid gap-1 text-[13px] text-ink-faint">Your message
            <textarea value={value} onChange={e => setText(e.target.value)} rows={3} maxLength={500} className="field rounded-xl px-3 py-2 text-[15px] text-ink" />
          </label>
          <div className="flex items-center justify-between gap-3">
            <SampleTag />
            <button type="submit" className="btn-primary h-11 px-5" disabled={!value.trim()}>Save hello</button>
          </div>
        </form>
      )}
    </GlassSheet>
  );
}

function SampleCard({ s, why, onHi }: { s: SampleStudent; why?: string[]; onHi: () => void }) {
  const state = useCaravan(), toast = useToast();
  const requested = !!state.connections[s.id], hi = !!state.hellos[s.id];
  return (
    <article className="glass-card grid h-full content-start gap-3 rounded-xl2 p-4" aria-label={`${s.name}, sample profile`}>
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/[0.1] text-[14px] font-semibold text-ink">{s.name.split(' ').map(w => w[0]).join('')}</span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2"><span className="text-[16px] font-semibold text-ink">{s.name}</span><SampleTag /></p>
          <p className="text-[13px] text-ink-faint">{s.handle} · {s.program} @ {s.school}</p>
        </div>
      </div>
      <p className="text-[14px] text-ink-soft"><span aria-hidden className="mr-1">{s.flag}</span>{s.from} → <span aria-hidden className="mr-1">🇺🇸</span>{s.city}</p>
      <p className="flex flex-wrap gap-1.5">
        <span className="inline-flex h-6 items-center rounded-md bg-white/[0.1] px-2 text-[12px] font-semibold text-ink">{s.status}</span>
        {s.tags.map(t => <span key={t} className="inline-flex h-6 items-center rounded-md border border-white/15 px-2 text-[12px] text-ink-soft">{t}</span>)}
      </p>
      {why?.length ? <p className="text-[13px] text-ink-soft"><span className="sr-only">Why: </span>{why.slice(0, 2).join(' · ')}</p> : null}
      <div className="mt-auto grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={requested} className={requested ? 'btn-secondary h-11 justify-center font-semibold' : 'btn-primary h-11 justify-center'}
          onClick={async () => toast((await caravanStore.togglePeerConnect(s.id)) ? `Request saved on this device. ${s.name.split(' ')[0]} is a sample profile, so nobody is notified.` : 'Request withdrawn.')}>
          {requested ? <><Check size={16} aria-hidden />Requested</> : <><UserPlus size={16} aria-hidden />Connect</>}
        </button>
        <button type="button" onClick={onHi} aria-haspopup="dialog" className="btn-secondary h-11 justify-center font-medium">
          {hi ? <><Check size={16} aria-hidden />Said hi</> : <>Say hi <span aria-hidden>👋</span></>}
        </button>
      </div>
    </article>
  );
}

const SELECT = 'field h-11 min-w-0 rounded-xl px-3 text-[14px] text-ink';
const uniq = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b));
/** "Fall ’26" -> sortable 26.5; spring comes before fall in the same year. */
const termKey = (t: string) => Number(t.slice(-2)) + (t.startsWith('Fall') ? 0.5 : 0);

/** Signed out: sample students around the preview profile, labelled Sample. Connect and Say hi stay on this device. */
function SamplePeople() {
  const shell = useShell(), state = useCaravan();
  const [tab, setTab] = useState<Tab>('all'), [q, setQ] = useState(''), [same, setSame] = useState(false);
  const [school, setSchool] = useState(''), [country, setCountry] = useState(''), [intake, setIntake] = useState(''), [stage, setStage] = useState('');
  const [hi, setHi] = useState<SampleStudent | null>(null);
  const opts = useMemo(() => ({
    school: uniq(SAMPLE_STUDENTS.map(s => s.school)), country: uniq(SAMPLE_STUDENTS.map(s => s.country)),
    intake: [...new Set(SAMPLE_STUDENTS.map(s => s.intake))].sort((a, b) => termKey(a) - termKey(b)),
  }), []);
  const recs = useMemo(() => SAMPLE_STUDENTS.map(s => ({ s, ...overlap(s) })).filter(r => r.score >= 2).sort((a, b) => b.score - a.score).slice(0, 3), []);
  const mine = new Set([...Object.keys(state.connections), ...Object.keys(state.hellos)]).size;
  const list = useMemo(() => SAMPLE_STUDENTS.filter(s =>
    (tab === 'all' || (tab === 'mine' ? !!state.connections[s.id] || !!state.hellos[s.id] : s.cohort === tab)) &&
    (!same || s.country === ME.country) && (!school || s.school === school) && (!country || s.country === country) &&
    (!intake || s.intake === intake) && (!stage || s.stage === stage) &&
    (!q || `${s.name} ${s.handle} ${s.school} ${s.program} ${s.country} ${s.from} ${s.city} ${s.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase()))),
  [tab, q, same, school, country, intake, stage, state.connections, state.hellos]);
  const filtered = !!(tab !== 'all' || q || same || school || country || intake || stage);
  const reset = () => { setTab('all'); setQ(''); setSame(false); setSchool(''); setCountry(''); setIntake(''); setStage(''); };

  return (
    <div className="grid gap-6">
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-xl2 p-4">
        <p className="min-w-0 flex-1 text-[14px] text-ink-soft">These are sample profiles shown with the preview profile ({PREVIEW_PERSONA.name}). Sign in to see and connect with real Caravan members.</p>
        <button type="button" onClick={() => shell.openSignIn()} className="btn-primary h-11 px-5">Sign in</button>
      </div>

      {recs.length > 0 && (
        <section aria-labelledby="recs-h" className="grid gap-3">
          <h2 id="recs-h" className="text-[17px] font-semibold tracking-display text-ink">Recommended for you</h2>
          <ul className="grid gap-3 md:grid-cols-3" aria-label="Recommended students">
            {recs.map(r => <li key={r.s.id}><SampleCard s={r.s} why={r.why} onHi={() => setHi(r.s)} /></li>)}
          </ul>
        </section>
      )}

      <InviteBanner />

      <section aria-labelledby="find-h" className="grid gap-3">
        <h2 id="find-h" className="text-[17px] font-semibold tracking-display text-ink">Find students</h2>
        <SearchField value={q} onChange={setQ} label="Search students" placeholder="Search by name, @handle, school, major or country" />
        {SHOW_FILTER_PILLS && (
          <div role="group" aria-label="Cohort" className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {TABS.map(t => <Chip key={t.k} on={tab === t.k} onClick={() => setTab(t.k)}>{t.label}</Chip>)}
            <Chip on={same} onClick={() => setSame(!same)}>Same home country</Chip>
            <Chip on={tab === 'mine'} onClick={() => setTab(tab === 'mine' ? 'all' : 'mine')}>Your requests ({mine})</Chip>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <label className="grid gap-1 text-[12px] text-ink-faint">University
            <select value={school} onChange={e => setSchool(e.target.value)} className={SELECT}><option value="">Any</option>{opts.school.map(o => <option key={o}>{o}</option>)}</select>
          </label>
          <label className="grid gap-1 text-[12px] text-ink-faint">Home country
            <select value={country} onChange={e => setCountry(e.target.value)} className={SELECT}><option value="">Any</option>{opts.country.map(o => <option key={o}>{o}</option>)}</select>
          </label>
          <label className="grid gap-1 text-[12px] text-ink-faint">Intake term
            <select value={intake} onChange={e => setIntake(e.target.value)} className={SELECT}><option value="">Any</option>{opts.intake.map(o => <option key={o}>{o}</option>)}</select>
          </label>
          <label className="grid gap-1 text-[12px] text-ink-faint">Visa stage
            <select value={stage} onChange={e => setStage(e.target.value)} className={SELECT}><option value="">Any</option>{VISA_STAGES.map(o => <option key={o}>{o}</option>)}</select>
          </label>
        </div>
        <p className="text-sm text-ink-soft" aria-live="polite">
          <span className="tabular-nums">{list.length}</span> of <span className="tabular-nums">{SAMPLE_STUDENTS.length}</span> sample students
          {filtered && <> · <button type="button" onClick={reset} className="min-h-11 font-medium text-ink underline decoration-white/30 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Reset filters</button></>}
        </p>
        {list.length ? (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Sample students">
            {list.map(s => <li key={s.id}><SampleCard s={s} onHi={() => setHi(s)} /></li>)}
          </ul>
        ) : <Empty action={<LinkBtn onClick={reset}>Reset filters</LinkBtn>}>{tab === 'mine' ? 'You haven’t connected with anyone yet.' : 'No sample students match.'}</Empty>}
      </section>
      <SayHiSheet s={hi} onClose={() => setHi(null)} />
    </div>
  );
}

/**
 * People (Dec 16, 2026, Caravan v3), Optml-style find and invite. Signed in: Caravan's real member directory and connection
 * flow (the existing People page: student_directory, send/respond_connection_request, messages) plus the invite banner.
 * Signed out: sample students, labelled Sample, with Recommended, cohort and facet filters, Connect and Say hi; every
 * request, hello and invite is kept in caravanStore (caravan_v3_state), ready to move to Workers / D1.
 */
export function PeopleHub() {
  const session = useSession();
  if (session) return (
    <div className="grid gap-4">
      <PeoplePage />
      <div className="mx-auto w-full max-w-5xl"><InviteBanner /></div>
    </div>
  );
  return (
    <div className="grid gap-5">
      <PageHeader title="People" intro="Find incoming, current and prospective international students, and alumni who’ve been through it.">
        <InviteButton />
      </PageHeader>
      <SamplePeople />
    </div>
  );
}
