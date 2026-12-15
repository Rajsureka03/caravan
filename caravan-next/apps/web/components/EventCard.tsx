'use client';
import { useState } from 'react';
import type { CaravanEvent, Ranked } from '@caravan/shared';
import { api } from '@/lib/api';
import { AnimatePresence, motion } from 'framer-motion';
import { Reasons } from './Reasons';
import { tap } from './motion/primitives';
import { GlassLift, SpatialGlassCard } from './glass/SpatialGlassCard';
import { useSaved } from '@/lib/saved';
import { useToast } from './shell/Toast';

const KIND: Record<string, string> = { campus: 'Campus', neighborhood: 'Neighborhood', cultural: 'Cultural', city_integration: 'City know-how', career: 'Career', sports: 'Sports', social: 'Social' };

function when(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function EventCard({ r, topicLabel }: { r: Ranked<CaravanEvent>; topicLabel: (id: string) => string }) {
  const e = r.item; const [going, setGoing] = useState(false); const [busy, setBusy] = useState(false);
  const store = useSaved(), toast = useToast(), saved = store.has('event', e.id);
  const d = new Date(e.startsAt);
  return (
    <SpatialGlassCard className="flex gap-4 p-4 sm:p-5 [--sg-pad:1rem] sm:[--sg-pad:1.25rem]">
      <GlassLift className="flex w-14 shrink-0 flex-col items-center self-start rounded-nested border border-ink/10 bg-brand-soft py-2 text-brand-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]" aria-hidden>
        <span className="text-xs font-semibold text-ink-soft">{d.toLocaleString(undefined, { month: 'short' })}</span>
        <span className="mt-0.5 text-2xl font-semibold leading-none tabular-nums tracking-display">{d.getDate()}</span>
      </GlassLift>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-ink-faint [overflow-wrap:anywhere]">
          {KIND[e.kind] ?? e.kind}{e.costUsd === 0 ? ' · Free' : ` · $${e.costUsd}`}{e.audience === 'campus' ? ' · Your campus only' : ''}
        </p>
        <h3 className="mt-0.5 text-[17px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{e.title}</h3>
        <p className="mt-0.5 text-sm tabular-nums text-ink-soft [overflow-wrap:anywhere]">
          <time dateTime={e.startsAt}>{when(e.startsAt)}</time>
          {e.venueName ? ` · ${e.venueName}` : ''}
          {e.precision !== 'exact' ? ' (approximate area)' : ''}
        </p>
        {e.topics.length > 0 && <p className="mt-1 text-xs text-ink-faint">{e.topics.map(topicLabel).join(' · ')}</p>}
        <Reasons reasons={r.reasons} />
        <div className="mt-3 flex flex-wrap gap-2">
          <GlassLift>
          <motion.button type="button" disabled={busy || going} aria-pressed={going} aria-busy={busy} whileTap={busy || going ? undefined : tap}
            onClick={async () => { setBusy(true); try { await api.interact('event', e.id, 'rsvp'); setGoing(true); toast('You’re going ✓'); } catch { toast('Couldn’t save your RSVP. Try again.'); } finally { setBusy(false); } }}
            className={`btn-primary ${going ? 'disabled:border-brand/30 disabled:bg-brand-soft disabled:text-brand-ink disabled:opacity-100' : ''}`}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={going ? 'g' : busy ? 'b' : 'i'} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.18 }}>
                {going ? 'Going ✓' : 'I’m going'}
              </motion.span>
            </AnimatePresence>
          </motion.button>
          </GlassLift>
          <motion.button type="button" whileTap={tap} aria-pressed={saved} className={`btn-secondary ${saved ? 'border-brand/30 text-brand' : ''}`}
            onClick={() => { const on = store.toggle({ kind: 'event', id: e.id, title: e.title, meta: new Date(e.startsAt).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }), href: `/chat/?e_item=${e.id}#events` }); if (on) void api.interact('event', e.id, 'save'); toast(on ? 'Saved' : 'Removed from Saved'); }}>
            {saved ? 'Saved ✓' : 'Save'}</motion.button>
        </div>
      </div>
    </SpatialGlassCard>
  );
}
