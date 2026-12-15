'use client';
import { motion } from 'framer-motion';
import { ARRIVAL_CHECKLIST } from '@/lib/samples/guides';
import { createLocalStore } from '@/lib/localStore';
import { apple } from '../motion/primitives';
import { SpatialGlassCard } from '../glass/SpatialGlassCard';
import { useToast } from '../shell/Toast';

const EMPTY: string[] = [];
const done = createLocalStore<string[]>('cv-arrival-v1', EMPTY);

/** First-week errands with progress. Ticks stay on this device; nothing here asks for documents or numbers. */
export function ArrivalChecklist({ anchor = 'arrival' }: { anchor?: string } = {}) {
  const ticked = done.use(), toast = useToast();
  const n = ARRIVAL_CHECKLIST.filter(i => ticked.includes(i.id)).length, total = ARRIVAL_CHECKLIST.length;
  const flip = (id: string, on: boolean) => {
    done.set(prev => on ? [...prev.filter(x => x !== id), id] : prev.filter(x => x !== id));
    if (on && n + 1 === total) toast('Checklist done. Welcome to Atlanta!');
  };
  return (
    <SpatialGlassCard as="section" aria-labelledby={`${anchor}-h`} tilt={false} className="p-4 [--sg-pad:1rem]">
      <div id={anchor} className="scroll-mt-28 flex items-baseline justify-between gap-3">
        <h2 id={`${anchor}-h`} className="text-xl font-semibold text-ink">Arrival checklist</h2>
        <p className="shrink-0 text-sm font-semibold tabular-nums text-ink-soft"><span className="sr-only">Done: </span>{n} of {total}</p>
      </div>
      <p className="mt-1 text-sm text-ink-soft">General first-week errands. Your school’s international student office can tell you what applies to you.</p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
        <motion.div className="h-full origin-left rounded-full bg-brand" initial={false} animate={{ scaleX: n / total }} transition={apple} />
      </div>
      <ul className="mt-3 divide-y divide-ink/[0.06]">
        {ARRIVAL_CHECKLIST.map(i => {
          const on = ticked.includes(i.id);
          return (
            <li key={i.id}>
              <label className="flex min-h-14 cursor-pointer items-start gap-3 py-3">
                <input type="checkbox" className="check mt-0" checked={on} onChange={e => flip(i.id, e.target.checked)} />
                <span className="min-w-0 pt-0.5">
                  <span className={`block text-[15px] font-medium transition-colors duration-150 ${on ? 'text-ink-faint line-through decoration-ink/30' : 'text-ink'}`}>{i.title}</span>
                  <span className="block text-sm text-ink-soft">{i.detail}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </SpatialGlassCard>
  );
}
