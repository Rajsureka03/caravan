'use client';
import { Places } from '@/components/chat/ChatModules';
import { ArrivalChecklist } from '@/components/discover/ArrivalChecklist';
import { PageHeader } from './common';

/**
 * Discover (Dec 14, 2026 migration): places near campus (neighborhoods, transit, study spots, food and essentials) with the
 * same kinds, "good for" filters, search, map and Save as before, plus the arrival checklist. Links from search and Saved
 * (?place=…) still open their place.
 */
export function DiscoverPage() {
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6">
      <PageHeader title="Discover" intro="Neighborhoods, MARTA stations, study spots, food and essentials near Georgia Tech." />
      <Places uid="discover" seed first={Infinity} />
      <section aria-labelledby="arrival-h" className="grid gap-2">
        <h2 id="arrival-h" className="text-[20px] font-semibold tracking-display text-ink">Arrival checklist</h2>
        <p className="text-[15px] text-ink-soft">Your first-week errands. Ticks stay on this device.</p>
        <ArrivalChecklist anchor="arrival-page" />
      </section>
    </div>
  );
}
