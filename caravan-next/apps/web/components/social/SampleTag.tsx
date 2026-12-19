import type { ReactNode } from 'react';

/** The "Sample" label on anything invented for the preview (project honesty rule). Words, not colour, carry the meaning. */
export function SampleTag({ children = 'Sample' }: { children?: ReactNode }) {
  return <span className="inline-flex h-6 shrink-0 items-center rounded-md border border-dashed border-white/25 px-2 text-[12px] font-semibold text-ink-soft">{children}</span>;
}
