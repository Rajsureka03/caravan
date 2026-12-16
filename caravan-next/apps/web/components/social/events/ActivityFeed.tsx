'use client';
import type { EventHit } from '@/lib/search';

/**
 * Your plans: the events this member marked going (real: Supabase when signed in, this device for the preview profile).
 * No example activity from other people is shown.
 */
export function ActivityFeed({ going }: { going: EventHit[] }) {
  return (
    <aside aria-labelledby="activity-h" className="grid content-start gap-3">
      <h2 id="activity-h" className="text-[17px] font-semibold tracking-tight text-ink">Your plans</h2>
      {going.length > 0 ? (
        <ul className="grid gap-2" aria-label="Your plans">
          {going.slice(0, 5).map(e => (
            <li key={e.id} className="glass-card rounded-xl2 p-3 text-[14px]">
              <p className="font-semibold text-ink">{e.title}</p>
              <p className="text-[12px] tabular-nums text-ink-faint">{new Date(e.start).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · {e.venue}</p>
            </li>
          ))}
        </ul>
      ) : <p className="glass-card rounded-xl2 p-3 text-[14px] text-ink-soft">Tap “I’m going” on an event and it shows up here.</p>}
    </aside>
  );
}
