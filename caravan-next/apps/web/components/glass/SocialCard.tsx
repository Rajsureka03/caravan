import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';

/**
 * The violet glass card (Dec 19, 2026): a round avatar on the left, a bold title and one-line subtitle in the middle, a
 * round glass action on the right, and a darker translucent strip underneath for metadata. The whole card is one link
 * (one tab stop); the round arrow is its visual cue, not a second button.
 */
export function SocialCard({ href, avatar, title, subtitle, meta, external = false, actionLabel }: {
  href: string; avatar: ReactNode; title: ReactNode; subtitle?: ReactNode; meta?: ReactNode; external?: boolean;
  /** Read by screen readers after the title, e.g. "opens the Feed". */ actionLabel?: string;
}) {
  const body = (
    <>
      <span className="flex items-center gap-3 px-3.5 py-3">
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border border-white/15 bg-white/[0.08] text-ink">{avatar}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold leading-snug text-ink">{title}</span>
          {subtitle && <span className="line-clamp-1 text-[14px] leading-snug text-ink-soft">{subtitle}</span>}
        </span>
        <span aria-hidden className="cv-go glass-pill grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink"><ChevronRight size={18} /></span>
        {actionLabel && <span className="sr-only">, {actionLabel}</span>}
      </span>
      {meta && <span className="glass-card-footer block px-3.5 py-2 text-[13px] text-ink-soft">{meta}</span>}
    </>
  );
  const cls = 'glass-card block min-w-0 overflow-hidden rounded-[22px] transition-transform duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
  return external
    ? <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>{body}</a>
    : <Link href={href} className={cls}>{body}</Link>;
}
