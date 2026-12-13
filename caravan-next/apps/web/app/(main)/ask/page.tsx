'use client';
import { useMemo } from 'react';
import type { FocusSources } from '@caravan/shared';
import { FocusStage } from '@/components/focus/FocusStage';

/** Demo route: wire `sources` (or `load`) to real data; these sample rows are labelled as samples on screen. */
export default function AskPage() {
  const sources = useMemo<FocusSources>(() => ({
    restaurants: [{ id: 's-r1', title: 'Sample: Indian thali spot', meta: 'Sample · Midtown', text: 'indian vegetarian' }],
    events: [{ id: 's-e1', title: 'Sample: Diwali night', meta: 'Sample · Sat 7 PM', text: 'indian student association' }],
    jobs: [{ id: 's-j1', title: 'Sample: Software Engineer Intern', meta: 'Sample · OPT/CPT', text: 'software intern' }],
    feed: [{ id: 's-f1', title: 'Sample: first week tips', meta: 'Sample post', text: 'arrival campus' }],
  }), []);
  return (
    <div className="min-h-dvh bg-[#080E1E] px-4 py-4">
      <p className="mb-3 text-xs text-white/70">Sample data</p>
      <FocusStage sources={sources} renderEntry={e => <p className="text-sm text-white/70">Full answer for “{e.text}” in {e.category ?? 'all categories'}.</p>} />
    </div>
  );
}
