'use client';
import { useState } from 'react';
import type { Facets, FeedSort, LifeStage } from '@caravan/shared';
import { toggleFacet } from '@caravan/shared';
import type { Catalog } from '@/lib/api';
import { Chip } from './Chip';

const STAGES: [LifeStage, string][] = [['pre_arrival', 'Before arrival'], ['current_student', 'Student'], ['early_career', 'Early career']];
const SORTS: [FeedSort, string][] = [['relevance', 'For you'], ['nearby', 'Nearby'], ['recent', 'Newest'], ['trusted', 'Most trusted']];

/**
 * Composable filters. Quick topics are always one tap away; everything else sits behind "More filters" so the default
 * view stays scannable. Every facet is independent: topics + lenses + stage + distance combine freely.
 */
export function FacetBar({ facets, onChange, onReset, catalog, quickTopics, view }: {
  facets: Facets; onChange: (f: Facets) => void; onReset: () => void; catalog?: Catalog; quickTopics: string[]; view: 'feed' | 'events';
}) {
  const [open, setOpen] = useState(false);
  const active = facets.topics.length + facets.lenses.length + facets.stages.length + (facets.radiusKm ? 1 : 0) + (facets.freeOnly ? 1 : 0) + (facets.maxTransitMin ? 1 : 0);
  const topicLabel = (id: string) => catalog?.topics.find(t => t.id === id)?.label ?? id;

  return (
    <div className="sticky top-0 z-10 -mx-4 border-b border-paper-line bg-paper/95 px-4 pb-3 pt-3 backdrop-blur">
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor="sort">Sort</label>
        <select id="sort" value={facets.sort} onChange={e => onChange({ ...facets, sort: e.target.value as FeedSort })}
          className="h-9 rounded-full border border-paper-line bg-paper-card px-3 text-sm font-medium text-ink">
          {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls="more-filters"
          className="h-9 rounded-full border border-paper-line bg-paper-card px-3 text-sm font-medium text-ink hover:border-ink-faint">
          More filters{active ? ` · ${active}` : ''}
        </button>
        {active > 0 && <button type="button" onClick={onReset} className="ml-auto text-sm font-medium text-brand underline-offset-2 hover:underline">Clear</button>}
      </div>

      <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label="Topics">
        {[...new Set([...facets.topics, ...quickTopics])].map(t => (
          <Chip key={t} on={facets.topics.includes(t)} onClick={() => onChange(toggleFacet(facets, 'topics', t))}>{topicLabel(t)}</Chip>
        ))}
      </div>

      {open && (
        <div id="more-filters" className="mt-3 grid gap-4 rounded-xl2 border border-paper-line bg-paper-card p-4">
          <fieldset>
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-faint">All topics</legend>
            <div className="flex flex-wrap gap-2">
              {catalog?.topics.filter(t => !t.parentId).map(t => (
                <div key={t.id} className="flex flex-wrap gap-2">
                  <Chip on={facets.topics.includes(t.id)} onClick={() => onChange(toggleFacet(facets, 'topics', t.id))}>{t.label}</Chip>
                  {catalog.topics.filter(c => c.parentId === t.id).map(c => (
                    <Chip key={c.id} on={facets.topics.includes(c.id)} onClick={() => onChange(toggleFacet(facets, 'topics', c.id))}>{c.label}</Chip>
                  ))}
                </div>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-faint">Context lenses</legend>
            <p className="mb-2 text-xs text-ink-soft">Optional. Narrows to things that fit a situation, like a holiday or a housing need. Nobody sees which you pick.</p>
            <div className="flex flex-wrap gap-2">
              {catalog?.lenses.map(l => (
                <Chip key={l.id} tone="warm" on={facets.lenses.includes(l.id)} onClick={() => onChange(toggleFacet(facets, 'lenses', l.id))} title={l.description ?? undefined}>{l.label}</Chip>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-faint">Life stage</legend>
            <div className="flex flex-wrap gap-2">
              {STAGES.map(([v, l]) => <Chip key={v} on={facets.stages.includes(v)} onClick={() => onChange(toggleFacet(facets, 'stages', v))}>{l}</Chip>)}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-ink">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-faint">Distance</span>
              <select value={facets.near === 'metro' ? 'metro' : String(facets.radiusKm ?? '')}
                onChange={e => { const v = e.target.value; onChange(v === 'metro' ? { ...facets, near: 'metro', radiusKm: undefined } : { ...facets, near: undefined, radiusKm: v ? Number(v) : undefined }); }}
                className="h-10 w-full rounded-lg border border-paper-line bg-paper px-3">
                <option value="">My usual range</option><option value="2">Within 2 km</option><option value="5">Within 5 km</option>
                <option value="15">Within 15 km</option><option value="metro">Anywhere in my city</option>
              </select>
            </label>
            {view === 'events' && (
              <label className="text-sm text-ink">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-faint">Transit time from campus</span>
                <select value={String(facets.maxTransitMin ?? '')} onChange={e => onChange({ ...facets, maxTransitMin: e.target.value ? Number(e.target.value) : undefined })}
                  className="h-10 w-full rounded-lg border border-paper-line bg-paper px-3">
                  <option value="">Any</option><option value="15">Up to 15 min</option><option value="30">Up to 30 min</option><option value="45">Up to 45 min</option>
                </select>
              </label>
            )}
          </div>
          {view === 'events' && (
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={!!facets.freeOnly} onChange={e => onChange({ ...facets, freeOnly: e.target.checked || undefined })} className="h-4 w-4 accent-brand" />
              Free events only
            </label>
          )}
        </div>
      )}
    </div>
  );
}
