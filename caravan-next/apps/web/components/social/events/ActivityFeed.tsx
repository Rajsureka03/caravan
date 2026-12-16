'use client';
import { useState } from 'react';
import { Segmented } from '@/components/ui/Segmented';
import type { EventHit } from '@/lib/search';
import { caravanStore, useCaravan } from '@/lib/caravanStore';
import { SAMPLE_ACTIVITY } from '@/lib/samples/social';
import { SampleTag } from '../SampleTag';

const REACTIONS = [['🔥', 'Fire'], ['🙌', 'Raised hands'], ['👏', 'Clapping']] as const;
type View = 'all' | 'events' | 'peers';

/**
 * Activity: the member's own plans first (real: the events they marked going), then sample peer activity, labelled Sample.
 * Reactions on sample cards stay on this device; nobody is notified.
 */
export function ActivityFeed({ going }: { going: EventHit[] }) {
  const [view, setView] = useState<View>('all');
  const state = useCaravan();
  const sample = SAMPLE_ACTIVITY.filter(a => view === 'all' || a.kind === view);
  return (
    <aside aria-labelledby="activity-h" className="grid content-start gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="activity-h" className="text-[17px] font-semibold tracking-tight text-ink">Activity</h2>
        <Segmented label="Show" value={view} onChange={v => setView(v as View)} options={[{ value: 'all', label: 'All' }, { value: 'events', label: 'Events' }, { value: 'peers', label: 'Peers' }]} />
      </div>
      {view !== 'peers' && going.length > 0 && (
        <ul className="grid gap-2" aria-label="Your plans">
          {going.slice(0, 3).map(e => (
            <li key={e.id} className="glass-card rounded-xl2 p-3 text-[14px]">
              <p className="text-ink"><span className="font-semibold">You</span> are going to <span className="font-semibold">{e.title}</span></p>
              <p className="text-[12px] tabular-nums text-ink-faint">{new Date(e.start).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</p>
            </li>
          ))}
        </ul>
      )}
      {sample.length > 0 && (
        <section aria-label="Sample activity" className="grid gap-2">
          <p className="flex items-center gap-2 text-[13px] text-ink-faint"><SampleTag />Example activity while Caravan’s community feed is built.</p>
          <ul className="grid gap-2">
            {sample.map(a => {
              const mine = state.reactions[a.id] ?? [];
              return (
                <li key={a.id} className="glass-card grid gap-2 rounded-xl2 p-3">
                  <p className="text-[14px] text-ink"><span className="font-semibold">{a.handle}</span> <span className="text-ink-faint">· {a.school}</span></p>
                  <p className="text-[14px] text-ink-soft">{a.verb} <span className="text-ink">{a.what}</span> <span className="text-ink-faint">· {a.ago}</span></p>
                  <div className="flex gap-1" role="group" aria-label={`React to ${a.handle}`}>
                    {REACTIONS.map(([emo, name]) => {
                      const on = mine.includes(emo);
                      return (
                        <button key={emo} type="button" aria-pressed={on} aria-label={name} onClick={() => caravanStore.addSocialReaction(a.id, emo)}
                          className={`inline-flex h-11 min-w-11 items-center justify-center rounded-full border text-[16px] transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${on ? 'border-white/40 bg-white/[0.12]' : 'border-white/10 hover:bg-white/[0.06]'}`}>
                          <span aria-hidden>{emo}</span>
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </aside>
  );
}
