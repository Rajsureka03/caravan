'use client';
import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { dropIn } from '@/components/motion/primitives';

export interface ComboOption { value: string; label: string; hint?: string; keys: string[] }

/**
 * Searchable text box with a suggestion list (ARIA combobox; arrow keys, Enter, Escape). The typed text is the value, so a
 * school that isn't listed can still be saved when `allowCustom` is on; without it, leaving the box snaps back to the
 * closest listed choice or the previous value. (Dec 15, 2026, Settings › Profile)
 */
export function Combo({ id, value, onChange, options, allowCustom = false, disabled, placeholder, listLabel, invalid, describedBy, className }: {
  id: string; value: string; onChange: (v: string) => void; options: ComboOption[]; allowCustom?: boolean; disabled?: boolean; placeholder?: string;
  listLabel: string; invalid?: boolean; describedBy?: string; className?: string;
}) {
  const [open, setOpen] = useState(false), [at, setAt] = useState(0), [typed, setTyped] = useState(false);
  const q = value.trim().toLowerCase();
  const hits = useMemo(() => {
    if (!typed || !q) return options.slice(0, 8);
    const starts = options.filter(o => o.keys.some(k => k.toLowerCase().startsWith(q)));
    const has = options.filter(o => !starts.includes(o) && o.keys.some(k => k.toLowerCase().includes(q)));
    return [...starts, ...has].slice(0, 8);
  }, [options, q, typed]);
  const exact = options.some(o => o.value.toLowerCase() === q);
  const custom = allowCustom && !!q && !exact && typed;
  const n = hits.length + (custom ? 1 : 0);
  const pick = (v: string) => { onChange(v); setOpen(false); setTyped(false); };
  const listId = `${id}-list`, optId = (i: number) => `${id}-o${i}`;
  const leave = () => window.setTimeout(() => {
    setOpen(false);
    if (!allowCustom && q && !exact) { const best = hits[0]; onChange(best ? best.value : ''); }
    setTyped(false);
  }, 120);

  return (
    <div className="relative">
      <input id={id} role="combobox" aria-expanded={open && n > 0} aria-controls={listId} aria-autocomplete="list" autoComplete="off"
        aria-activedescendant={open && n ? optId(at) : undefined} aria-invalid={invalid || undefined} aria-describedby={describedBy}
        value={value} disabled={disabled} placeholder={placeholder} className={className}
        onChange={e => { onChange(e.target.value); setTyped(true); setOpen(true); setAt(0); }}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={leave}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAt(i => (n ? (i + 1) % n : 0)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(i => (n ? (i + n - 1) % n : 0)); }
          else if (e.key === 'Enter' && open && n) { e.preventDefault(); pick(at < hits.length ? hits[at]!.value : value.trim()); }
          else if (e.key === 'Escape') setOpen(false);
        }} />
      <AnimatePresence>{open && n > 0 && (
        <motion.ul {...dropIn} style={{ transformOrigin: 'top center' }} id={listId} role="listbox" aria-label={listLabel} className="absolute inset-x-0 top-[calc(100%+6px)] z-30 max-h-72 overflow-y-auto rounded-xl border border-white/10 p-1 shadow-[0_16px_40px_-12px_rgb(0_0_0/0.7)] [background:rgb(24_24_27/0.98)]">
          {hits.map((o, i) => (
            <li key={o.value} id={optId(i)} role="option" aria-selected={i === at} onMouseDown={e => { e.preventDefault(); pick(o.value); }} onMouseMove={() => setAt(i)}
              className={`flex min-h-11 cursor-pointer flex-col justify-center rounded-lg px-3 py-1.5 ${i === at ? 'bg-white/[0.08]' : ''}`}>
              <span className="text-[15px] text-ink">{o.label}</span>
              {o.hint && <span className="text-[13px] text-ink-faint">{o.hint}</span>}
            </li>
          ))}
          {custom && (
            <li id={optId(hits.length)} role="option" aria-selected={at === hits.length} onMouseDown={e => { e.preventDefault(); pick(value.trim()); }} onMouseMove={() => setAt(hits.length)}
              className={`flex min-h-11 cursor-pointer items-center rounded-lg px-3 py-1.5 text-[15px] text-ink-soft ${at === hits.length ? 'bg-white/[0.08]' : ''}`}>
              Use “{value.trim()}”
            </li>
          )}
        </motion.ul>
      )}</AnimatePresence>
    </div>
  );
}
