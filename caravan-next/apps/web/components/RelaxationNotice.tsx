'use client';
import { describeRelaxation, type Relaxation } from '@caravan/shared';

/** Tells people what the cold-start ladder relaxed, so a broader result never feels like a broken filter. */
export function RelaxationNotice({ relaxations, labels, onTighten }: {
  relaxations: Relaxation[]; labels: { metro: (id: string) => string; topic: (id: string) => string; lens: (id: string) => string }; onTighten?: () => void;
}) {
  if (!relaxations.length) return null;
  return (
    <div role="status" className="mt-3 rounded-xl border border-brand/20 bg-brand-soft px-4 py-3 text-sm text-brand-ink">
      <p className="font-semibold">Only a few exact matches, so we widened the search.</p>
      <ul className="mt-1 list-disc pl-5">{relaxations.map((r, i) => <li key={i}>{describeRelaxation(r, labels)}</li>)}</ul>
      {onTighten && <button type="button" onClick={onTighten} className="mt-2 font-semibold underline underline-offset-2">Clear filters</button>}
    </div>
  );
}
