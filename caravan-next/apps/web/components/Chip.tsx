'use client';
import type { ReactNode } from 'react';

export function Chip({ on, onClick, children, tone = 'brand', title }: { on: boolean; onClick: () => void; children: ReactNode; tone?: 'brand' | 'warm'; title?: string }) {
  const onCls = tone === 'warm' ? 'border-warm bg-warm-soft text-warm' : 'border-brand bg-brand-soft text-brand-ink';
  return (
    <button type="button" aria-pressed={on} title={title} onClick={onClick}
      className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-sm font-medium transition
        focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2
        ${on ? onCls : 'border-paper-line bg-paper-card text-ink-soft hover:border-ink-faint'}`}>
      {on && <span aria-hidden>✓</span>}{children}
    </button>
  );
}
