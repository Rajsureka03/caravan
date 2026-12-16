'use client';
import type { ReactNode } from 'react';

/**
 * Shared header for Ask Caravan and Messages (Dec 16, 2026): title, an optional context pill (the page Ask filters, or
 * who you're talking to), a leading slot (back / list button on phones) and trailing actions. Same type scale, hairline
 * and focus rings on both surfaces.
 */
export function ChatHeader({ title, titleId, icon, pill, leading, actions, sub }: {
  title: string; titleId?: string; icon?: ReactNode; pill?: ReactNode; leading?: ReactNode; actions?: ReactNode; sub?: ReactNode;
}) {
  return (
    <header className="flex shrink-0 items-center gap-2 border-b border-white/[0.08] px-3 py-2">
      {leading}
      {icon}
      <div className="grid min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <h2 id={titleId} className="truncate text-[17px] font-semibold tracking-display text-ink">{title}</h2>
          {pill}
        </div>
        {sub && <p className="truncate text-[12px] text-ink-faint">{sub}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </header>
  );
}

/** A small context pill (e.g. "Filtering Events", "Near Georgia Tech"). */
export function ContextPill({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <span aria-label={label} className="inline-flex h-6 max-w-[60vw] shrink-0 items-center gap-1 truncate rounded-full border border-white/[0.12] bg-white/[0.05] px-2 text-[12px] font-medium text-ink-soft">
      {children}
    </span>
  );
}
