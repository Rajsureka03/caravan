/**
 * Caravan Marketplace safety notice (React + Tailwind CSS, Nov 11, 2026).
 * Replaces the static "Staying safe" panel at the bottom of the Marketplace: the notice now appears at the moment a
 * buyer contacts a seller or starts a payment, then the action carries on.
 *
 *   Desktop (>=640px): centred modal, max-w-md, blurred dark backdrop.
 *   Phone   (<640px):  bottom sheet that slides up, rounded top, drag handle (drag it down to dismiss).
 *
 * Preferences (localStorage "caravan_hide_safety_popup"):
 *   "Don't show this again today" -> {"until": <end of today, local time>}
 *   "Don't show this popup again" -> {"never": true}
 *   While a preference applies, the gate skips the notice and runs the action straight away.
 *
 * Usage:
 *   const { guard, modal } = useSafetyGate({ cardPaymentsEnabled: false });
 *   <button onClick={() => guard(() => openChat(listing.sellerId))}>Contact seller</button>
 *   <button onClick={() => guard(() => payWithVenmo(listing))}>Pay via Venmo</button>
 *   {modal}
 *
 * Accessibility: role="dialog" + aria-modal, labelled by the title and described by the first list; focus moves into
 * the dialog, Tab stays inside it, Esc / backdrop / Close cancel the action, and focus returns to the button that
 * opened it. Page scroll is locked while open. Reduced motion: no slide.
 *
 * Colours: panel #131B2E, border slate-800, text #F8FAFC / #94A3B8, accent rgb(194,0,47) (#C2002F).
 * The accent is used as a fill (shield disc, primary button) or a border, never as small text: on #131B2E it would be
 * under 4.5:1. White on #C2002F is 6.4:1.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";

// ---------- preference storage ----------
export const SAFETY_PREF_KEY = "caravan_hide_safety_popup";

function readPref() {
  try { return JSON.parse(localStorage.getItem(SAFETY_PREF_KEY) || "null"); } catch { return null; }
}
/** True when the user asked not to see the notice (forever, or until the end of today). */
export function isSafetyNoticeHidden(now = new Date()) {
  const p = readPref();
  if (!p) return false;
  if (p.never) return true;
  if (p.until && new Date(p.until) > now) return true;
  return false;
}
function endOfToday() { const d = new Date(); d.setHours(23, 59, 59, 999); return d.toISOString(); }
/** choice: "today" | "never" | null */
export function saveSafetyPref(choice) {
  try {
    if (choice === "never") localStorage.setItem(SAFETY_PREF_KEY, JSON.stringify({ never: true }));
    else if (choice === "today") localStorage.setItem(SAFETY_PREF_KEY, JSON.stringify({ until: endOfToday() }));
  } catch { /* private mode or storage full: the notice simply shows again next time */ }
}
/** For a settings screen: bring the notice back. */
export function resetSafetyPref() { try { localStorage.removeItem(SAFETY_PREF_KEY); } catch {} }

// ---------- the gate: wrap any contact or payment action ----------
export function useSafetyGate({ cardPaymentsEnabled = false } = {}) {
  const [pending, setPending] = useState(null);   // the action waiting behind the notice
  const guard = useCallback((action) => {
    if (isSafetyNoticeHidden()) { action(); return; }
    setPending(() => action);
  }, []);
  const modal = (
    <SafetyWarningModal
      isOpen={!!pending}
      cardPaymentsEnabled={cardPaymentsEnabled}
      onCancel={() => setPending(null)}
      onConfirm={(choice) => { saveSafetyPref(choice); const run = pending; setPending(null); if (run) run(); }}
    />
  );
  return { guard, modal };
}

// ---------- icons ----------
function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3 5 6v6c0 4.2 3 7.6 7 9 4-1.4 7-4.8 7-9V6z" /><path d="M12 8v4.5" /><path d="M12 16h.01" />
    </svg>
  );
}
function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}
function Dot() { return <span className="mt-2 h-1.5 w-1.5 flex-none rounded-full bg-[#C2002F]" aria-hidden="true" />; }

// ---------- the modal / bottom sheet ----------
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';

export default function SafetyWarningModal({ isOpen, onConfirm, onCancel, cardPaymentsEnabled = false }) {
  const [shown, setShown] = useState(false);      // drives the enter/exit transition
  const [choice, setChoice] = useState(null);     // "today" | "never" | null
  const [dragY, setDragY] = useState(0);          // bottom-sheet drag offset (phones)
  const panelRef = useRef(null), returnTo = useRef(null), drag = useRef(null);
  const titleId = useId(), descId = useId();

  // open: remember the trigger, lock scroll, animate in, focus the dialog; close: restore everything
  useEffect(() => {
    if (!isOpen) return;
    returnTo.current = document.activeElement;
    setChoice(null); setDragY(0);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => { setShown(true); panelRef.current?.focus(); });
    return () => {
      cancelAnimationFrame(raf); setShown(false);
      document.body.style.overflow = prevOverflow;
      if (returnTo.current && typeof returnTo.current.focus === "function") returnTo.current.focus();
    };
  }, [isOpen]);

  // Esc cancels; Tab stays inside the dialog
  const onKeyDown = useCallback((e) => {
    if (e.key === "Escape") { e.stopPropagation(); onCancel(); return; }
    if (e.key !== "Tab" || !panelRef.current) return;
    const items = [...panelRef.current.querySelectorAll(FOCUSABLE)];
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }, [onCancel]);

  // phones: drag the handle down to dismiss
  const onHandleDown = (e) => { drag.current = { y: e.clientY }; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const onHandleMove = (e) => { if (drag.current) setDragY(Math.max(0, e.clientY - drag.current.y)); };
  const onHandleUp = () => { if (!drag.current) return; drag.current = null; if (dragY > 90) onCancel(); else setDragY(0); };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" onKeyDown={onKeyDown}>
      {/* backdrop: clicking it cancels */}
      <div
        className={`absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity duration-200 motion-reduce:transition-none ${shown ? "opacity-100" : "opacity-0"}`}
        onClick={onCancel}
        aria-hidden="true"
      />

      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        style={dragY ? { transform: `translateY(${dragY}px)`, transition: "none" } : undefined}
        className={[
          "relative flex max-h-[92vh] w-full flex-col overflow-y-auto border border-slate-800 bg-[#131B2E] text-[#F8FAFC] outline-none",
          "rounded-t-2xl pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:max-w-md sm:rounded-2xl sm:pb-0",
          "shadow-[0_-12px_40px_-12px_rgba(0,0,0,0.6)] sm:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7)]",
          "transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none",
          shown ? "translate-y-0 opacity-100 sm:scale-100" : "translate-y-full opacity-100 sm:translate-y-2 sm:scale-[0.98] sm:opacity-0",
        ].join(" ")}
      >
        {/* drag handle (phones) */}
        <div
          className="flex cursor-grab touch-none justify-center pb-1 pt-3 sm:hidden"
          onPointerDown={onHandleDown} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onPointerCancel={onHandleUp}
          aria-hidden="true"
        >
          <span className="h-1.5 w-10 rounded-full bg-slate-600" />
        </div>

        <div className="flex flex-col gap-5 px-5 pb-1 pt-3 sm:px-6 sm:pt-6">
          {/* header */}
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-[#C2002F] text-white">
              <ShieldIcon />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <h2 id={titleId} className="text-lg font-bold leading-snug text-[#F8FAFC]">Campus Safety &amp; Payment Notice</h2>
              <p className="mt-0.5 text-sm text-[#94A3B8]">A quick check before you contact the seller or pay.</p>
            </div>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close and go back"
              className="-mr-2 -mt-1 flex h-11 w-11 flex-none items-center justify-center rounded-full text-[#94A3B8] transition-colors hover:bg-white/5 hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC]"
            >
              <CloseIcon />
            </button>
          </div>

          {/* section 1: transaction and personal safety */}
          <ul id={descId} className="flex flex-col gap-3 text-[15px] leading-relaxed text-[#F8FAFC]">
            <li className="flex gap-3"><Dot />Meet in a busy, well-lit campus location and inspect the item before you pay.</li>
            <li className="flex gap-3">
              <Dot />
              <span>
                {cardPaymentsEnabled ? "Card payments through Stripe can be disputed if something goes wrong. " : ""}
                <strong className="font-semibold">Venmo and Zelle can’t be reversed</strong>: only send money in person, after you have the item.
              </span>
            </li>
            <li className="flex gap-3"><Dot />Never wire money or pay with gift cards.</li>
          </ul>

          {/* section 2: visa callout */}
          <div className="rounded-xl border border-[#C2002F]/30 bg-[#C2002F]/10 p-4">
            <p className="text-sm font-semibold text-[#F8FAFC]">F-1 / visa student notice</p>
            <p className="mt-1 text-sm leading-relaxed text-[#CBD5E1]">
              Occasionally selling your own used items is generally fine, but buying items to resell for profit can count as
              unauthorized work. Check with your DSO if you’re unsure.
            </p>
          </div>

          {/* preferences: two choices, at most one */}
          <fieldset className="flex flex-col gap-1">
            <legend className="sr-only">Show this notice again?</legend>
            {[["today", "Don’t show this again today"], ["never", "Don’t show this popup again"]].map(([value, label]) => (
              <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-sm text-[#CBD5E1] hover:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={choice === value}
                  onChange={(e) => setChoice(e.target.checked ? value : null)}
                  className="h-5 w-5 flex-none rounded border-slate-600 bg-[#0B0F19] accent-[#C2002F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC] focus-visible:ring-offset-2 focus-visible:ring-offset-[#131B2E]"
                />
                {label}
              </label>
            ))}
          </fieldset>
        </div>

        {/* actions */}
        <div className="flex flex-col gap-2 px-5 pb-1 pt-2 sm:px-6 sm:pb-6">
          <button
            type="button"
            onClick={() => onConfirm(choice)}
            className="w-full rounded-xl bg-[rgb(194,0,47)] py-3 font-semibold text-white transition-all hover:opacity-90 active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC] focus-visible:ring-offset-2 focus-visible:ring-offset-[#131B2E]"
          >
            I Understand &amp; Continue
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 w-full rounded-xl text-sm font-medium text-[#94A3B8] transition-colors hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC]"
          >
            Not now
          </button>
        </div>
      </section>
    </div>
  );
}

// ---------- example: a listing's action row ----------
export function ListingActionsExample({ listing = { title: "Yellow accent armchair", seller: "Ananya" } }) {
  const { guard, modal } = useSafetyGate({ cardPaymentsEnabled: true });
  const [log, setLog] = useState("");
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" className="min-h-11 rounded-xl bg-[#C2002F] px-4 font-semibold text-white" onClick={() => guard(() => setLog(`Opened chat with ${listing.seller}`))}>Contact seller</button>
        <button type="button" className="min-h-11 rounded-xl border border-[#635BFF]/50 bg-[#635BFF]/15 px-4 font-semibold text-[#F8FAFC]" onClick={() => guard(() => setLog("Started Stripe checkout"))}>Pay with card</button>
        <button type="button" className="min-h-11 rounded-xl border border-[#008CFF]/50 bg-[#008CFF]/15 px-4 font-semibold text-[#F8FAFC]" onClick={() => guard(() => setLog("Opened Venmo"))}>Pay via Venmo</button>
        <button type="button" className="min-h-11 rounded-xl border border-[#7414CA]/60 bg-[#7414CA]/20 px-4 font-semibold text-[#F8FAFC]" onClick={() => guard(() => setLog("Opened Zelle"))}>Pay via Zelle</button>
      </div>
      <p role="status" className="min-h-5 text-sm text-[#94A3B8]">{log}</p>
      {modal}
    </div>
  );
}
