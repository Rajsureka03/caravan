'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Facets, FeedSort, LifeStage } from '@caravan/shared';
import { toggleFacet } from '@caravan/shared';
import type { Catalog } from '@/lib/api';
import { Chip } from './Chip';
import { hud, tap } from './motion/primitives';

const STAGES: [LifeStage, string][] = [['pre_arrival', 'Before arrival'], ['current_student', 'Student'], ['early_career', 'Early career']];
const SORTS: [FeedSort, string][] = [['relevance', 'For you'], ['nearby', 'Nearby'], ['recent', 'Newest'], ['trusted', 'Most trusted']];

/**
 * Composable filters. Quick topics are always one tap away; everything else sits behind "More filters" so the default
 * view stays scannable. Every facet is independent: topics + lenses + stage + distance combine freely.
 */
export function FacetBar({ facets, onChange, onReset, catalog, quickTopics, view, sticky = true, idBase = view }: {
  facets: Facets; onChange: (f: Facets) => void; onReset: () => void; catalog?: Catalog; quickTopics: string[]; view: 'feed' | 'events';
  /** Inside an Ask Caravan answer the bar scrolls with the answer (no sticking), and ids carry the answer's id. */
  sticky?: boolean; idBase?: string;
}) {
  const [open, setOpen] = useState(false);
  const active = facets.topics.length + facets.lenses.length + facets.stages.length + (facets.radiusKm ? 1 : 0) + (facets.freeOnly ? 1 : 0) + (facets.maxTransitMin ? 1 : 0);
  const topicLabel = (id: string) => catalog?.topics.find(t => t.id === id)?.label ?? id;

  return (
    <div className={sticky ? 'glass-bar sticky top-0 z-10 -mx-4 border-b px-4 pb-3 pt-3' : 'grid gap-0 pb-1'}>
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor={`${idBase}-sort`}>Sort</label>
        <select id={`${idBase}-sort`} value={facets.sort} onChange={e => onChange({ ...facets, sort: e.target.value as FeedSort })}
          className="field h-11 rounded-full px-4 text-sm font-medium">
          {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <motion.button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={`${idBase}-more-filters`} whileTap={tap}
          className="btn-secondary h-11 px-4 font-medium">
          More filters
          <AnimatePresence initial={false} mode="popLayout">
            {active > 0 && <motion.span key={active} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 6, opacity: 0 }} transition={{ duration: 0.16 }}
              className="grid h-6 min-w-6 place-items-center rounded-full bg-brand px-1.5 text-xs tabular-nums text-zinc-950">{active}</motion.span>}
          </AnimatePresence>
        </motion.button>
        {active > 0 && <button type="button" onClick={onReset} className="ml-auto inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Clear</button>}
      </div>

      {/* Quick topics: off phones unless one is on (every topic is also under More filters, which shows the count). */}
      <div className={`-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${facets.topics.length ? '' : 'max-sm:hidden'}`} role="group" aria-label="Topics">
        {[...new Set([...facets.topics, ...quickTopics])].map(t => (
          <Chip key={t} on={facets.topics.includes(t)} onClick={() => onChange(toggleFacet(facets, 'topics', t))}>{topicLabel(t)}</Chip>
        ))}
      </div>

      <AnimatePresence initial={false}>
      {open && (
        <motion.div id={`${idBase}-more-filters`} key="more" initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.98 }} transition={hud}
          className="glass-float mt-3 grid max-h-[60dvh] origin-top gap-5 overflow-y-auto overscroll-contain rounded-xl2 p-4">
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold text-ink-soft">All topics</legend>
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
            <legend className="mb-1 text-[13px] font-semibold text-ink-soft">Context lenses</legend>
            <p className="mb-2 text-xs text-ink-soft">Optional. Narrows to things that fit a situation, like a holiday or a housing need. Nobody sees which you pick.</p>
            <div className="flex flex-wrap gap-2">
              {catalog?.lenses.map(l => (
                <Chip key={l.id} tone="warm" on={facets.lenses.includes(l.id)} onClick={() => onChange(toggleFacet(facets, 'lenses', l.id))} title={l.description ?? undefined}>{l.label}</Chip>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold text-ink-soft">Life stage</legend>
            <div className="flex flex-wrap gap-2">
              {STAGES.map(([v, l]) => <Chip key={v} on={facets.stages.includes(v)} onClick={() => onChange(toggleFacet(facets, 'stages', v))}>{l}</Chip>)}
            </div>
          </fieldset>
          <div className="grid gap-3">
            <label className="text-sm text-ink">
              <span className="mb-1 block text-[13px] font-semibold text-ink-soft">Distance</span>
              <select value={facets.near === 'metro' ? 'metro' : String(facets.radiusKm ?? '')}
                onChange={e => { const v = e.target.value; onChange(v === 'metro' ? { ...facets, near: 'metro', radiusKm: undefined } : { ...facets, near: undefined, radiusKm: v ? Number(v) : undefined }); }}
                className="field h-11 w-full px-3">
                <option value="">My usual range</option><option value="2">Within 2 km</option><option value="5">Within 5 km</option>
                <option value="15">Within 15 km</option><option value="metro">Anywhere in my city</option>
              </select>
            </label>
            {view === 'events' && (
              <label className="text-sm text-ink">
                <span className="mb-1 block text-[13px] font-semibold text-ink-soft">Transit time from campus</span>
                <select value={String(facets.maxTransitMin ?? '')} onChange={e => onChange({ ...facets, maxTransitMin: e.target.value ? Number(e.target.value) : undefined })}
                  className="field h-11 w-full px-3">
                  <option value="">Any</option><option value="15">Up to 15 min</option><option value="30">Up to 30 min</option><option value="45">Up to 45 min</option>
                </select>
              </label>
            )}
          </div>
          {view === 'events' && (
            <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
              <input type="checkbox" checked={!!facets.freeOnly} onChange={e => onChange({ ...facets, freeOnly: e.target.checked || undefined })} className="check" />
              Free events only
            </label>
          )}
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
