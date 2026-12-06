'use client';
import { useState } from 'react';
import type { CaravanEvent, Ranked } from '@caravan/shared';
import { api } from '@/lib/api';
import { Reasons } from './Reasons';

const KIND: Record<string, string> = { campus: 'Campus', neighborhood: 'Neighborhood', cultural: 'Cultural', city_integration: 'City know-how', career: 'Career', sports: 'Sports', social: 'Social' };

function when(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function EventCard({ r, topicLabel }: { r: Ranked<CaravanEvent>; topicLabel: (id: string) => string }) {
  const e = r.item; const [going, setGoing] = useState(false); const [busy, setBusy] = useState(false);
  const d = new Date(e.startsAt);
  return (
    <article className="flex gap-4 rounded-xl2 border border-paper-line bg-paper-card p-4">
      <div className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-brand-soft py-2 text-brand-ink" aria-hidden>
        <span className="text-xs font-semibold uppercase">{d.toLocaleString(undefined, { month: 'short' })}</span>
        <span className="text-2xl font-bold leading-none">{d.getDate()}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">
          {KIND[e.kind] ?? e.kind}{e.costUsd === 0 ? ' · Free' : ` · $${e.costUsd}`}{e.audience === 'campus' ? ' · Your campus only' : ''}
        </p>
        <h3 className="mt-0.5 text-base font-semibold text-ink">{e.title}</h3>
        <p className="mt-0.5 text-sm text-ink-soft">
          <time dateTime={e.startsAt}>{when(e.startsAt)}</time>
          {e.venueName ? ` · ${e.venueName}` : ''}
          {e.precision !== 'exact' ? ' (approximate area)' : ''}
        </p>
        {e.topics.length > 0 && <p className="mt-1 text-xs text-ink-faint">{e.topics.map(topicLabel).join(' · ')}</p>}
        <Reasons reasons={r.reasons} />
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={busy || going} aria-pressed={going}
            onClick={async () => { setBusy(true); try { await api.interact('event', e.id, 'rsvp'); setGoing(true); } finally { setBusy(false); } }}
            className="h-9 rounded-full bg-brand px-4 text-sm font-semibold text-white disabled:opacity-60">{going ? 'Going ✓' : 'I’m going'}</button>
          <button type="button" onClick={() => api.interact('event', e.id, 'save')} className="h-9 rounded-full border border-paper-line px-4 text-sm font-semibold text-ink">Save</button>
        </div>
      </div>
    </article>
  );
}
