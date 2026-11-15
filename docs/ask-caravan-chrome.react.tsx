/**
 * Ask Caravan chat chrome: React 18 + Tailwind 3 reference (Nov 10, 2026). Dark theme shown; the live prototype implements
 * the same in caravan-ask.css + the Ask template in index.html (all three Caravan looks).
 *
 * - <AskBar>: one slim row ("Ask Caravan" · "Your guide to Georgia Tech") instead of the big title block.
 * - <ChecklistBadge>: "Checklist 0/26 · Action needed" pill in that row; opens a small popover with the next item and
 *   Yes / Not yet, how? / Remind me later, plus "See the full checklist". The checklist card is no longer in the chat.
 * - <InlineGreeting>: the welcome is a plain line at the top of the conversation and scrolls with it (no card).
 *
 * Contrast on the dark page (#0B0F19 / popover #111827): title white 17.7:1, subtitle gray-400 7.0:1, badge amber-200 11.2:1,
 * greeting gray-300 12.0:1, popover text gray-100 16.1:1 / gray-400 7.0:1, Yes (gray-950 on amber-200) 16.2:1, link amber-200 14.2:1.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface ChecklistItem { id: string; label: string; ask: string }
export interface ChecklistState { done: number; total: number; next: ChecklistItem | null }

export function ChecklistBadge({ state, onDone, onHowTo, onLater, onOpenAll }: {
  state: ChecklistState;
  onDone: (id: string) => void;          // mark done; the popover stays open on the next item
  onHowTo: (question: string) => void;   // ask it in the chat
  onLater: () => void;                   // snooze: the badge hides until next visit
  onOpenAll: () => void;                 // the full checklist drawer
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null), first = useRef<HTMLButtonElement>(null);
  const ids = { pop: useId(), h: useId() };
  useEffect(() => { if (open) first.current?.focus(); }, [open, state.next?.id]);
  if (!state.next) return null;
  const item = state.next;
  const close = () => { setOpen(false); btn.current?.focus(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };

  return (
    <div className="relative flex-none">
      <button ref={btn} type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open} aria-controls={ids.pop}
        aria-label={`Arrival checklist, ${state.done} of ${state.total} done. One item needs your answer.`}
        className="inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-full border border-amber-200/45 bg-amber-200/10 pl-2.5 pr-3 text-[13px] font-semibold text-amber-200 hover:bg-amber-200/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200">
        <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full bg-amber-400 shadow-[0_0_0_3px_rgba(251,191,36,0.25)]" />
        <span aria-hidden="true">Checklist {state.done}/{state.total}</span>
        <span aria-hidden="true" className="opacity-70">·</span>
        <span aria-hidden="true">Action needed</span>
      </button>
      {open && (
        <>
          <div aria-hidden="true" className="fixed inset-0 z-[80]" onClick={close} />
          <div id={ids.pop} role="dialog" aria-labelledby={ids.h} onKeyDown={onKey}
            className="fixed inset-x-4 bottom-[calc(86px+env(safe-area-inset-bottom))] z-[81] rounded-2xl border border-gray-700 bg-gray-900 p-3.5 text-gray-100 shadow-2xl
                       sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[360px] motion-safe:animate-[fadeIn_.16s_ease-out]">
            <div className="flex items-start justify-between gap-2">
              <h2 id={ids.h} className="m-0 text-[15px] font-bold leading-tight">
                Arrival checklist
                <span className="mt-0.5 block text-[12.5px] font-medium text-gray-400">{state.done} of {state.total} done</span>
              </h2>
              <button type="button" aria-label="Close" onClick={close} className="-mr-1.5 -mt-1.5 h-8 w-8 rounded-lg text-xl leading-none text-gray-400 hover:text-gray-100">×</button>
            </div>
            <p className="mt-2.5 text-sm leading-normal">Next on your list: “{item.label}.” Is that done?</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button ref={first} type="button" onClick={() => onDone(item.id)}
                className="min-h-9 rounded-[10px] border border-amber-200 bg-amber-200 px-3 text-[13px] font-semibold text-gray-950">Yes, it’s done</button>
              <button type="button" onClick={() => { setOpen(false); onHowTo(item.ask); }}
                className="min-h-9 rounded-[10px] border border-gray-600 px-3 text-[13px] font-semibold">Not yet, how do I do it?</button>
              <button type="button" onClick={() => { setOpen(false); onLater(); }}
                className="min-h-9 rounded-[10px] border border-gray-600 px-3 text-[13px] font-semibold">Remind me later</button>
            </div>
            <button type="button" onClick={() => { setOpen(false); onOpenAll(); }}
              className="mt-2.5 py-1 text-[13px] font-semibold text-amber-200 underline underline-offset-[3px]">See the full checklist</button>
          </div>
        </>
      )}
    </div>
  );
}

export function AskBar({ school, children }: { school?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pb-0.5">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        <h1 className="m-0 font-display text-[20px] font-bold leading-tight tracking-tight text-white sm:text-[22px]">Ask Caravan</h1>
        <span className="text-[13px] font-medium text-gray-400">{school ? `Your guide to ${school}` : 'Your school guide'}</span>
      </div>
      {children}
    </div>
  );
}

/** First row of the conversation list: a quiet line, not a card. Not part of the stored messages. */
export function InlineGreeting({ text }: { text: string }) {
  return (
    <li className="list-none">
      <p className="m-0 flex items-start gap-2.5 text-[14.5px] leading-relaxed text-gray-300">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 34 34" fill="none" className="mt-0.5 flex-none text-amber-200">
          <circle cx="17" cy="17" r="15" stroke="currentColor" strokeWidth="3" /><path d="M6 21c4-6 8-9 11-9s7 3 11 9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <span>{text}</span>
      </p>
    </li>
  );
}

/* Example layout: bar, input, context, then the conversation with the greeting first.
   <AskBar school="Georgia Tech"><ChecklistBadge state={ck} ... /></AskBar>
   <AskInput /> <AskContext />   // "Asking about" row without a box: bg-transparent border-0 p-0
   <ol className="flex flex-col gap-3"><InlineGreeting text={`Hi ${first}! Ask me anything about ${school}…`} />{messages}</ol> */
