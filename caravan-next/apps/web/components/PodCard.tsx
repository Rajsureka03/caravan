'use client';
import { useState } from 'react';
import type { Pod } from '@caravan/shared';

export function PodCard({ pod, campusLabel }: { pod: Pod; campusLabel: (id: string) => string }) {
  const [joined, setJoined] = useState(false);
  const left = pod.maxSize - pod.memberCount - (joined ? 1 : 0);
  return (
    <article className="flex items-center gap-3 rounded-xl2 border border-paper-line bg-paper-card p-4">
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold text-ink">{pod.name}</h3>
        <p className="text-sm text-ink-soft">{pod.campusId ? campusLabel(pod.campusId) + ' · ' : ''}{left} spot{left === 1 ? '' : 's'} left · small group</p>
      </div>
      <button type="button" disabled={joined || left <= 0} onClick={() => setJoined(true)}
        className="h-9 shrink-0 rounded-full bg-brand px-4 text-sm font-semibold text-white disabled:bg-paper-line disabled:text-ink-soft">{joined ? 'Joined ✓' : 'Join'}</button>
    </article>
  );
}
