'use client';
import { useEffect, useState } from 'react';
import { LoaderCircle, MapPin } from 'lucide-react';
import { useSession } from '@/lib/auth';
import { ago, myShare, setShare, type MyShare } from '@/lib/maps/circle';
import { locate } from '@/lib/maps/store';

/**
 * "Share my location with my circle" (Dec 15, 2026). Off unless the member turns it on. On = their spot right now
 * (rounded by the database to about a block) goes to accepted connections only, for 7 days or until they update it.
 * Caravan never shares the default starting spot as if it were real; off deletes the stored spot.
 */
export function LocationShare({ className = '' }: { className?: string }) {
  const s = useSession();
  const [cur, setCur] = useState<MyShare | null>(null), [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!s) return;
    myShare().then(x => { setCur(x); setLabel(x.label ?? ''); }).catch(() => setMsg('Couldn’t load this setting. Reload to try again.'));
  }, [s?.user.id]);

  async function shareHere() {
    setBusy(true); setMsg(null);
    const u = await locate();
    if (u.source === 'default') {
      setMsg('Caravan couldn’t get your location. Allow location for this site in your browser, then try again.');
      setBusy(false); return;
    }
    try { setCur(await setShare(true, { lat: u.lat, lng: u.lng, label: label.trim() || null })); setMsg('Shared with your circle.'); }
    catch { setMsg('Couldn’t save. Try again.'); }
    setBusy(false);
  }
  async function stop() {
    setBusy(true); setMsg(null);
    try { setCur(await setShare(false)); setMsg('Stopped sharing. Your spot was deleted.'); }
    catch { setMsg('Couldn’t save. Try again.'); }
    setBusy(false);
  }

  if (!s) return null;
  const on = cur?.on === true;
  return (
    <section className={className} aria-labelledby="loc-h">
      <h2 id="loc-h" className="text-[17px] font-semibold">Location</h2>
      <label className="mt-2 flex min-h-12 items-center justify-between gap-3 text-[15px]">
        <span>Share my location with my circle</span>
        <input type="checkbox" className="check" checked={on} disabled={busy || cur === null}
          onChange={e => void (e.target.checked ? shareHere() : stop())} />
      </label>
      <p className="text-[13px] text-ink-faint">Only your connections see it, rounded to about a block. It disappears after 7 days unless you update it.</p>
      {on && (
        <div className="mt-3 grid gap-2">
          <p className="flex items-center gap-2 text-[14px] text-ink-soft"><MapPin size={15} aria-hidden />
            Shared{cur?.label ? ` as “${cur.label}”` : ''} · updated {ago(cur?.updated_at)}</p>
          <label className="grid gap-1 text-[13px] text-ink-soft">Name this spot (optional)
            <input value={label} onChange={e => setLabel(e.target.value)} maxLength={80} placeholder="For example: Library, Tech Square"
              className="min-h-11 rounded-xl border border-white/15 bg-transparent px-3 text-[15px] text-ink placeholder:text-ink-faint focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand" />
          </label>
          <button type="button" onClick={() => void shareHere()} disabled={busy} className="btn-tonal w-fit gap-1.5">
            {busy && <LoaderCircle size={15} aria-hidden className="animate-spin motion-reduce:animate-none" />}Update to where I am now
          </button>
        </div>
      )}
      <p role="status" className="mt-2 min-h-5 text-[13px] text-ink-soft">{msg}</p>
    </section>
  );
}
