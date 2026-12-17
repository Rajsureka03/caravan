'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { refreshProfile, setDiscoverable, useSession } from '@/lib/auth';
import { chooseActivityPrivacy, useActivityPrivacy } from '@/lib/activityPrivacy';
import { useShell } from '@/components/shell/Shell';
import { LocationShare } from '@/components/map/LocationShare';

/**
 * Privacy & context (Dec 14, 2026; a tab of Settings since Dec 15, 2026): the member's real settings on their Caravan account. "Show me to other members" is the
 * same switch as the main app's (profiles.show_in_community) and is what people search respects. The descriptions under
 * each heading were removed at Raj's request; labels only.
 */
const MAIN_APP = 'https://caravan.rajsureka03.workers.dev';
const CARD = 'glass rounded-xl2 p-4 sm:p-5 [--sg-r:1.25rem] [--sg-pad:1rem] sm:[--sg-pad:1.25rem]';

export function PrivacySettings() {
  const s = useSession(), shell = useShell();
  const [saved, setSaved] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { if (s) void refreshProfile(); }, [s?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Activity sharing (Dec 17, 2026): both off until the member chooses; any change here counts as their choice.
  const act = useActivityPrivacy(!!s);
  const ready = act.status === 'ready' ? act : null;
  async function share(patch: { events?: boolean; jobs?: boolean }) {
    if (!ready) return;
    setBusy(true);
    try { await chooseActivityPrivacy({ events: ready.events, jobs: ready.jobs, ...patch }); setSaved('Saved'); } catch { setSaved('Couldn’t save. Try again.'); }
    setBusy(false); setTimeout(() => setSaved(''), 2000);
  }

  const p = s?.profile;
  const shown = p?.show_in_community !== false;
  async function toggle(on: boolean) {
    setBusy(true);
    try { await setDiscoverable(on); setSaved('Saved'); } catch { setSaved('Couldn’t save. Try again.'); }
    setBusy(false); setTimeout(() => setSaved(''), 2000);
  }
  const rows: [string, string | null | undefined][] = [
    ['School', p?.school], ['Major', p?.major], ['Home country', p?.country], ['Languages', p?.languages?.join(', ')], ['City', p?.current_city],
  ];

  return (
    <>
      <p role="status" className="mt-2 h-6 text-sm font-medium text-brand"><AnimatePresence mode="wait">{saved && <motion.span key={saved} className="inline-block" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{saved}</motion.span>}</AnimatePresence></p>

      {!s ? (
        <section className={`mt-2 ${CARD} flex flex-wrap items-center justify-between gap-3`} aria-label="Sign in">
          <p className="text-[15px] text-ink-soft">Sign in to see your settings.</p>
          <button type="button" className="btn-tonal" onClick={shell.openSignIn}>Sign in</button>
        </section>
      ) : <>
        <section className={`mt-2 ${CARD}`} aria-labelledby="find-h">
          <h2 id="find-h" className="text-[17px] font-semibold">Who can find me</h2>
          <label className="mt-2 flex min-h-12 items-center justify-between gap-3 text-[15px]">
            <span>Show me to other members</span>
            <input type="checkbox" checked={shown} disabled={busy || !p} onChange={e => void toggle(e.target.checked)} className="check" />
          </label>
        </section>

        <section className={`mt-4 ${CARD}`} aria-labelledby="act-h">
          <h2 id="act-h" className="text-[17px] font-semibold">Your plans</h2>
          {ready && !ready.chosen && (
            <p className="mt-1 text-[14px] text-ink-soft">You haven’t chosen yet, so nothing is shared. Pick what your connections can see.</p>
          )}
          <label className="mt-2 flex min-h-12 items-center justify-between gap-3 text-[15px]">
            <span>Let my connections see events I’ve registered for</span>
            <input type="checkbox" checked={!!ready?.events} disabled={busy || !ready} onChange={e => void share({ events: e.target.checked })} className="check" />
          </label>
          <label className="flex min-h-12 items-center justify-between gap-3 text-[15px]">
            <span>Let my connections see jobs I’ve applied to</span>
            <input type="checkbox" checked={!!ready?.jobs} disabled={busy || !ready} onChange={e => void share({ jobs: e.target.checked })} className="check" />
          </label>
          {ready && !ready.chosen && (
            <button type="button" className="btn-tonal mt-2" disabled={busy} onClick={() => void share({})}>Keep both private</button>
          )}
          <p className="mt-2 text-[13px] text-ink-faint">
            {act.status === 'unavailable' ? 'This setting isn’t available yet.' : 'Only your connections, by first name and photo. Withdrawn and closed applications never show.'}
          </p>
        </section>

        <LocationShare className={`mt-4 ${CARD}`} />

        <section className={`mt-4 ${CARD}`} aria-labelledby="seen-h">
          <h2 id="seen-h" className="text-[17px] font-semibold">What members see</h2>
          <dl className="mt-2 divide-y divide-ink/10">
            {rows.map(([k, v]) => (
              <div key={k} className="flex min-h-12 items-center justify-between gap-3 text-[15px]">
                <dt>{k}</dt><dd className={v ? 'text-ink-soft' : 'text-ink-faint'}>{v || 'Not added'}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/settings?tab=profile" className="btn-tonal">Edit profile</Link>
            <a href={`${MAIN_APP}/#profile`} target="_blank" rel="noopener" className="btn-tonal">Major & languages in Caravan</a>
          </div>
        </section>
      </>}
    </>
  );
}
