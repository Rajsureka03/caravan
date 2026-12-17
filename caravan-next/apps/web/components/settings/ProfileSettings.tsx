'use client';
import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { useShell } from '@/components/shell/Shell';
import { useCountries } from '@/components/auth/AuthPages';
import { AuthError, getSession, getUserMeta, saveProfileIdentity, updateUserMeta, useSession, type Session, type UserMeta } from '@/lib/auth';
import { CAMPUS_LIST, campusLabel, resolveCampusByName } from '@/lib/campuses';
import { Combo } from './Combo';

/**
 * Settings › Profile (Dec 15, 2026): name, school, year, graduation year and country of origin, kept in the member's own
 * Supabase Auth user_metadata (auth.users). Since Dec 17, 2026 name, school and country of origin are also saved to the
 * member's own public.profiles row (saveProfileIdentity), the real record; sign-up no longer asks for school or country.
 * Saving updates the session at once, so the header name and the Feed / Marketplace campus change without a reload.
 */
const CARD = 'glass rounded-xl2 p-4 sm:p-5 [--sg-r:1.25rem] [--sg-pad:1rem] sm:[--sg-pad:1.25rem]';
const INPUT = 'field h-12 w-full px-4 text-base aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-warm/60';
const YEARS_IN_SCHOOL = ['Freshman', 'Sophomore', 'Junior', 'Senior', 'Master’s / Graduate', 'PhD', 'Alumni / Other'];
const GRAD_YEARS = Array.from({ length: 13 }, (_, i) => String(2020 + i));

interface Form { full_name: string; university: string; academic_year: string; graduation_year: string; home_country: string }
const EMPTY: Form = { full_name: '', university: '', academic_year: '', graduation_year: '', home_country: '' };
const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** What the form starts from. School and Country of origin: the profiles row first (the real record, Dec 17, 2026), then
 *  user_metadata. Name: user_metadata (it keeps the last name), then the row. */
function fromMeta(m: UserMeta, s: Session | null): Form {
  return {
    full_name: str(m.full_name) || [str(m.first_name), str(m.last_name)].filter(Boolean).join(' ') || str(s?.profile?.first_name),
    university: str(s?.profile?.school) || str(m.university) || str(m.school),
    academic_year: str(m.academic_year), graduation_year: str(m.graduation_year),
    home_country: str(s?.profile?.country) || str(m.home_country) || str(m.country),
  };
}

export function ProfileSettings() {
  const s = useSession(), shell = useShell(), countries = useCountries();
  const [base, setBase] = useState<Form | null>(null), [f, setF] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false), [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null), [tried, setTried] = useState(false);
  const [loadErr, setLoadErr] = useState(false);

  useEffect(() => {
    if (!s) return;
    let gone = false;
    setLoadErr(false);
    getUserMeta().then(m => { if (gone || !m) return; const v = fromMeta(m, s); setBase(v); setF(v); }).catch(() => { if (!gone) setLoadErr(true); });
    return () => { gone = true; };
  }, [s?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = !!base && (Object.keys(EMPTY) as (keyof Form)[]).some(k => f[k].trim() !== base[k]);
  // School and Country of origin are optional: they aren't asked at sign-up, so members fill them in here when they like.
  const errs = { full_name: !f.full_name.trim() ? 'Add your name.' : '', university: '' };
  const campus = resolveCampusByName(f.university);
  const campusOpts = useMemo(() => CAMPUS_LIST.map(c => ({ value: c.name, label: c.name, hint: `${campusLabel(c)} · ${c.city}, ${c.state}`, keys: [c.name, ...c.aliases, c.city] })), []);
  const countryOpts = useMemo(() => countries.map(c => ({ value: c, label: c, keys: [c] })), [countries]);
  const set = (k: keyof Form) => (v: string) => { setF(x => ({ ...x, [k]: v })); setBanner(null); };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (errs.full_name || errs.university) { document.getElementById(errs.full_name ? 'pf-name' : 'pf-uni')?.focus(); return; }
    if (!dirty || busy) return;
    setBusy(true); setBanner(null);
    const data = { full_name: f.full_name.trim(), university: f.university.trim(), academic_year: f.academic_year, graduation_year: f.graduation_year, home_country: f.home_country.trim() };
    try {
      const m = await updateUserMeta(data);
      const [first, ...rest] = data.full_name.split(/\s+/);
      await saveProfileIdentity({ first_name: first ?? '', last_name: rest.join(' ') || null, school: data.university || null, country: data.home_country || null, schoolChanged: data.university !== base?.university });
      const v = fromMeta(m, getSession()); setBase(v); setF(v); setTried(false);
      setBanner({ ok: true, text: 'Profile updated' });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof AuthError && err.code === 'signed_out' ? 'You’ve been signed out. Sign in again to save.' : err instanceof AuthError && err.code === 'busy' ? 'Too many saves in a row. Wait a minute and try again.' : 'Couldn’t save your profile. Check your connection and try again.' });
    }
    setBusy(false);
  }

  if (!s) return (
    <section className={`mt-4 ${CARD} flex flex-wrap items-center justify-between gap-3`} aria-label="Sign in">
      <p className="text-[15px] text-ink-soft">Sign in to edit your profile.</p>
      <button type="button" className="btn-tonal" onClick={shell.openSignIn}>Sign in</button>
    </section>
  );
  if (loadErr && !base) return (
    <section className={`mt-4 ${CARD} flex flex-wrap items-center justify-between gap-3`}>
      <p className="text-[15px] text-ink-soft">Couldn’t load your profile.</p>
      <button type="button" className="btn-tonal" onClick={() => { setLoadErr(false); getUserMeta().then(m => { if (m) { const v = fromMeta(m, s); setBase(v); setF(v); } }).catch(() => setLoadErr(true)); }}>Try again</button>
    </section>
  );

  const Label = ({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) => <label htmlFor={htmlFor} className="text-[14px] font-medium text-ink-soft">{children}</label>;
  const Err = ({ id, text }: { id: string; text: string }) => tried && text ? <p id={id} className="text-[13px] text-warm">{text}</p> : null;

  return (
    <form onSubmit={save} noValidate aria-busy={!base} className={`mt-4 ${CARD} grid gap-4`}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-1.5">
          <Label htmlFor="pf-name">Full name</Label>
          <input id="pf-name" value={f.full_name} onChange={e => set('full_name')(e.target.value)} disabled={!base} autoComplete="name" maxLength={100} required
            aria-invalid={(tried && !!errs.full_name) || undefined} aria-describedby={tried && errs.full_name ? 'pf-name-e' : undefined} className={INPUT} />
          <Err id="pf-name-e" text={errs.full_name} />
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor="pf-country">Country of origin</Label>
          <Combo id="pf-country" value={f.home_country} onChange={set('home_country')} options={countryOpts} disabled={!base} placeholder="Search countries" listLabel="Countries" className={INPUT} />
        </div>
        <div className="grid content-start gap-1.5 sm:col-span-2">
          <Label htmlFor="pf-uni">School</Label>
          <Combo id="pf-uni" value={f.university} onChange={set('university')} options={campusOpts} allowCustom disabled={!base} placeholder="Georgia Tech, NYU, UCLA…" listLabel="Universities"
            invalid={tried && !!errs.university} describedBy={tried && errs.university ? 'pf-uni-e' : 'pf-uni-h'} className={INPUT} />
          <Err id="pf-uni-e" text={errs.university} />
          {!(tried && errs.university) && f.university.trim() && (
            <p id="pf-uni-h" className="text-[13px] text-ink-faint">{campus ? `Feed and Marketplace show ${campusLabel(campus)}.` : 'Not one of the listed campuses yet, so Feed and Marketplace show every campus.'}</p>
          )}
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor="pf-year">Year in school</Label>
          <select id="pf-year" value={f.academic_year} onChange={e => set('academic_year')(e.target.value)} disabled={!base} className={`${INPUT} pr-8`}>
            <option value="">Choose…</option>{YEARS_IN_SCHOOL.map(y => <option key={y}>{y}</option>)}
          </select>
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor="pf-grad">Graduation year</Label>
          <select id="pf-grad" value={f.graduation_year} onChange={e => set('graduation_year')(e.target.value)} disabled={!base} className={`${INPUT} pr-8`}>
            <option value="">Choose…</option>{GRAD_YEARS.map(y => <option key={y}>{y}</option>)}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.06] pt-4">
        <p role="status" aria-live="polite" className={`mr-auto inline-flex items-center gap-1.5 text-sm font-medium ${banner?.ok ? 'text-brand' : 'text-warm'}`}>
          {banner?.ok && <Check size={16} aria-hidden />}{banner?.text}
        </p>
        <button type="submit" disabled={!dirty || busy} aria-disabled={!dirty || busy} className="btn-primary h-11 gap-1.5 px-5 disabled:opacity-50">
          {busy && <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />}{busy ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  );
}
