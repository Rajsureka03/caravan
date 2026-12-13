'use client';
import { describeRelaxation, type Relaxation } from '@caravan/shared';
import { motion } from 'framer-motion';
import { hudIn } from './motion/primitives';

/** Tells people what the cold-start ladder relaxed, so a broader result never feels like a broken filter. */
export function RelaxationNotice({ relaxations, labels, onTighten }: {
  relaxations: Relaxation[]; labels: { metro: (id: string) => string; topic: (id: string) => string; lens: (id: string) => string }; onTighten?: () => void;
}) {
  if (!relaxations.length) return null;
  return (
    <motion.div role="status" {...hudIn} className="glass mt-3 rounded-xl2 px-4 py-3 text-sm text-brand-ink">
      <p className="font-semibold">Only a few exact matches, so we widened the search.</p>
      <ul className="mt-1 list-disc pl-5 text-ink-soft marker:text-ink-faint">{relaxations.map((r, i) => <li key={i}>{describeRelaxation(r, labels)}</li>)}</ul>
      {onTighten && <button type="button" onClick={onTighten} className="-ml-3 mt-1 inline-flex min-h-11 items-center rounded-full px-3 font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Clear filters</button>}
    </motion.div>
  );
}
