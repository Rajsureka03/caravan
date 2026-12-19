'use client';
import type { ReactNode } from 'react';

/** Shared empty state: Ask Caravan passes starter prompts for the page; Messages passes a plain line and an action. */
export function ChatEmptyState({ title, text, starters, onStarter, action }: {
  title: string; text?: ReactNode; starters?: string[]; onStarter?: (s: string) => void; action?: ReactNode;
}) {
  return (
    <div className="indigo-glow grid content-start gap-3 px-1 py-3">
      <div className="grid gap-1">
        <p className="text-[15px] font-semibold text-ink">{title}</p>
        {text && <p className="text-[14px] text-ink-soft">{text}</p>}
      </div>
      {starters && onStarter && (
        <ul className="flex flex-wrap gap-2" aria-label="Try asking">
          {starters.map(s => (
            <li key={s}>
              <button type="button" onClick={() => onStarter(s)}
                className="min-h-11 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-left text-[14px] text-ink transition-[background-color,border-color] duration-150 hover:border-white/[0.24] hover:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                {s}
              </button>
            </li>
          ))}
        </ul>
      )}
      {action}
    </div>
  );
}
