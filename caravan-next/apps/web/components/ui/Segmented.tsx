'use client';
import { useId } from 'react';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { apple } from '../motion/primitives';

export interface SegOption<T extends string> { value: T; label: string; icon?: LucideIcon; count?: number }

/**
 * Single-choice filter row with a sliding glass indicator (shared layoutId on the Apple spring).
 * A radio group: arrow keys move the choice, Tab leaves the group. Scrolls sideways on narrow screens.
 */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: SegOption<T>[]; onChange: (v: T) => void }) {
  const id = useId();
  const at = Math.max(0, options.findIndex(o => o.value === value));
  const key = (e: React.KeyboardEvent) => {
    const n = options.length, to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (at + 1) % n : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (at + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault(); onChange(options[to]!.value);
    requestAnimationFrame(() => document.getElementById(`${id}-${to}`)?.focus());
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={key}
      className="-mx-4 flex gap-1 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      <div className="glass flex shrink-0 gap-0.5 rounded-full p-1">
        {options.map((o, i) => {
          const on = i === at;
          return (
            <button key={o.value} id={`${id}-${i}`} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onChange(o.value)}
              className={`relative inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors duration-150 ease-snap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand ${on ? 'text-brand-ink' : 'text-ink-soft hover:text-ink'}`}>
              {on && <motion.span layoutId={`${id}-seg`} aria-hidden className="absolute inset-0 rounded-full bg-brand-soft ring-1 ring-inset ring-brand/20 shadow-[inset_0_1px_0_rgb(255_255_255/0.9),0_1px_2px_rgb(29_78_216/0.12)]" transition={apple} />}
              {o.icon && <o.icon size={16} aria-hidden className="relative shrink-0" />}
              <span className="relative">{o.label}</span>
              {o.count !== undefined && <span className={`relative text-xs tabular-nums ${on ? 'text-brand-ink' : 'text-ink-faint'}`}>{o.count}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
