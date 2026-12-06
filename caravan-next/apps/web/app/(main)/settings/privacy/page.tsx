'use client';
import { useEffect, useState } from 'react';
import type { ProfileField, Visibility } from '@caravan/shared';
import { api, type Privacy } from '@/lib/api';
import { labelMaps, useAsync, useCatalog } from '@/lib/hooks';
import { VisibilitySelect } from '@/components/VisibilitySelect';
import { ErrorBox, Skeleton } from '@/components/States';

const FIELDS: [ProfileField, string][] = [
  ['home_country', 'Home country'], ['home_region', 'Home city / region'], ['program', 'Program'], ['campus_id', 'School'],
  ['arrival_term', 'Arrival term'], ['languages', 'Languages'], ['bio', 'Bio'], ['pronouns', 'Pronouns'],
];

export default function PrivacyPage() {
  const cat = useCatalog(), L = labelMaps(cat.data), res = useAsync(() => api.privacy(), []);
  const [p, setP] = useState<Privacy | null>(null); const [saved, setSaved] = useState('');
  useEffect(() => { if (res.data) setP(res.data); }, [res.data]);

  async function save(patch: Partial<Privacy>, msg = 'Saved') {
    setP(cur => (cur ? { ...cur, ...patch } : cur));
    try { setP(await api.setPrivacy(patch)); setSaved(msg); } catch { setSaved('Couldn’t save. Try again.'); }
    setTimeout(() => setSaved(''), 2000);
  }
  if (res.loading) return <Skeleton rows={3} />;
  if (res.error || !p) return <ErrorBox error={res.error ?? new Error('not loaded')} retry={res.reload} />;
  const fv = (f: ProfileField): Visibility => p.fieldVisibility[f] ?? 'private';

  return (
    <>
      <h1 className="mt-4 text-2xl font-bold">Privacy & context</h1>
      <p className="text-sm text-ink-soft">You decide who sees each detail. Your exact location is never shown; others see a rough distance at most.</p>
      <p role="status" className="h-5 text-sm font-medium text-brand">{saved}</p>

      <section className="mt-2 rounded-xl2 border border-paper-line bg-paper-card p-4" aria-labelledby="vis-h">
        <h2 id="vis-h" className="font-semibold">Who can see my profile details</h2>
        <div className="mt-2 divide-y divide-paper-line">
          {FIELDS.map(([f, label]) => (
            <VisibilitySelect key={f} id={'f-' + f} label={label} value={fv(f)} onChange={v => save({ fieldVisibility: { ...p.fieldVisibility, [f]: v } })} />
          ))}
        </div>
      </section>

      <section className="mt-4 rounded-xl2 border border-paper-line bg-paper-card p-4" aria-labelledby="loc-h">
        <h2 id="loc-h" className="font-semibold">Location</h2>
        <label className="mt-2 flex items-center justify-between gap-3 text-sm">
          <span>Use my location at this level for nearby events</span>
          <select value={p.homePrecision} onChange={e => save({ homePrecision: e.target.value as Privacy['homePrecision'] })} className="h-9 rounded-lg border border-paper-line bg-paper px-2">
            <option value="neighborhood">Neighborhood</option><option value="campus">Campus</option><option value="metro">City only</option>
          </select>
        </label>
        <label className="mt-3 flex items-center justify-between gap-3 text-sm">
          <span>Show me in People suggestions</span>
          <input type="checkbox" checked={p.discoverable} onChange={e => save({ discoverable: e.target.checked })} className="h-5 w-5 accent-brand" />
        </label>
      </section>

      <section className="mt-4 rounded-xl2 border border-paper-line bg-paper-card p-4" aria-labelledby="lens-h">
        <h2 id="lens-h" className="font-semibold">Context lenses</h2>
        <p className="text-sm text-ink-soft">Each one has its own switches. “Tune my feed” is just for you. “Use for matching” only helps when the other person turned it on too.</p>
        <ul className="mt-3 grid gap-3">
          {p.lenses.map((l, i) => {
            const upd = (x: Partial<typeof l>) => save({ lenses: p.lenses.map((y, j) => (j === i ? { ...y, ...x } : y)) });
            return (
              <li key={l.lensId} className="rounded-xl border border-paper-line p-3">
                <p className="font-medium">{L.lens(l.lensId)}</p>
                <VisibilitySelect id={'l-' + l.lensId} label="Who can see it" value={l.visibility} onChange={v => upd({ visibility: v })} />
                <label className="flex items-center justify-between py-1 text-sm"><span>Tune my feed</span>
                  <input type="checkbox" checked={l.useForFeed} onChange={e => upd({ useForFeed: e.target.checked })} className="h-5 w-5 accent-brand" /></label>
                <label className="flex items-center justify-between py-1 text-sm"><span>Use for matching</span>
                  <input type="checkbox" checked={l.useForMatching} disabled={l.visibility === 'private'} onChange={e => upd({ useForMatching: e.target.checked })} className="h-5 w-5 accent-brand" /></label>
                {l.visibility === 'private' && <p className="text-xs text-ink-faint">Share it with someone first to use it for matching.</p>}
              </li>
            );
          })}
          {!p.lenses.length && <li className="text-sm text-ink-soft">No lenses yet. You can add them from the filters on Feed or Events.</li>}
        </ul>
      </section>

      <section className="mt-4 rounded-xl2 border border-paper-line bg-paper-card p-4" aria-labelledby="int-h">
        <h2 id="int-h" className="font-semibold">Interests</h2>
        <div className="mt-1 divide-y divide-paper-line">
          {p.interests.map((it, i) => (
            <VisibilitySelect key={it.interestId} id={'i-' + it.interestId} label={L.interest(it.interestId)} value={it.visibility}
              onChange={v => save({ interests: p.interests.map((y, j) => (j === i ? { ...y, visibility: v } : y)) })} />
          ))}
        </div>
      </section>
      <SourcesSection />
    </>
  );
}

function SourcesSection() {
  const res = useAsync(() => api.sources(), []);
  const [on, setOn] = useState<Record<string, boolean>>({});
  if (!res.data) return null;
  return (
    <section className="mt-4 rounded-xl2 border border-paper-line bg-paper-card p-4" aria-labelledby="src-h">
      <h2 id="src-h" className="font-semibold">Feed sources</h2>
      <p className="text-sm text-ink-soft">Curated sources you’ve opted into. Peer posts always show; turn sources on or off here.</p>
      <ul className="mt-2 divide-y divide-paper-line">
        {res.data.sources.map(s => {
          const enabled = on[s.id] ?? s.enabled;
          return (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span><span className="font-medium">{s.name}</span>{s.trust >= 0.9 && <span className="ml-2 rounded bg-brand-soft px-1.5 py-0.5 text-xs font-semibold text-brand-ink">Verified</span>}</span>
              <input type="checkbox" aria-label={`Show ${s.name}`} checked={enabled} className="h-5 w-5 accent-brand"
                onChange={e => { setOn(o => ({ ...o, [s.id]: e.target.checked })); void api.setSource(s.id, e.target.checked); }} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
