'use client';
import { useMemo, useState } from 'react';
import { Check, Hand, UserPlus } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { useShell } from '@/components/shell/Shell';
import { useToast } from '@/components/shell/Toast';
import { Empty, LinkBtn, PageHeader, SearchField } from '@/components/features/common';
import { PeoplePage } from '@/components/features/PeoplePage';
import { useSession } from '@/lib/auth';
import { caravanStore, useCaravan } from '@/lib/caravanStore';
import { PREVIEW_PERSONA, SAMPLE_STUDENTS, type Cohort, type SampleStudent } from '@/lib/samples/social';
import { SampleTag } from '../SampleTag';
import { InviteButton } from './InviteSheet';

type Tab = 'all' | Cohort;
const TABS: { k: Tab; label: string }[] = [
  { k: 'all', label: 'All' }, { k: 'incoming', label: 'Incoming' }, { k: 'current', label: 'Current students' },
  { k: 'prospective', label: 'Prospective' }, { k: 'alumni', label: 'Alumni & mentors' },
];

function SampleCard({ s }: { s: SampleStudent }) {
  const state = useCaravan(), toast = useToast();
  const requested = !!state.connections[s.id], waved = state.waves.includes(s.id);
  return (
    <article className="glass-card grid gap-3 rounded-xl2 p-4" aria-label={`${s.name}, sample profile`}>
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/[0.1] text-[14px] font-semibold text-ink">{s.name.split(' ').map(w => w[0]).join('')}</span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2"><span className="text-[16px] font-semibold text-ink">{s.name}</span><SampleTag /></p>
          <p className="text-[13px] text-ink-faint">{s.handle} · {s.program} @ {s.school}</p>
        </div>
      </div>
      <p className="text-[14px] text-ink-soft"><span aria-hidden>{s.flag}</span> {s.from} → {s.city}</p>
      <p className="flex flex-wrap gap-1.5">
        <span className="inline-flex h-6 items-center rounded-md bg-white/[0.1] px-2 text-[12px] font-semibold text-ink">{s.status}</span>
        {s.tags.map(t => <span key={t} className="inline-flex h-6 items-center rounded-md border border-white/15 px-2 text-[12px] text-ink-soft">{t}</span>)}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={requested} className={requested ? 'btn-secondary h-11 justify-center font-semibold' : 'btn-primary h-11 justify-center'}
          onClick={async () => toast((await caravanStore.togglePeerConnect(s.id)) ? `Request saved on this device. ${s.name.split(' ')[0]} is a sample profile, so nobody is notified.` : 'Request withdrawn.')}>
          {requested ? <><Check size={16} aria-hidden />Requested</> : <><UserPlus size={16} aria-hidden />Connect</>}
        </button>
        <button type="button" aria-pressed={waved} disabled={waved} className="btn-secondary h-11 justify-center font-medium"
          onClick={async () => { await caravanStore.waveAtPeer(s.id); toast('Wave saved on this device (sample profile).'); }}>
          <Hand size={16} aria-hidden />{waved ? 'Waved' : 'Wave'}
        </button>
      </div>
    </article>
  );
}

/** Signed out: sample students around the preview profile, labelled Sample. Connect and Wave stay on this device. */
function SamplePeople() {
  const shell = useShell();
  const [tab, setTab] = useState<Tab>('all'), [q, setQ] = useState(''), [same, setSame] = useState(false);
  const list = useMemo(() => SAMPLE_STUDENTS.filter(s =>
    (tab === 'all' || s.cohort === tab) && (!same || s.country === 'India') &&
    (!q || `${s.name} ${s.school} ${s.program} ${s.country} ${s.city} ${s.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase()))), [tab, q, same]);
  return (
    <div className="grid gap-4">
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-xl2 p-4">
        <p className="text-[14px] text-ink-soft">These are sample profiles shown with the preview profile ({PREVIEW_PERSONA.name}). Sign in to see and connect with real Caravan members.</p>
        <button type="button" onClick={() => shell.openSignIn()} className="btn-primary h-11 px-5">Sign in</button>
      </div>
      <SearchField value={q} onChange={setQ} label="Search students" placeholder="Search by name, school, major or country" />
      <div role="group" aria-label="Cohort" className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map(t => <Chip key={t.k} on={tab === t.k} onClick={() => setTab(t.k)}>{t.label}</Chip>)}
        <Chip on={same} onClick={() => setSame(!same)}>Same home country</Chip>
      </div>
      {list.length ? (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Sample students">
          {list.map(s => <li key={s.id}><SampleCard s={s} /></li>)}
        </ul>
      ) : <Empty action={<LinkBtn onClick={() => { setTab('all'); setQ(''); setSame(false); }}>Reset filters</LinkBtn>}>No sample students match.</Empty>}
    </div>
  );
}

/**
 * People (Dec 16, 2026, Caravan v3). Signed in: Caravan's real member directory and connection flow (the existing People
 * page: student_directory, send/respond_connection_request, messages). Signed out: sample students, labelled Sample.
 */
export function PeopleHub() {
  const session = useSession();
  if (session) return (
    <div className="grid gap-3">
      <PeoplePage />
      <div className="mx-auto flex w-full max-w-5xl justify-end"><InviteButton /></div>
    </div>
  );
  return (
    <div className="grid gap-5">
      <PageHeader title="People" intro="Meet incoming, current and prospective international students and alumni.">
        <InviteButton />
      </PageHeader>
      <SamplePeople />
    </div>
  );
}
