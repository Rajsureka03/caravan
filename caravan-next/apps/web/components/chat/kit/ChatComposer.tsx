'use client';
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, type ReactNode } from 'react';
import { ArrowUp, Square } from 'lucide-react';

export interface ChatComposerHandle { focus: () => void }

/**
 * Shared composer (Dec 16, 2026): a self-sizing textarea (1 to 6 lines), Enter sends, Shift+Enter adds a line, IME
 * composition never sends. While an answer is being found the send button becomes Stop. `leading` holds an optional
 * attach / context button. 16px text on phones so iOS doesn't zoom; the field stays above the keyboard because the
 * surfaces size to the visual viewport.
 */
export const ChatComposer = forwardRef<ChatComposerHandle, {
  value: string; onChange: (v: string) => void; onSend: () => void; onStop?: () => void;
  busy?: boolean; disabled?: boolean; label: string; placeholder: string; leading?: ReactNode; maxLength?: number; hint?: ReactNode;
  /** Something other than text is ready to send (e.g. a photo), so an empty box can still send. */
  ready?: boolean; top?: ReactNode;
}>(function ChatComposer({ value, onChange, onSend, onStop, busy = false, disabled = false, label, placeholder, leading, maxLength = 2000, hint, ready = false, top }, ref) {
  const ta = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => ({ focus: () => ta.current?.focus({ preventScroll: true }) }), []);
  useLayoutEffect(() => {
    const el = ta.current; if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 6 * 22 + 20) + 'px';
  }, [value]);
  const can = !disabled && !busy && (value.trim().length > 0 || ready);
  return (
    <form className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1" onSubmit={e => { e.preventDefault(); if (can) onSend(); }}>
      {top}
      <div className="cv-composer flex items-end gap-2 rounded-[20px] border border-white/[0.12] bg-white/[0.04] p-1.5 transition-[border-color] duration-150 focus-within:border-white/[0.28]">
        {leading}
        <textarea ref={ta} rows={1} value={value} maxLength={maxLength} aria-label={label} placeholder={placeholder} disabled={disabled}
          onChange={e => onChange(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (can) onSend(); }
          }}
          className="max-h-[152px] min-h-[40px] min-w-0 flex-1 resize-none bg-transparent px-2 py-[9px] text-[16px] leading-[22px] text-ink placeholder:text-ink-faint focus:outline-none disabled:opacity-60 sm:text-[15px]" />
        {busy && onStop
          ? <button type="button" onClick={onStop} aria-label="Stop" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"><Square size={14} aria-hidden fill="currentColor" /></button>
          : <button type="submit" disabled={!can} aria-label="Send" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-black transition-opacity duration-150 disabled:opacity-30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"><ArrowUp size={18} aria-hidden /></button>}
      </div>
      {hint && <p className="px-2 text-[12px] text-ink-faint">{hint}</p>}
    </form>
  );
});
