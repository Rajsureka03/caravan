'use client';
import { useCallback, useEffect, useId, useState, useSyncExternalStore } from 'react';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { clearToast, useToast } from '@/components/shell/Toast';
import { getSession } from '@/lib/auth';
import { PLAN_SCOPES, getPlanShare, loadPlanShare, promptDue, savePlanShare, scopeLabel, type PlanScope } from '@/lib/activityPrivacy';

/**
 * Connection plans pop-up (Dec 17, 2026, Raj): opens once, right after a member's first event sign-up or first job
 * application, while user_prefs.has_seen_plan_share_prompt is false. Two choices; closing it saves Friends only.
 * Nothing is pinned on the Events or Jobs screens; Settings › Privacy is where the choice changes later.
 */

/** Two radio choices with a plain description each. Shared by the pop-up and Settings. */
export function PlanScopeChoices({ value, onChange, name }: { value: PlanScope; onChange: (s: PlanScope) => void; name?: string }) {
  const id = useId(), group = name ?? `plan-scope-${id}`;
  return (
    <div role="radiogroup" aria-label="Who sees your plans" className="grid gap-2">
      {PLAN_SCOPES.map(o => (
        <label key={o.k} className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-2xl border px-3 py-3 transition-colors duration-150 ${value === o.k ? 'border-white/40 bg-white/[0.08]' : 'border-white/[0.08] bg-white/[0.03] hover:border-white/20'}`}>
          <input type="radio" name={group} value={o.k} checked={value === o.k} onChange={() => onChange(o.k)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" />
          <span className="grid gap-0.5">
            <span className="text-[15px] font-semibold text-ink">{o.label}</span>
            <span className="text-[13px] text-ink-soft">{o.desc}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

/* 'idle' → 'waiting' (due, but another sheet is open, e.g. the event pass or a job on phones) → 'open'. */
type Phase = 'idle' | 'waiting' | 'open';
let phase: Phase = 'idle'; const subs = new Set<() => void>();
const setPhase = (v: Phase) => { phase = v; subs.forEach(f => f()); };
const usePhase = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => phase, () => 'idle' as Phase);
// Every open GlassSheet locks page scroll until it closes (a closing sheet may still be animating out).
const otherSheetOpen = () => document.documentElement.style.overflow === 'hidden';

/**
 * Asks for the pop-up after a sign-up or application has been saved. Only for a signed-in member who hasn't seen it, so
 * it never shows twice and never for signed-out visitors. Returns true when it will show.
 */
export async function askPlanShareIfDue(): Promise<boolean> {
  if (!getSession() || phase !== 'idle') return false;
  await loadPlanShare();
  if (!promptDue(getPlanShare())) return false;
  setPhase('waiting');
  return true;
}
export const usePlanSharePrompt = () => useCallback(() => askPlanShareIfDue(), []);

/** The pop-up itself. Render once on a page that has sign-ups or applications; it shows nothing until opened. */
export function PlanSharePrompt() {
  const ph = usePhase(), isOpen = ph === 'open', toast = useToast();
  // Open once no other sheet is up, so two dialogs never fight over focus or Escape.
  useEffect(() => {
    if (ph !== 'waiting') return;
    let t = 0;
    // Clear any confirmation still showing (e.g. "Marked applied") so it never sits on top of the pop-up.
    const tryOpen = () => { if (otherSheetOpen()) t = window.setTimeout(tryOpen, 300); else { clearToast(); setPhase('open'); } };
    t = window.setTimeout(tryOpen, 350);
    return () => clearTimeout(t);
  }, [ph]);
  const [pick, setPick] = useState<PlanScope>('friends_only'), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const save = async (scope: PlanScope, closing = false) => {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      await savePlanShare(scope);
      setPhase('idle');
      toast(`${scopeLabel(scope)} can see your plans. Change it any time in Settings.`);
    } catch {
      if (closing) { setPhase('idle'); toast('Couldn’t save your choice, so your plans stay private for now. You’ll be asked again.'); }
      else setErr('Couldn’t save your choice. Check your connection and try again.');
    }
    setBusy(false);
  };
  return (
    <GlassSheet open={isOpen} onClose={() => void save('friends_only', true)} variant="dialog" title="Share your plans?"
      description="You can let other members see the events you sign up for and the jobs you apply to. Choose who:">
      <div className="grid gap-4">
        <PlanScopeChoices value={pick} onChange={setPick} />
        <p className="text-[13px] text-ink-faint">First name and photo only. Blocked people never see your plans. You can change this in Settings › Privacy.</p>
        {err && <p role="alert" className="text-[13px] text-ink">{err}</p>}
        <button type="button" onClick={() => void save(pick)} disabled={busy} aria-busy={busy} className="btn-primary h-11 justify-center">
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </GlassSheet>
  );
}
