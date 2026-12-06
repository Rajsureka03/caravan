'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { LifeStage } from '@caravan/shared';
import { api, ApiError } from '@/lib/api';
import { useCatalog } from '@/lib/hooks';
import { Chip } from '@/components/Chip';

/**
 * Three high-signal inputs, one screen each: stage, place, interests. Lenses are an optional extra on the last step,
 * start private, and can be skipped. Everything else (privacy, sources, languages) can wait until later.
 */
const STAGES: { v: LifeStage; t: string; d: string }[] = [
  { v: 'pre_arrival', t: 'I’m getting ready to arrive', d: 'Visas, housing, what to pack, who else is coming' },
  { v: 'current_student', t: 'I’m studying here now', d: 'Events, people, CPT/OPT, subleases' },
  { v: 'early_career', t: 'I’ve graduated / I’m working', d: 'OPT, H-1B, relocation, staying connected' },
];

export default function Onboarding() {
  const router = useRouter(), cat = useCatalog();
  const [step, setStep] = useState(0);
  const [stage, setStage] = useState<LifeStage | null>(null);
  const [campusId, setCampusId] = useState(''); const [metroId, setMetroId] = useState('');
  const [interests, setInterests] = useState<string[]>([]); const [lenses, setLenses] = useState<string[]>([]);
  const [q, setQ] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);

  const campuses = useMemo(() => (cat.data?.campuses ?? []).filter(c => !q || c.name.toLowerCase().includes(q.toLowerCase())), [cat.data, q]);
  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  const canNext = step === 0 ? !!stage : step === 1 ? !!metroId : interests.length >= 3;

  async function finish() {
    setBusy(true); setErr('');
    try { await api.onboard({ lifeStage: stage!, metroId, campusId: campusId || null, interests, lenses }); router.push('/feed'); }
    catch (e) { setErr(e instanceof ApiError && e.code === 'pick_three_interests' ? 'Pick at least three interests.' : 'Couldn’t save that. Try again.'); }
    finally { setBusy(false); }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-8">
      <p className="text-sm font-semibold text-brand">Step {step + 1} of 3</p>
      <div className="mt-2 h-1.5 rounded-full bg-paper-line" aria-hidden><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${((step + 1) / 3) * 100}%` }} /></div>

      {step === 0 && (
        <section className="mt-8" aria-labelledby="s0">
          <h1 id="s0" className="text-2xl font-bold">Where are you in your journey?</h1>
          <div className="mt-5 grid gap-3" role="radiogroup" aria-labelledby="s0">
            {STAGES.map(s => (
              <button key={s.v} type="button" role="radio" aria-checked={stage === s.v} onClick={() => setStage(s.v)}
                className={`rounded-xl2 border p-4 text-left transition ${stage === s.v ? 'border-brand bg-brand-soft' : 'border-paper-line bg-paper-card hover:border-ink-faint'}`}>
                <span className="block font-semibold">{s.t}</span><span className="text-sm text-ink-soft">{s.d}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="mt-8" aria-labelledby="s1">
          <h1 id="s1" className="text-2xl font-bold">Which school or city?</h1>
          <p className="mt-1 text-sm text-ink-soft">We use this for nearby events. Your exact location is never shown to anyone.</p>
          <label htmlFor="school" className="sr-only">Search schools</label>
          <input id="school" value={q} onChange={e => setQ(e.target.value)} placeholder="Search your school" autoComplete="off"
            className="mt-4 h-11 w-full rounded-xl border border-paper-line bg-paper-card px-4" />
          <ul className="mt-3 grid gap-2">
            {campuses.slice(0, 8).map(c => (
              <li key={c.id}><button type="button" aria-pressed={campusId === c.id} onClick={() => { setCampusId(c.id); setMetroId(c.metroId); }}
                className={`w-full rounded-xl border px-4 py-3 text-left ${campusId === c.id ? 'border-brand bg-brand-soft' : 'border-paper-line bg-paper-card'}`}>
                <span className="font-medium">{c.name}</span> <span className="text-sm text-ink-soft">· {cat.data?.metros.find(m => m.id === c.metroId)?.name}</span>
              </button></li>
            ))}
          </ul>
          <p className="mt-5 text-sm font-medium">Not tied to a campus? Pick a city:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {cat.data?.metros.map(m => <Chip key={m.id} on={!campusId && metroId === m.id} onClick={() => { setCampusId(''); setMetroId(m.id); }}>{m.name}</Chip>)}
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="mt-8" aria-labelledby="s2">
          <h1 id="s2" className="text-2xl font-bold">Pick 3 or more things you’re into</h1>
          <p className="mt-1 text-sm text-ink-soft">This is how we find your people. {interests.length}/3 picked.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {cat.data?.interests.map(i => <Chip key={i.id} on={interests.includes(i.id)} onClick={() => toggle(interests, setInterests, i.id)}>{i.label}</Chip>)}
          </div>
          <details className="mt-6 rounded-xl2 border border-paper-line bg-paper-card p-4">
            <summary className="cursor-pointer font-semibold">Optional: add context <span className="font-normal text-ink-soft">(private by default)</span></summary>
            <p className="mt-2 text-sm text-ink-soft">These quietly tune your feed, like holiday seasons or housing needs. Only you see them unless you choose to share in Privacy.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {cat.data?.lenses.map(l => <Chip key={l.id} tone="warm" on={lenses.includes(l.id)} onClick={() => toggle(lenses, setLenses, l.id)} title={l.description ?? undefined}>{l.label}</Chip>)}
            </div>
          </details>
        </section>
      )}

      {err && <p role="alert" className="mt-4 text-sm font-medium text-warm">{err}</p>}
      <div className="mt-auto flex gap-3 pt-8">
        {step > 0 && <button type="button" onClick={() => setStep(s => s - 1)} className="h-12 rounded-full border border-paper-line px-6 font-semibold">Back</button>}
        <button type="button" disabled={!canNext || busy} onClick={() => (step < 2 ? setStep(s => s + 1) : finish())}
          className="h-12 flex-1 rounded-full bg-brand font-semibold text-white disabled:opacity-50">{step < 2 ? 'Continue' : busy ? 'Saving…' : 'Show me my feed'}</button>
      </div>
    </main>
  );
}
