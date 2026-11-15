/**
 * Caravan Subleases v2: React 18 + Tailwind 3 reference (Nov 10, 2026). The live prototype implements the same in
 * caravan-market.js (subCard, filters, openApply, appsBox) with supabase/migrations/20261110_sublease_applications.sql.
 *
 * - Posting: verified current students only (.edu confirmed). Everyone else gets <ListGate kind="sublease"/>.
 *   Browsing, saving, video tours, messaging and applying: incoming and current students.
 * - Apply for Sublease: 4 steps (applicant, lease details, student status, message). Nothing about protected traits is asked;
 *   proof of enrollment is optional, private to the subleaser, and the form warns never to upload passport/I-20/visa/SSN.
 *   Submitting stores the application (sublease_applications, RLS: applicant + subleaser only) and opens Messages with a draft.
 * - Fair housing: a "current roommates: women / men / co-ed" note is allowed only on a room in a shared place.
 * Contrast (dark): rent pill white on slate-900/86 >= 11:1 over any photo; "All-Inclusive" white on emerald-800 7.4:1;
 * room badge gray-900 on gray-200 15:1; term tags indigo-200 on indigo-950 11:1; body gray-100 on gray-900 16:1.
 */
import { useEffect, useRef, useState } from 'react';

export type Room = 'Private room in a shared apartment' | 'Shared room' | 'Studio' | 'Entire apartment';
export interface Sublease {
  id: string; title: string; rent: number; room: Room; beds?: string; area: string; distanceMi?: number; landmark?: string;
  start: string; end: string; furnished: boolean; utilities: boolean; noSSN: boolean; flexMove: boolean; roommates?: 'women' | 'men' | 'mixed';
  posterUrl?: string; videoUrl?: string; school: string;
  lister: { id: string; first: string; major?: string; gradYear?: string; verified: true };
}
export interface Application {
  listingId: string; name: string; school: string; program: string; year: string; status: 'incoming' | 'current'; contact?: string;
  moveIn: string; moveOut: string; roommatePrefs?: string; pets: 'none' | 'cat' | 'dog' | 'other' | 'service'; habits: string[];
  shareVerified: boolean; doc?: File; docType?: string; statement: string; message: string;
}
const SHARED: Room[] = ['Private room in a shared apartment', 'Shared room'];

/* ---------- lease terms (badges + filter chips) ---------- */
export interface Term { id: string; label: string; short: string; a: string; b: string }
export function termsFor(y: number): Term[] {
  const yy = (n: number) => String(n).slice(2);
  return [{ id: `spring${y}`, label: 'Spring Semester', short: `Spring ’${yy(y)}`, a: `${y}-01-10`, b: `${y}-05-08` },
    { id: `summer${y}`, label: 'Summer Sublet', short: `Summer ’${yy(y)}`, a: `${y}-05-15`, b: `${y}-08-10` },
    { id: `fall${y}`, label: 'Fall Semester', short: `Fall ’${yy(y)}`, a: `${y}-08-15`, b: `${y}-12-15` },
    { id: `ay${y}`, label: 'Full Academic Year', short: `Full year ’${yy(y)}–’${yy(y + 1)}`, a: `${y}-08-15`, b: `${y + 1}-05-08` }];
}
const day = (d: string) => Math.floor(new Date(d + 'T12:00:00').getTime() / 864e5);
export function leaseTerms(l: Pick<Sublease, 'start' | 'end'>): Term[] {
  const s = day(l.start), e = day(l.end), y0 = Number(l.start.slice(0, 4));
  let out = [y0 - 1, y0, y0 + 1].flatMap(termsFor).filter((t) => { const ov = Math.min(e, day(t.b)) - Math.max(s, day(t.a)); return ov > 0 && ov >= (day(t.b) - day(t.a)) * (t.id.startsWith('ay') ? 0.8 : 0.6); });
  if (out.some((t) => t.id.startsWith('ay'))) out = out.filter((t) => t.id.startsWith('ay') || t.id.startsWith('summer'));
  return out;
}
export function upcomingTerms(today = new Date().toISOString().slice(0, 10)): Term[] {
  const y = Number(today.slice(0, 4)), all = [y, y + 1].flatMap(termsFor).filter((t) => t.b >= today);
  const sem = all.filter((t) => !t.id.startsWith('ay')).sort((p, q) => p.a.localeCompare(q.a)).slice(0, 3);
  const ay = all.find((t) => t.id.startsWith('ay') && t.a >= today);
  return ay ? [...sem, ay] : sem;
}
export const range = (a: string, b: string) => {
  const A = new Date(a + 'T12:00:00'), B = new Date(b + 'T12:00:00'), o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  return A.getFullYear() === B.getFullYear() ? `${A.toLocaleDateString('en-US', o)} – ${B.toLocaleDateString('en-US', o)}, ${B.getFullYear()}` : `${A.toLocaleDateString('en-US', { ...o, year: 'numeric' })} – ${B.toLocaleDateString('en-US', { ...o, year: 'numeric' })}`;
};

/* ---------- filters ---------- */
export interface SubFilters { campusOnly: boolean; noGuar: boolean; furnished: boolean; walk: boolean; term: string; maxRent: number | 0 }
export const applySubFilters = (all: Sublease[], f: SubFilters, school: string) => all.filter((l) =>
  (!f.campusOnly || l.school === school) && (!f.noGuar || l.noSSN) && (!f.furnished || l.furnished) && (!f.walk || (l.distanceMi ?? 99) < 1)
  && (!f.term || leaseTerms(l).some((t) => t.id === f.term)) && (!f.maxRent || l.rent <= f.maxRent));

/* ---------- card ---------- */
export function SubleaseCard({ l, saved, onSave, onOpen, onApply }: { l: Sublease; saved: boolean; onSave: () => void; onOpen: () => void; onApply: () => void }) {
  const tags = [l.furnished && '🛋️ Furnished', l.noSSN && '📄 No guarantor', l.flexMove && '✈️ Flex move-in', l.utilities && '🔌 All-inclusive'].filter(Boolean) as string[];
  const d = l.distanceMi;
  return (
    <article className="flex flex-col overflow-hidden rounded-[20px] border border-gray-800 bg-gray-900 text-gray-100">
      <div className="relative aspect-[16/10] bg-gray-800">
        <button type="button" onClick={onOpen} aria-label={`${l.videoUrl ? 'Play video tour: ' : 'Open '}${l.title}`} className="group absolute inset-0 block w-full">
          {l.posterUrl && <img src={l.posterUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]" />}
          <span aria-hidden="true" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-900/[.86] px-4 py-2 text-sm font-extrabold text-white transition group-hover:scale-105">▶ Play Video Tour</span>
        </button>
        <span className="absolute bottom-2.5 left-2.5 flex items-center gap-2 rounded-full bg-slate-900/[.88] py-1 pl-3 pr-1.5 text-white">
          <b className="text-[17px]">${l.rent.toLocaleString('en-US')}/mo</b>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${l.utilities ? 'bg-emerald-800 text-white' : 'bg-white text-slate-800'}`}>{l.utilities ? 'All-Inclusive' : '+ Utilities'}</span>
        </span>
        <button type="button" aria-pressed={saved} aria-label={`${saved ? 'Saved: remove' : 'Save'} ${l.title}`} onClick={onSave}
          className={`absolute right-2.5 top-2.5 h-9 w-9 rounded-full text-lg shadow ${saved ? 'bg-red-700 text-white' : 'bg-white/95 text-red-700'}`}>{saved ? '♥' : '♡'}</button>
      </div>
      <div className="flex flex-col gap-1 p-3.5">
        <button type="button" onClick={onOpen} className="text-left text-[15.5px] font-bold leading-snug hover:underline">{l.title}</button>
        <span className="self-start rounded-lg bg-gray-200 px-2 py-0.5 text-[12.5px] font-bold text-gray-900">{l.room.replace(' in a shared apartment', '')}{l.beds ? ` • ${l.beds}` : ''}</span>
        <span className="text-[13px] text-gray-400">📍 {d != null ? `${d.toFixed(1)} mi from ${l.landmark || 'campus'}${d < 1 ? ' · Walkable' : ''}` : l.area}</span>
        <span className="text-[13px] text-gray-400">📅 {range(l.start, l.end)}</span>
        <span className="mt-1 flex flex-wrap gap-1">
          {leaseTerms(l).map((t) => <span key={t.id} className="rounded-full bg-indigo-950 px-2 py-0.5 text-xs font-semibold text-indigo-200">{t.label}</span>)}
          {tags.slice(0, 2).map((t) => <span key={t} className="rounded-full bg-gray-800 px-2 py-0.5 text-xs font-semibold text-gray-200">{t}</span>)}
          {tags.length > 2 && <span className="rounded-full bg-gray-800 px-2 py-0.5 text-xs font-semibold text-gray-200">+{tags.length - 2}</span>}
        </span>
        <span className="mt-1.5 flex items-center gap-2.5">
          <span aria-hidden="true" className="grid h-[34px] w-[34px] flex-none place-items-center rounded-full bg-orange-200 text-[13px] font-extrabold text-orange-900">{l.lister.first.slice(0, 2).toUpperCase()}</span>
          <span className="min-w-0"><b className="block text-sm">{l.lister.first}</b>
            <span className="text-[12.5px] font-semibold text-emerald-400">✓ {['Verified student', l.lister.major, l.lister.gradYear && `Class of ${l.lister.gradYear}`].filter(Boolean).join(' · ')}</span></span>
        </span>
        <button type="button" onClick={onApply} className="mt-2 min-h-[42px] w-full rounded-full bg-amber-200 font-bold text-gray-950">Apply for Sublease</button>
      </div>
    </article>
  );
}

/* ---------- gate ---------- */
export function ListGate({ kind, onVerify, onClose }: { kind: 'sublease' | 'item'; onVerify: () => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-start justify-center bg-black/55 px-3 pt-[12vh]" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="lg-t" className="w-full max-w-[460px] rounded-[22px] border border-gray-700 bg-gray-900 p-5 text-gray-100">
        <h2 id="lg-t" className="text-xl font-semibold">{kind === 'sublease' ? 'Only verified current students can list subleases.' : 'Only verified current students can list items.'}</h2>
        <p className="mt-1.5 text-gray-300">Verify your .edu email to unlock listing privileges.</p>
        <div className="mt-4 flex gap-2"><button type="button" autoFocus onClick={onVerify} className="min-h-[42px] rounded-full bg-amber-200 px-5 font-bold text-gray-950">Verify my .edu email</button>
          <button type="button" onClick={onClose} className="min-h-[42px] rounded-full border border-gray-600 px-4 font-semibold">Keep browsing</button></div>
      </div>
    </div>
  );
}

/* ---------- Apply for Sublease (4 steps) ---------- */
const STEPS = ['Applicant', 'Lease details', 'Student status', 'Message'] as const;
const HABITS = ['Non-smoker', 'Early riser', 'Night owl', 'Quiet / study-focused', 'Social', 'Cooks often', 'Keeps shared spaces tidy'];
export function validateStep(step: number, a: Application): string {
  if (step === 1) { if (a.name.trim().length < 2) return 'Add your name.'; if (!a.school.trim()) return 'Add your university.'; }
  if (step === 2 && (!a.moveIn || !a.moveOut || a.moveOut <= a.moveIn)) return 'Add your move-in and move-out dates (move-out after move-in).';
  if (step === 3 && a.doc && (a.doc.size > 8 * 1048576 || !/^(application\/pdf|image\/(jpeg|png|webp))$/.test(a.doc.type))) return 'Attach a PDF, JPG or PNG under 8 MB.';
  if (step === 4) { if (a.statement.trim().length < 40) return 'Write a short personal statement (at least 40 characters).'; if (a.message.trim().length < 10) return 'Add a message to the subleaser.'; }
  return '';
}
export function ApplyModal({ l, initial, verifiedLabel, onSubmit, onClose }: {
  l: Sublease; initial: Application; verifiedLabel: string;
  onSubmit: (a: Application) => Promise<void>;   // store it, then open Messages with a draft
  onClose: () => void;
}) {
  const [step, setStep] = useState(1);
  const [a, setA] = useState<Application>(initial);
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const set = (p: Partial<Application>) => { setA((x) => ({ ...x, ...p })); setErr(''); };
  useEffect(() => { box.current?.querySelector<HTMLElement>('input,select,textarea,button[data-first]')?.focus(); }, [step]);
  const next = async () => {
    const e = validateStep(step, a) || (step === 4 && !agree ? 'Tick the box to confirm you’ve read the safety note.' : '');
    if (e) { setErr(e); return; }
    if (step < 4) { setStep(step + 1); return; }
    setBusy(true);
    try { await onSubmit(a); onClose(); } catch (x) { console.error('Sublease application error:', x); setErr('Couldn’t send your application. Try again.'); setBusy(false); }
  };
  const input = 'w-full rounded-xl border border-gray-700 bg-[#0B1220] px-3 py-2.5 text-gray-100';
  const lab = 'flex flex-col gap-1.5 text-sm font-semibold text-gray-200';
  return (
    <div className="fixed inset-0 z-50 overflow-auto bg-black/55 px-3 py-6" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="ap-t" className="mx-auto flex max-w-[640px] flex-col gap-3.5 rounded-[22px] border border-gray-700 bg-gray-900 p-5 text-gray-100">
        <h2 id="ap-t" className="text-2xl font-semibold">Apply for “{l.title}”</h2>
        <ol aria-label="Application steps" className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {STEPS.map((s, i) => <li key={s} aria-current={i + 1 === step ? 'step' : undefined}
            className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12.5px] font-bold ${i + 1 === step ? 'bg-amber-200 text-gray-950' : i + 1 < step ? 'bg-emerald-900 text-emerald-100' : 'bg-gray-800 text-gray-300'}`}>
            <span aria-hidden="true">{i + 1 < step ? '✓' : i + 1}</span>{s}</li>)}
        </ol>
        {step === 1 && <div className="grid gap-3 sm:grid-cols-2">
          <label className={lab}>Full name<input className={input} value={a.name} onChange={(e) => set({ name: e.target.value })} /></label>
          <label className={lab}>University<input className={input} value={a.school} onChange={(e) => set({ school: e.target.value })} /></label>
          <label className={lab}>Program / major<input className={input} value={a.program} onChange={(e) => set({ program: e.target.value })} /></label>
          <label className={lab}>Year<input className={input} value={a.year} onChange={(e) => set({ year: e.target.value })} /></label>
          <fieldset className="sm:col-span-2"><legend className="text-sm font-bold">Enrollment status</legend>
            <div role="radiogroup" className="mt-1 inline-flex overflow-hidden rounded-full border border-gray-600">{(['incoming', 'current'] as const).map((s) =>
              <button key={s} type="button" role="radio" aria-checked={a.status === s} data-first onClick={() => set({ status: s })}
                className={`min-h-10 px-4 font-semibold ${a.status === s ? 'bg-amber-200 text-gray-950' : 'text-gray-200'}`}>{s === 'incoming' ? 'Incoming student' : 'Current student'}</button>)}</div></fieldset>
          <label className={`${lab} sm:col-span-2`}>Contact info (optional)<input className={input} value={a.contact ?? ''} placeholder="Shared only with this subleaser" onChange={(e) => set({ contact: e.target.value })} /></label>
        </div>}
        {step === 2 && <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2"><label className={lab}>Move-in<input type="date" className={input} value={a.moveIn} onChange={(e) => set({ moveIn: e.target.value })} /></label>
            <label className={lab}>Move-out<input type="date" className={input} value={a.moveOut} onChange={(e) => set({ moveOut: e.target.value })} /></label></div>
          <label className={lab}>Roommate preferences (optional)<textarea className={input} value={a.roommatePrefs ?? ''} onChange={(e) => set({ roommatePrefs: e.target.value })} /></label>
          <label className={lab}>Pets<select className={input} value={a.pets} onChange={(e) => set({ pets: e.target.value as Application['pets'] })}>
            <option value="none">No pets</option><option value="cat">I have a cat</option><option value="dog">I have a dog</option><option value="other">Other pet</option><option value="service">Service or support animal</option></select></label>
          <fieldset><legend className="text-sm font-bold">Habits (optional)</legend><div className="mt-1 grid gap-2 sm:grid-cols-2">{HABITS.map((h) =>
            <label key={h} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={a.habits.includes(h)} onChange={(e) => set({ habits: e.target.checked ? [...a.habits, h] : a.habits.filter((x) => x !== h) })} />{h}</label>)}</div></fieldset>
        </div>}
        {step === 3 && <div className="flex flex-col gap-3">
          <label className="flex gap-2.5 text-sm"><input type="checkbox" checked={a.shareVerified} onChange={(e) => set({ shareVerified: e.target.checked })} />
            <span>Share my Caravan status<small className="block text-gray-400">{verifiedLabel}</small></span></label>
          <label className={lab}>Proof of enrollment (optional)<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => set({ doc: e.target.files?.[0] })} /></label>
          <p className="rounded-xl bg-amber-950/60 px-3 py-2 text-sm text-amber-100">Only this subleaser can open it. Cover ID numbers and your date of birth. Never upload your passport, I-20, visa or SSN.</p>
        </div>}
        {step === 4 && <div className="flex flex-col gap-3">
          <label className={lab}>Personal statement<textarea className={`${input} min-h-[110px]`} value={a.statement} onChange={(e) => set({ statement: e.target.value })} /></label>
          <label className={lab}>Message to {l.lister.first.split(' ')[0]}<textarea className={input} value={a.message} onChange={(e) => set({ message: e.target.value })} /></label>
          <label className="flex gap-2.5 text-sm"><input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); setErr(''); }} />
            I understand an application isn’t a lease. I won’t pay a deposit before seeing the place and the lease.</label>
        </div>}
        {err && <p role="alert" className="rounded-xl bg-red-950 px-3 py-2 text-sm text-red-200">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => (step > 1 ? setStep(step - 1) : onClose())} className="min-h-[42px] rounded-full border border-gray-600 px-4 font-semibold">{step > 1 ? 'Back' : 'Cancel'}</button>
          <button type="button" disabled={busy} onClick={next} className="min-h-[42px] rounded-full bg-amber-200 px-5 font-bold text-gray-950 disabled:opacity-60">
            {busy ? 'Sending…' : step < 4 ? `Next: ${STEPS[step]}` : 'Submit application'}</button>
        </div>
      </div>
    </div>
  );
}
export const roommateNoteAllowed = (room: Room) => SHARED.includes(room);
