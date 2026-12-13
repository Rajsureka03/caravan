'use client';
import { useState } from 'react';
import type { Pod } from '@caravan/shared';
import { motion } from 'framer-motion';
import { tap } from './motion/primitives';

export function PodCard({ pod, campusLabel }: { pod: Pod; campusLabel: (id: string) => string }) {
  const [joined, setJoined] = useState(false);
  const left = pod.maxSize - pod.memberCount - (joined ? 1 : 0);
  return (
    <article className="glass glass-hover flex items-center gap-3 rounded-xl2 p-4 sm:p-5">
      <div className="min-w-0 flex-1">
        <h3 className="text-[17px] font-semibold text-ink [overflow-wrap:anywhere]">{pod.name}</h3>
        <p className="text-sm tabular-nums text-ink-soft">{pod.campusId ? campusLabel(pod.campusId) + ' · ' : ''}{left} spot{left === 1 ? '' : 's'} left · small group</p>
      </div>
      <motion.button type="button" disabled={joined || left <= 0} onClick={() => setJoined(true)} whileTap={joined || left <= 0 ? undefined : tap}
        className={`btn-primary shrink-0 ${joined ? 'disabled:border-brand/40 disabled:bg-brand-fill disabled:text-ink disabled:opacity-100' : ''}`}>{joined ? 'Joined ✓' : 'Join'}</motion.button>
    </article>
  );
}
