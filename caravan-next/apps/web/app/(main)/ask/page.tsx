'use client';
import { useMemo } from 'react';
import type { FocusSources } from '@caravan/shared';
import { FocusStage } from '@/components/focus/FocusStage';

const SUGGEST = ['Indian food near campus', 'OPT-friendly internships', 'Events this weekend'];

/** Demo route: wire `sources` (or `load`) to real data; these sample rows are labelled as samples on screen. */
export default function AskPage() {
  const sources = useMemo<FocusSources>(() => ({
    restaurants: [{ id: 's-r1', title: 'Sample: Indian thali spot', meta: 'Sample · Midtown', text: 'indian vegetarian' }],
    events: [{ id: 's-e1', title: 'Sample: Diwali night', meta: 'Sample · Sat 7 PM', text: 'indian student association' }],
    jobs: [{ id: 's-j1', title: 'Sample: Software Engineer Intern', meta: 'Sample · OPT/CPT', text: 'software intern' }],
    feed: [{ id: 's-f1', title: 'Sample: first week tips', meta: 'Sample post', text: 'arrival campus' }],
  }), []);
  // The (main) layout pads 16px and floats the dock at the bottom: the phone composer sits just above it.
  return (
    <div className="-mx-4 min-h-dvh px-4 pb-4 pt-3 [--cv-dock:5.5rem] md:[--cv-dock:0px]">
      <h1 className="mb-1 text-lg font-semibold text-ink">Ask Caravan AI</h1>
      <p className="mb-3 text-xs text-ink-soft">Sample data</p>
      <FocusStage sources={sources} suggestions={SUGGEST}
        renderEntry={e => <p className="text-sm text-ink-soft [overflow-wrap:anywhere]">Full answer for “{e.text}” in {e.category ?? 'all categories'}.</p>} />
    </div>
  );
}
