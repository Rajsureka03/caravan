'use client';
/**
 * Settings › Profile, second card (Dec 15, 2026): the city People matches near (profiles.current_city) and the member's own
 * LinkedIn profile link (profiles.linkedin_url), both on their own profiles row (own-row RLS policy). The link is shown on
 * their People card as "Open on LinkedIn" to signed-in members who can see them; Caravan never reads LinkedIn.
 */
import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { useSession } from '@/lib/auth';
import { sayError, select, update } from '@/lib/sb';
import { normalizeLinkedIn } from '@/lib/linkedin/link';

const CARD = 'glass rounded-xl2 p-4 sm:p-5 [--sg-r:1.25rem] [--sg-pad:1rem] sm:[--sg-pad:1.25rem]';
const INPUT = 'field h-12 w-full px-4 text-base aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-warm/60';
type Row = { current_city: string | null; linkedin_url?: string | null };

export function WhereAndLinkedIn() {
  const s = useSession(), uid = s?.user.id;
  const [base, setBase] = useState<{ city: string; li: string } | null>(null), [city, setCity] = useState(''), [li, setLi] = useState('');
  const [hasLi, setHasLi] = useState(true), [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), [bad, setBad] = useState(false);

  useEffect(() => {
    if (!uid) return;
    let gone = false;
    const done = (r: Row | undefined, withLi: boolean) => { if (gone) return; const v = { city: r?.current_city ?? '', li: r?.linkedin_url ?? '' }; setHasLi(withLi); setBase(v); setCity(v.city); setLi(v.li); };
    select<Row[]>(`profiles?id=eq.${uid}&select=current_city,linkedin_url`, true).then(r => done(r[0], true))
      // Before the LinkedIn column exists, the city still works.
      .catch(() => select<Row[]>(`profiles?id=eq.${uid}&select=current_city`, true).then(r => done(r[0], false)).catch(() => { if (!gone) setMsg({ ok: false, text: 'Couldn’t load this part of your profile.' }); }));
    return () => { gone = true; };
  }, [uid]);

  if (!s) return null;
  const dirty = !!base && (city.trim() !== base.city || li.trim() !== base.li);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!dirty || busy || !uid) return;
    const n = normalizeLinkedIn(li);
    if (hasLi && !n.ok) { setBad(true); document.getElementById('pf-li')?.focus(); return; }
    setBad(false); setBusy(true); setMsg(null);
    const c = city.trim().replace(/\s+/g, ' ').slice(0, 80);
    const patch: Record<string, unknown> = { current_city: c || null };
    if (hasLi && n.ok) patch.linkedin_url = n.url;
    try {
      await update(`profiles?id=eq.${uid}`, patch);
      const v = { city: c, li: (n.ok && n.url) || '' }; setBase(v); setCity(v.city); setLi(v.li);
      setMsg({ ok: true, text: 'Saved' });
    } catch (err) { setMsg({ ok: false, text: sayError(err, 'Couldn’t save. Try again.') }); }
    setBusy(false);
  }

  return (
    <form onSubmit={save} noValidate aria-label="Where you live and LinkedIn" aria-busy={!base} className={`mt-4 ${CARD} grid gap-4`}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-1.5">
          <label htmlFor="pf-city" className="text-[14px] font-medium text-ink-soft">City you live in</label>
          <input id="pf-city" value={city} onChange={e => { setCity(e.target.value); setMsg(null); }} disabled={!base} autoComplete="address-level2" maxLength={80} placeholder="Atlanta" className={INPUT} aria-describedby="pf-city-h" />
          <p id="pf-city-h" className="text-[13px] text-ink-faint">People shows members near here first.</p>
        </div>
        {hasLi && (
          <div className="grid content-start gap-1.5">
            <label htmlFor="pf-li" className="text-[14px] font-medium text-ink-soft">LinkedIn profile link (optional)</label>
            <input id="pf-li" value={li} onChange={e => { setLi(e.target.value); setBad(false); setMsg(null); }} disabled={!base} inputMode="url" autoComplete="url" maxLength={200}
              placeholder="linkedin.com/in/your-name" className={INPUT} aria-invalid={bad || undefined} aria-describedby={bad ? 'pf-li-e' : 'pf-li-h'} />
            {bad ? <p id="pf-li-e" className="text-[13px] text-warm">Paste your profile link, like linkedin.com/in/your-name.</p>
              : <p id="pf-li-h" className="text-[13px] text-ink-faint">Shown on your People card as “Open on LinkedIn” to signed-in members. Caravan never reads your LinkedIn.</p>}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.06] pt-4">
        <p role="status" aria-live="polite" className={`mr-auto inline-flex items-center gap-1.5 text-sm font-medium ${msg?.ok ? 'text-brand' : 'text-warm'}`}>
          {msg?.ok && <Check size={16} aria-hidden />}{msg?.text}
        </p>
        <button type="submit" disabled={!dirty || busy} aria-disabled={!dirty || busy} className="btn-primary h-11 gap-1.5 px-5 disabled:opacity-50">
          {busy && <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />}{busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}
