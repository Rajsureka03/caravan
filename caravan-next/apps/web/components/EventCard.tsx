'use client';
import { useState } from 'react';
import type { CaravanEvent, Ranked } from '@caravan/shared';
import { api } from '@/lib/api';
import { AnimatePresence, motion } from 'framer-motion';
import { Reasons } from './Reasons';
import { tap } from './motion/primitives';

const KIND: Record<string, string> = { campus: 'Campus', neighborhood: 'Neighborhood', cultural: 'Cultural', city_integration: 'City know-how', career: 'Career', sports: 'Sports', social: 'Social' };

function when(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function EventCard({ r, topicLabel }: { r: Ranked<CaravanEvent>; topicLabel: (id: string) => string }) {
  const e = r.item; const [going, setGoing] = useState(false); const [busy, setBusy] = useState(false);
  const d = new Date(e.startsAt);
  return (
    <article className="glass glass-hover flex gap-4 rounded-xl2 p-4 sm:p-5">
      <div className="flex w-14 shrink-0 flex-col items-center self-start rounded-xl border border-white/10 bg-brand-soft py-2 text-brand-ink" aria-hidden>
        <span className="text-xs font-semibold text-ink-soft">{d.toLocaleString(undefined, { month: 'short' })}</span>
        <span className="mt-0.5 text-2xl font-semibold leading-none tabular-nums tracking-display">{d.getDate()}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-ink-faint [overflow-wrap:anywhere]">
          {KIND[e.kind] ?? e.kind}{e.costUsd === 0 ? ' · Free' : ` · $${e.costUsd}`}{e.audience === 'campus' ? ' · Your campus only' : ''}
        </p>
        <h3 className="mt-0.5 text-[17px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{e.title}</h3>
        <p className="mt-0.5 text-sm text-ink-soft [overflow-wrap:anywhere]">
          <time dateTime={e.startsAt}>{when(e.startsAt)}</time>
          {e.venueName ? ` · ${e.venueName}` : ''}
          {e.precision !== 'exact' ? ' (approximate area)' : ''}
        </p>
        {e.topics.length > 0 && <p className="mt-1 text-xs text-ink-faint">{e.topics.map(topicLabel).join(' · ')}</p>}
        <Reasons reasons={r.reasons} />
        <div className="mt-3 flex flex-wrap gap-2">
          <motion.button type="button" disabled={busy || going} aria-pressed={going} aria-busy={busy} whileTap={busy || going ? undefined : tap}
            onClick={async () => { setBusy(true); try { await api.interact('event', e.id, 'rsvp'); setGoing(true); } finally { setBusy(false); } }}
            className={`btn-primary ${going ? 'disabled:border-brand/40 disabled:bg-brand-fill disabled:text-ink disabled:opacity-100' : ''}`}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={going ? 'g' : busy ? 'b' : 'i'} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.18 }}>
                {going ? 'Going ✓' : 'I’m going'}
              </motion.span>
            </AnimatePresence>
          </motion.button>
          <motion.button type="button" whileTap={tap} onClick={() => api.interact('event', e.id, 'save')} className="btn-secondary">Save</motion.button>
        </div>
      </div>
    </article>
  );
}
