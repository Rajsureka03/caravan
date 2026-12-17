'use client';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useToast } from '@/components/shell/Toast';
import { useSession } from '@/lib/auth';
import { chooseActivityPrivacy, useActivityPrivacy } from '@/lib/activityPrivacy';

/**
 * The required sharing choice (Dec 17, 2026). Members who haven't chosen see one quiet card on Events and Jobs, and a
 * toast with "Choose" after they mark an event or a job; nothing blocks the page. Until they choose, both stay private.
 * Settings › Privacy has the same two switches.
 */
const CHECK = 'check';

/** Two choices and one Save. Both start off, so saving without ticking anything keeps everything private. */
export function ActivitySharingForm({ onDone, initial }: { onDone?: () => void; initial?: { events: boolean; jobs: boolean } }) {
  const [events, setEvents] = useState(initial?.events ?? false), [jobs, setJobs] = useState(initial?.jobs ?? false);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const save = async () => {
    setBusy(true); setErr('');
    try { await chooseActivityPrivacy({ events, jobs }); onDone?.(); } catch { setErr('Couldn’t save your choice. Check your connection and try again.'); }
    setBusy(false);
  };
  return (
    <div className="grid gap-3">
      <fieldset className="grid gap-2">
        <legend className="sr-only">What your connections can see</legend>
        <label className="flex min-h-11 items-center gap-3 text-[15px] text-ink">
          <input type="checkbox" checked={events} onChange={e => setEvents(e.target.checked)} className={CHECK} />
          <span>Events I’ve registered for</span>
        </label>
        <label className="flex min-h-11 items-center gap-3 text-[15px] text-ink">
          <input type="checkbox" checked={jobs} onChange={e => setJobs(e.target.checked)} className={CHECK} />
          <span>Jobs I’ve applied to</span>
        </label>
      </fieldset>
      <p className="text-[13px] text-ink-faint">Only your connections, by first name and photo. You can change this any time in Settings › Privacy.</p>
      {err && <p role="alert" className="text-[13px] text-ink">{err}</p>}
      <button type="button" onClick={() => void save()} disabled={busy} aria-busy={busy} className="btn-primary h-11 justify-center sm:w-fit sm:px-6">
        {busy ? 'Saving…' : events || jobs ? 'Save my choice' : 'Keep both private'}
      </button>
    </div>
  );
}

/* One sheet, opened from the toast's "Choose". */
let sheetOpen = false; const subs = new Set<() => void>();
const setSheet = (v: boolean) => { sheetOpen = v; subs.forEach(f => f()); };
const useSheet = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => sheetOpen, () => false);
let dismissed = false; // "Not now" hides the card for this visit; nothing is shared either way.

/** Card on Events and Jobs for a signed-in member who hasn't chosen yet, plus the sheet. Renders nothing otherwise. */
export function ActivityPrivacyPrompt() {
  const session = useSession(), st = useActivityPrivacy(!!session), open = useSheet();
  const [hide, setHide] = useState(dismissed);
  const toast = useToast();
  const due = !!session && st.status === 'ready' && !st.chosen;
  const done = () => { setSheet(false); toast('Your choice is saved.'); };
  return (
    <>
      {due && !hide && (
        <section aria-labelledby="ap-h" className="glass-card grid gap-3 rounded-xl2 p-4">
          <div className="grid gap-1">
            <h2 id="ap-h" className="text-[16px] font-semibold text-ink">Share your plans with your connections?</h2>
            <p className="text-[14px] text-ink-soft">Nothing is shared until you choose. Connections who share theirs show up on events and jobs.</p>
          </div>
          <ActivitySharingForm onDone={() => toast('Your choice is saved.')} />
          <button type="button" onClick={() => { dismissed = true; setHide(true); }}
            className="min-h-11 justify-self-start text-[14px] font-medium text-ink-soft underline decoration-white/30 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
            Not now
          </button>
        </section>
      )}
      <GlassSheet open={open && due} onClose={() => setSheet(false)} title="Share your plans?" description="Nothing is shared until you choose." variant="dialog">
        <ActivitySharingForm onDone={done} />
      </GlassSheet>
    </>
  );
}

/** After marking an event or a job: if the member hasn't chosen, say it's private for now and offer the choice. */
export function useNudgeActivityPrivacy() {
  const session = useSession(), st = useActivityPrivacy(!!session), toast = useToast();
  return useCallback((kind: 'event' | 'job') => {
    if (!session || st.status !== 'ready' || st.chosen) return false;
    toast(`Saved. Only you can see this ${kind} until you choose who sees your plans.`, { label: 'Choose', run: () => setSheet(true) });
    return true;
  }, [session, st, toast]);
}
