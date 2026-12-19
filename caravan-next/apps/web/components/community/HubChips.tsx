'use client';
import { Chip } from '@/components/Chip';
import { HUBS, hubOf, type HubChoice } from '@/lib/hubs';

/** The "All hubs / Atlanta · Georgia Tech / …" filter shared by Community and Q&A (Dec 18, 2026, socialFeedV2).
 *  A filter, not a wall: "All hubs" is always one tap away. */
export function HubChips({ hub, setHub }: { hub: HubChoice; setHub: (h: HubChoice) => void }) {
  return (
    <div role="group" aria-label="Hub" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      {(['all', ...HUBS.map(h => h.id)] as HubChoice[]).map(h => <Chip key={h} on={hub === h} onClick={() => setHub(h)}>{h === 'all' ? 'All hubs' : hubOf(h)!.label}</Chip>)}
    </div>
  );
}
