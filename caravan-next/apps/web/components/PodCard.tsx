'use client';
import { useState } from 'react';
import type { Pod } from '@caravan/shared';
import { motion } from 'framer-motion';
import { tap } from './motion/primitives';
import { GlassLift, SpatialGlassCard } from './glass/SpatialGlassCard';

export function PodCard({ pod, campusLabel }: { pod: Pod; campusLabel: (id: string) => string }) {
  const [joined, setJoined] = useState(false);
  const left = pod.maxSize - pod.memberCount - (joined ? 1 : 0);
  return (
    <SpatialGlassCard className="flex items-center gap-3 p-4 sm:p-5 [--sg-pad:1rem] sm:[--sg-pad:1.25rem]">
      <div className="min-w-0 flex-1">
        <h3 className="text-[17px] font-semibold text-ink [overflow-wrap:anywhere]">{pod.name}</h3>
        <p className="text-sm tabular-nums text-ink-soft">{pod.campusId ? campusLabel(pod.campusId) + ' · ' : ''}{left} spot{left === 1 ? '' : 's'} left · small group</p>
      </div>
      <GlassLift className="shrink-0">
      <motion.button type="button" disabled={joined || left <= 0} onClick={() => setJoined(true)} whileTap={joined || left <= 0 ? undefined : tap}
        className={`btn-primary ${joined ? 'disabled:border-brand/30 disabled:bg-brand-soft disabled:text-brand-ink disabled:opacity-100' : ''}`}>{joined ? 'Joined ✓' : 'Join'}</motion.button>
      </GlassLift>
    </SpatialGlassCard>
  );
}
