'use client';
import { useState } from 'react';
import type { MatchResult } from '@caravan/shared';
import { motion } from 'framer-motion';
import { tap } from './motion/primitives';

const STAGE: Record<string, string> = { pre_arrival: 'Arriving soon', current_student: 'Student', early_career: 'Early career' };
const INTRO: Record<MatchResult['suggestedIntro'], string> = { event: 'Say hi at the event', pod: 'Invite to a small group', one_to_one: 'Send a short hello' };

export function MatchCard({ m, interestLabel, campusLabel }: { m: MatchResult; interestLabel: (id: string) => string; campusLabel: (id: string) => string }) {
  const c = m.candidate; const [sent, setSent] = useState(false);
  return (
    <article className="glass glass-hover flex h-full flex-col rounded-xl2 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/10 bg-brand-soft text-lg font-semibold text-brand-ink" aria-hidden>{c.displayName.slice(0, 1)}</div>
        <div className="min-w-0">
          <h3 className="truncate text-[17px] font-semibold text-ink">{c.displayName}</h3>
          <p className="text-sm text-ink-soft [overflow-wrap:anywhere]">{STAGE[c.lifeStage]}{c.campusId ? ` · ${campusLabel(c.campusId)}` : ''}</p>
        </div>
      </div>
      {m.shared.interests.length > 0 && (
        <p className="mt-3 text-sm text-ink [overflow-wrap:anywhere]"><span className="font-medium">In common:</span> {m.shared.interests.map(interestLabel).join(', ')}</p>
      )}
      <ul className="mb-3 mt-2 flex flex-wrap gap-1.5">{m.reasons.slice(0, 3).map(r => <li key={r} className="rounded-md bg-white/[0.04] px-2 py-0.5 text-xs text-ink-soft ring-1 ring-inset ring-white/10">{r}</li>)}</ul>
      <motion.button type="button" disabled={sent} onClick={() => setSent(true)} whileTap={sent ? undefined : tap}
        className="btn-secondary mt-auto w-full border-brand/40 text-brand disabled:border-white/10 disabled:text-ink-soft disabled:opacity-100">
        {sent ? 'Sent. They’ll see a friendly note.' : INTRO[m.suggestedIntro]}
      </motion.button>
    </article>
  );
}
