'use client';
import { useState } from 'react';
import type { MatchResult } from '@caravan/shared';
import { motion } from 'framer-motion';
import { tap } from './motion/primitives';
import { GlassLift, SpatialGlassCard } from './glass/SpatialGlassCard';
import { CalendarPlus } from 'lucide-react';
import { MeetupSheet, type Meetup } from './MeetupSheet';
import { useToast } from './shell/Toast';

const STAGE: Record<string, string> = { pre_arrival: 'Arriving soon', current_student: 'Student', early_career: 'Early career' };
const INTRO: Record<MatchResult['suggestedIntro'], string> = { event: 'Say hi at the event', pod: 'Invite to a small group', one_to_one: 'Send a short hello' };

export function MatchCard({ m, interestLabel, campusLabel }: { m: MatchResult; interestLabel: (id: string) => string; campusLabel: (id: string) => string }) {
  const c = m.candidate; const [sent, setSent] = useState(false);
  const [plan, setPlan] = useState(false), [meet, setMeet] = useState<Meetup | null>(null), toast = useToast();
  return (
    <SpatialGlassCard className="flex flex-col p-4 sm:p-5 [--sg-pad:1rem] sm:[--sg-pad:1.25rem]">
      <div className="flex items-center gap-3">
        <GlassLift className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-ink/10 bg-brand-soft text-lg font-semibold text-brand-ink" aria-hidden>{c.displayName.slice(0, 1)}</GlassLift>
        <div className="min-w-0">
          <h3 className="truncate text-[17px] font-semibold text-ink">{c.displayName}</h3>
          <p className="text-sm text-ink-soft [overflow-wrap:anywhere]">{STAGE[c.lifeStage]}{c.campusId ? ` · ${campusLabel(c.campusId)}` : ''}</p>
        </div>
      </div>
      {m.shared.interests.length > 0 && (
        <p className="mt-3 text-sm text-ink [overflow-wrap:anywhere]"><span className="font-medium">In common:</span> {m.shared.interests.map(interestLabel).join(', ')}</p>
      )}
      <ul className="mb-3 mt-2 flex flex-wrap gap-1.5">{m.reasons.slice(0, 3).map(r => <li key={r} className="rounded-full bg-ink/[0.03] px-2.5 py-0.5 text-xs text-ink-soft ring-1 ring-inset ring-ink/10">{r}</li>)}</ul>
      {meet && <p className="mb-2 rounded-nested bg-brand-soft px-3 py-2 text-sm text-brand-ink" role="status">Meetup suggested: {meet.day}, {meet.slot}, {meet.spot}.</p>}
      <div className="mt-auto grid gap-2">
      <GlassLift>
      <motion.button type="button" disabled={sent} onClick={() => setSent(true)} whileTap={sent ? undefined : tap}
        className="btn-secondary w-full border-brand/40 text-brand disabled:border-ink/10 disabled:text-ink-soft disabled:opacity-100">
        {sent ? 'Sent. They’ll see a friendly note.' : INTRO[m.suggestedIntro]}
      </motion.button>
      </GlassLift>
      <motion.button type="button" whileTap={tap} onClick={() => setPlan(true)} aria-haspopup="dialog" className="btn-secondary w-full">
        <CalendarPlus size={18} aria-hidden />{meet ? 'Change meetup' : 'Plan a 1:1 meetup'}
      </motion.button>
      </div>
      <MeetupSheet open={plan} name={c.displayName} onClose={() => setPlan(false)}
        onSend={x => { setMeet(x); setPlan(false); toast(`Meetup suggested to ${c.displayName}. In this preview nothing is sent.`); }} />
    </SpatialGlassCard>
  );
}
