'use client';
import { useState } from 'react';
import type { MatchResult } from '@caravan/shared';

const STAGE: Record<string, string> = { pre_arrival: 'Arriving soon', current_student: 'Student', early_career: 'Early career' };
const INTRO: Record<MatchResult['suggestedIntro'], string> = { event: 'Say hi at the event', pod: 'Invite to a small group', one_to_one: 'Send a short hello' };

export function MatchCard({ m, interestLabel, campusLabel }: { m: MatchResult; interestLabel: (id: string) => string; campusLabel: (id: string) => string }) {
  const c = m.candidate; const [sent, setSent] = useState(false);
  return (
    <article className="rounded-xl2 border border-paper-line bg-paper-card p-4">
      <div className="flex items-center gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-full bg-brand-soft text-lg font-bold text-brand-ink" aria-hidden>{c.displayName.slice(0, 1)}</div>
        <div className="min-w-0">
          <h3 className="font-semibold text-ink">{c.displayName}</h3>
          <p className="text-sm text-ink-soft">{STAGE[c.lifeStage]}{c.campusId ? ` · ${campusLabel(c.campusId)}` : ''}</p>
        </div>
      </div>
      {m.shared.interests.length > 0 && (
        <p className="mt-3 text-sm text-ink"><span className="font-medium">In common:</span> {m.shared.interests.map(interestLabel).join(', ')}</p>
      )}
      <ul className="mt-2 flex flex-wrap gap-1.5">{m.reasons.slice(0, 3).map(r => <li key={r} className="rounded-md bg-paper px-2 py-0.5 text-xs text-ink-soft ring-1 ring-paper-line">{r}</li>)}</ul>
      <button type="button" disabled={sent} onClick={() => setSent(true)}
        className="mt-3 h-9 w-full rounded-full border border-brand text-sm font-semibold text-brand disabled:border-paper-line disabled:text-ink-soft">
        {sent ? 'Sent. They’ll see a friendly note.' : INTRO[m.suggestedIntro]}
      </button>
    </article>
  );
}
