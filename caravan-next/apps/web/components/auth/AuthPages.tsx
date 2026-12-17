'use client';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { dropIn } from '@/components/motion/primitives';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, Check, Eye, EyeOff, Loader2, MailCheck } from 'lucide-react';
import {
  AuthError, MAIN_APP, finishFromUrl, providerUrl, sendReset, signIn, signInWithGoogle, signOut, signUp, useSession,
} from '@/lib/auth';

/** The slice of Google Identity Services (accounts.google.com/gsi/client) the Google button uses. */
interface GsiGlobal { accounts?: { id?: {
  initialize(o: { client_id: string; nonce: string; callback: (r: { credential: string }) => void; [k: string]: unknown }): void;
  renderButton(el: HTMLElement, o: Record<string, unknown>): void;
} } }

/*
 * Sign in and Sign up for /next (Dec 14, 2026). Same Caravan accounts as the main app (Supabase Auth). Built only from the
 * /chat design system: the obsidian grid canvas from the layout, one glass card (glass-card, rounded-xl2), glass inputs
 * (.field, 48px, 16px text so phones don't zoom), the near-white pill as the one primary action (.btn-primary), glass pills
 * for secondary actions (.btn-secondary), Lucide icons at 16-20px, the system font, zinc ink colours, warm for errors.
 */

const MSG: Record<string, string> = {
  invalid: 'That email and password don’t match a Caravan account.',
  unconfirmed: 'Confirm your email first, using the link Caravan sent you.',
  busy: 'Too many tries. Wait a minute and try again.',
  off: 'Sign-in isn’t set up on this preview.',
  exists: 'There’s already a Caravan account for this email. Sign in instead.',
  weak: 'Choose a stronger password: 10 or more characters with a capital, a small letter, a number and a symbol.',
  bad_email: 'That email address doesn’t look right.',
  closed: 'New sign-ups are paused right now.',
  failed: 'Couldn’t reach Caravan. Check your connection and try again.',
};
const say = (e: unknown) => MSG[e instanceof AuthError ? e.code : 'failed'] ?? MSG.failed!;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GSI_CLIENT = '316692172158-a1g3g0s6jinpcm28494htqb3d8it4cel.apps.googleusercontent.com';   // the main app's public Google client
const GOOGLE_ORIGIN = new URL(MAIN_APP).origin;   // Google only accepts the account picker on the main site's address

/** The email typed on one page is still there after switching to the other. */
let draftEmail = '';

/** Where to go after signing in or signing up (Dec 16, 2026, Raj): always Welcome Back (/), Caravan's home and AI hub,
 *  whatever page sent the member here. A question asked before signing in waits there (lib/askHandoff). */
const AFTER_AUTH = '/';
function useNext() { return AFTER_AUTH; }
/** The same ?next= for the link to the other page, so switching keeps the way back. */
function useQs() { const s = useSearchParams()?.toString(); return s ? `?${s}` : ''; }
/** This page's address, for links that come back here (confirmation emails, Facebook). */
const here = () => typeof window === 'undefined' ? '' : location.origin + location.pathname + location.search;

/* --------------------------------------------------------------------------------------------- shared pieces */

function Frame({ title, intro, children, foot, wide = false }: { title: string; intro: string; children: ReactNode; foot?: ReactNode; wide?: boolean }) {
  return (
    <div className={`mx-auto grid w-full gap-4 py-4 sm:py-6 ${wide ? 'max-w-[600px]' : 'max-w-[440px]'}`}>
      <section aria-labelledby="auth-h" className="glass-card grid gap-5 rounded-xl2 p-5 sm:p-7">
        <header className="grid gap-1">
          <h1 id="auth-h" className="text-[26px] font-semibold leading-tight tracking-display text-ink">{title}</h1>
          <p className="text-[15px] text-ink-soft">{intro}</p>
        </header>
        {children}
      </section>
      {foot && <p className="text-center text-[14px] text-ink-soft">{foot}</p>}
    </div>
  );
}

function Field({ label, error, hint, children, id }: { label: string; error?: string; hint?: string; children: (a: { id: string; describedBy?: string; invalid: boolean }) => ReactNode; id?: string }) {
  const auto = useId(), fid = id ?? auto, eid = `${fid}-e`, hid = `${fid}-h`;
  const describedBy = [error ? eid : '', hint ? hid : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="grid min-w-0 gap-1.5">
      <label htmlFor={fid} className="text-[14px] font-medium text-ink-soft">{label}</label>
      {children({ id: fid, describedBy, invalid: !!error })}
      {hint && !error && <p id={hid} className="text-[13px] text-ink-faint">{hint}</p>}
      {error && <p id={eid} className="flex items-start gap-1.5 text-[13px] text-warm"><AlertCircle size={14} aria-hidden className="mt-0.5 shrink-0" />{error}</p>}
    </div>
  );
}
const INPUT = 'field h-12 w-full px-4 text-base aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-warm/60';

function Password({ id, value, onChange, describedBy, invalid, autoComplete }: { id: string; value: string; onChange: (v: string) => void; describedBy?: string; invalid: boolean; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={e => onChange(e.target.value)}
        aria-invalid={invalid || undefined} aria-describedby={describedBy} className={`${INPUT} pr-14`} />
      <button type="button" onClick={() => setShow(v => !v)} aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'} aria-controls={id}
        className="btn-icon absolute right-0.5 top-0.5 h-11 w-11">{show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}</button>
    </div>
  );
}

function Banner({ tone, children }: { tone: 'error' | 'ok'; children: ReactNode }) {
  return tone === 'error'
    ? <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-warm/30 bg-warm-soft px-4 py-3 text-[14px] text-ink"><AlertCircle size={18} aria-hidden className="mt-px shrink-0 text-warm" /><div className="min-w-0 [overflow-wrap:anywhere]">{children}</div></div>
    : <div role="status" className="flex items-start gap-2.5 rounded-xl border border-white/[0.12] bg-white/[0.06] px-4 py-3 text-[14px] text-ink"><Check size={18} aria-hidden className="mt-px shrink-0" /><div className="min-w-0">{children}</div></div>;
}

function Submit({ busy, label, busyLabel }: { busy: boolean; label: string; busyLabel: string }) {
  return (
    <button type="submit" disabled={busy} aria-busy={busy} className="btn-primary h-12 w-full text-[15px]">
      {busy ? <><Loader2 size={18} aria-hidden className="animate-spin motion-reduce:animate-none" />{busyLabel}</> : label}
    </button>
  );
}

const Divider = () => (
  <div className="flex items-center gap-3 text-[13px] text-ink-faint" aria-hidden><span className="h-px flex-1 bg-white/[0.08]" />or<span className="h-px flex-1 bg-white/[0.08]" /></div>
);

/** Google's own account picker (popup, no redirect) on the main site's address; Facebook through Supabase. */
function Providers({ onDone, onError, mode, row = false }: { onDone: () => void; onError: (m: string) => void; mode: 'in' | 'up'; row?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [google, setGoogle] = useState<'loading' | 'ready' | 'elsewhere' | 'blocked'>('loading');
  useEffect(() => {
    if (location.origin !== GOOGLE_ORIGIN) { setGoogle('elsewhere'); return; }
    let gone = false;
    const run = async () => {
      const w = window as unknown as { google?: GsiGlobal };
      if (!w.google?.accounts?.id) await new Promise<void>((ok, no) => {
        const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = () => ok(); s.onerror = () => no(new Error('gsi')); document.head.appendChild(s);
      });
      const raw = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('');
      const hashed = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))), b => b.toString(16).padStart(2, '0')).join('');
      if (gone || !box.current) return;
      w.google!.accounts!.id!.initialize({ client_id: GSI_CLIENT, nonce: hashed, ux_mode: 'popup', itp_support: true, use_fedcm_for_prompt: true,
        callback: async (r: { credential: string }) => { try { await signInWithGoogle(r.credential, raw); onDone(); } catch (e) { onError('Google sign-in didn’t finish. ' + say(e)); } } });
      w.google!.accounts!.id!.renderButton(box.current, { type: 'standard', theme: 'filled_black', size: 'large', shape: 'pill', text: mode === 'up' ? 'signup_with' : 'continue_with', logo_alignment: 'center', width: Math.min(box.current.clientWidth || 360, 400) });
      setGoogle('ready');
    };
    run().catch(() => !gone && setGoogle('blocked'));
    return () => { gone = true; };
  }, [mode, onDone, onError]);
  return (
    <div className={`grid gap-2.5 ${row ? 'sm:grid-cols-2' : ''}`}>
      {google === 'elsewhere' || google === 'blocked'
        ? <a href={`${MAIN_APP}/#${mode === 'up' ? 'start' : 'login'}`} className="btn-secondary h-12 w-full text-[15px]"><GoogleMark />Continue with Google<span className="sr-only"> in the Caravan app</span></a>
        /* color-scheme must match Google's frame (light): a mismatch makes Chrome paint an opaque white box behind the button (Dec 15, 2026) */
        : <div ref={box} className="flex h-12 w-full items-center justify-center [color-scheme:light]" aria-busy={google === 'loading'} />}
      <a href={providerUrl('facebook', here())} className="btn-secondary h-12 w-full text-[15px]"><FacebookMark />Continue with Facebook</a>
    </div>
  );
}
const GoogleMark = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" /><path fill="#FBBC05" d="M5.84 14.09A6.6 6.6 0 0 1 5.49 12c0-.73.13-1.43.35-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.6 10.6 0 0 0 12 1 11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" /></svg>
);
const FacebookMark = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false"><path fill="#1877F2" d="M24 12a12 12 0 1 0-13.88 11.85v-8.38H7.08V12h3.04V9.36c0-3 1.79-4.67 4.53-4.67 1.31 0 2.68.23 2.68.23v2.95h-1.51c-1.49 0-1.95.92-1.95 1.87V12h3.32l-.53 3.47h-2.79v8.38A12 12 0 0 0 24 12z" /></svg>
);

/** Back from a confirmation email or Facebook: finish signing in, or say what went wrong. */
function useFinishLink(next: string) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null);
  useEffect(() => {
    finishFromUrl().then(r => {
      if (!r) return;
      if (r.ok) router.replace(next);
      else setMsg({ tone: 'error', text: r.message });
    });
  }, [next, router]);
  return msg;
}

function SignedIn({ next }: { next: string }) {
  const s = useSession();
  return (
    <Frame title="You’re signed in" intro={`Signed in as ${s?.user.email ?? 'a Caravan member'}.`}>
      <div className="grid gap-2.5">
        <Link href={next} className="btn-primary h-12 w-full text-[15px]">Continue</Link>
        <button type="button" onClick={() => void signOut()} className="btn-secondary h-12 w-full text-[15px]">Sign out</button>
      </div>
    </Frame>
  );
}

/* --------------------------------------------------------------------------------------------- sign in */

export function SignInPage() {
  const qs = useQs(), router = useRouter(), next = useNext(), session = useSession(), linkMsg = useFinishLink(next);
  const [email, setEmail] = useState(draftEmail), [pw, setPw] = useState('');
  const [errs, setErrs] = useState<{ email?: string; pw?: string }>({}), [fail, setFail] = useState(''), [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'in' | 'reset' | 'sent'>('in');
  useEffect(() => { draftEmail = email; }, [email]);
  const done = useMemo(() => () => router.replace(next), [router, next]);

  if (session && mode === 'in') return <SignedIn next={next} />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy) return;
    const v = { email: !email.trim() ? 'Enter your email.' : !EMAIL.test(email.trim()) ? 'That email address doesn’t look right.' : undefined, pw: mode === 'in' && !pw ? 'Enter your password.' : undefined };
    setErrs(v); setFail('');
    if (v.email || v.pw) { document.getElementById(v.email ? 'si-email' : 'si-pw')?.focus(); return; }
    setBusy(true);
    try {
      if (mode === 'reset') { await sendReset(email); setMode('sent'); }
      else { await signIn(email, pw); setPw(''); done(); }
    } catch (x) { setFail(say(x)); }
    finally { setBusy(false); }
  };

  if (mode === 'sent') return (
    <Frame title="Check your email" intro={`If ${email.trim()} has a Caravan account, a link to set a new password is on its way.`}
      foot={<button type="button" onClick={() => setMode('in')} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink underline decoration-white/30 underline-offset-4"><ArrowLeft size={16} aria-hidden />Back to sign in</button>}>
      <Banner tone="ok">The link opens Caravan, where you choose the new password. Then sign in here with it.</Banner>
    </Frame>
  );

  const reset = mode === 'reset';
  return (
    <Frame title={reset ? 'Reset your password' : 'Sign in to Caravan'} intro={reset ? 'We’ll email you a link to choose a new one.' : 'Welcome back. Same account as the Caravan app.'}
      foot={reset
        ? <button type="button" onClick={() => { setMode('in'); setFail(''); }} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink underline decoration-white/30 underline-offset-4"><ArrowLeft size={16} aria-hidden />Back to sign in</button>
        : <>New to Caravan? <Link href={`/signup/${qs}`} className="inline-flex min-h-11 items-center font-semibold text-ink underline decoration-white/30 underline-offset-4">Create an account</Link></>}>
      {linkMsg && <Banner tone={linkMsg.tone}>{linkMsg.text}</Banner>}
      {fail && <Banner tone="error">{fail}</Banner>}
      {!reset && <><Providers mode="in" onDone={done} onError={setFail} /><Divider /></>}
      <form onSubmit={submit} noValidate className="grid gap-4">
        <Field label="Email" id="si-email" error={errs.email}>{a =>
          <input id={a.id} type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} value={email} onChange={e => setEmail(e.target.value)}
            aria-invalid={a.invalid || undefined} aria-describedby={a.describedBy} className={INPUT} />}</Field>
        {!reset && (
          <Field label="Password" id="si-pw" error={errs.pw}>{a => <Password id={a.id} value={pw} onChange={setPw} describedBy={a.describedBy} invalid={a.invalid} autoComplete="current-password" />}</Field>
        )}
        {!reset && (
          <button type="button" onClick={() => { setMode('reset'); setFail(''); setErrs({}); }} className="-mt-2 justify-self-end text-[14px] font-medium text-ink-soft underline decoration-white/20 underline-offset-4 hover:text-ink min-h-11">Forgot password?</button>
        )}
        <Submit busy={busy} label={reset ? 'Send reset link' : 'Sign in'} busyLabel={reset ? 'Sending…' : 'Signing in…'} />
      </form>
    </Frame>
  );
}

/* --------------------------------------------------------------------------------------------- sign up */

interface School { unitid: number; name: string; city: string | null; state: string | null }
const SB_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, ''), SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON || '';

/** Countries by name in the visitor's language, from the browser's own list of regions (no data file to ship). */
export function useCountries() {
  return useMemo(() => {
    const dn = typeof Intl !== 'undefined' && 'DisplayNames' in Intl ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
    if (!dn) return [] as string[];
    const skip = new Set(['EU', 'EZ', 'UN', 'QO', 'XA', 'XB', 'ZZ', 'AC', 'CP', 'DG', 'EA', 'IC', 'TA', 'CQ', 'XK']), out = new Set<string>();
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const c = String.fromCharCode(a, b); if (skip.has(c)) continue;
      const n = dn.of(c); if (n && n !== c && !/Unknown/i.test(n)) out.add(n);
    }
    return [...out].sort((x, y) => x.localeCompare(y));
  }, []);
}

/** School search over Caravan's US school list (public.schools, readable by anyone). */
function SchoolPicker({ value, onPick, error }: { value: School | null; onPick: (s: School | null) => void; error?: string }) {
  const [q, setQ] = useState(value?.name ?? ''), [hits, setHits] = useState<School[]>([]), [open, setOpen] = useState(false), [at, setAt] = useState(0);
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2 || (value && value.name === q)) { setHits([]); return; }
    const ctl = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const v = t.replace(/[*,()]/g, ' ');
        const r = await fetch(`${SB_URL}/rest/v1/schools?select=unitid,name,city,state&or=(name.ilike.*${encodeURIComponent(v)}*,short_name.ilike.*${encodeURIComponent(v)}*)&limit=20`, { headers: { apikey: SB_KEY }, signal: ctl.signal });
        const rows = r.ok ? await r.json() as School[] : [];
        const low = t.toLowerCase();
        rows.sort((a, b) => Number(b.name.toLowerCase().startsWith(low)) - Number(a.name.toLowerCase().startsWith(low)) || a.name.length - b.name.length);
        setHits(rows.slice(0, 8)); setOpen(true); setAt(0);
      } catch { /* typing on */ }
    }, 200);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [q, value]);
  const pick = (s: School) => { onPick(s); setQ(s.name); setOpen(false); };
  return (
    <Field label="School or alma mater" id="su-school" error={error}>{a => (
      <div className="relative">
        <input id={a.id} role="combobox" aria-expanded={open && hits.length > 0} aria-controls="su-school-list" aria-autocomplete="list"
          aria-activedescendant={open && hits[at] ? `su-s-${hits[at]!.unitid}` : undefined} autoComplete="off" placeholder="Georgia Tech, NYU, UCLA…"
          value={q} onChange={e => { setQ(e.target.value); if (value) onPick(null); }} onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onKeyDown={e => {
            if (!open || !hits.length) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); setAt(i => (i + 1) % hits.length); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(i => (i + hits.length - 1) % hits.length); }
            else if (e.key === 'Enter') { e.preventDefault(); pick(hits[at]!); }
            else if (e.key === 'Escape') setOpen(false);
          }}
          aria-invalid={a.invalid || undefined} aria-describedby={a.describedBy} className={INPUT} />
        <AnimatePresence>{open && q.trim().length >= 2 && !value && (
          <motion.ul {...dropIn} style={{ transformOrigin: 'top center' }} id="su-school-list" role="listbox" aria-label="Schools" className="glass-float absolute inset-x-0 top-[calc(100%+6px)] z-30 max-h-72 overflow-y-auto rounded-xl p-1">
            {hits.length ? hits.map((s, i) => (
              <li key={s.unitid} id={`su-s-${s.unitid}`} role="option" aria-selected={i === at}
                onMouseDown={e => { e.preventDefault(); pick(s); }}
                className={`flex min-h-11 cursor-pointer flex-col justify-center rounded-lg px-3 py-1.5 ${i === at ? 'bg-white/[0.08]' : ''}`}>
                <span className="text-[15px] text-ink">{s.name}</span>
                {s.city && <span className="text-[13px] text-ink-faint">{s.city}, {s.state}</span>}
              </li>
            )) : <li className="px-3 py-2.5 text-[14px] text-ink-soft">No US school by that name.</li>}
          </motion.ul>
        )}</AnimatePresence>
      </div>
    )}</Field>
  );
}

const PW_RULES: [RegExp, string][] = [[/.{10,}/, '10+ characters'], [/[A-Z]/, 'a capital'], [/[a-z]/, 'a small letter'], [/\d/, 'a number'], [/[^A-Za-z0-9]/, 'a symbol']];

export function SignUpPage() {
  const qs = useQs(), router = useRouter(), next = useNext(), session = useSession(), linkMsg = useFinishLink(next), countries = useCountries();
  const [f, setF] = useState({ first: '', last: '', email: draftEmail, pw: '', country: '', city: '' });
  const [school, setSchool] = useState<School | null>(null);
  const [errs, setErrs] = useState<Record<string, string | undefined>>({}), [fail, setFail] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  useEffect(() => { draftEmail = f.email; }, [f.email]);
  const done = useMemo(() => () => router.replace(next), [router, next]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(v => ({ ...v, [k]: e.target.value }));
  const missing = PW_RULES.filter(([r]) => !r.test(f.pw)).map(([, n]) => n);

  if (session && !sent) return <SignedIn next={next} />;
  if (sent) return (
    <Frame title="Check your email" intro={`We sent a link to ${f.email.trim()}. Open it to confirm your account.`}
      foot={<>Already confirmed? <Link href={`/signin/${qs}`} className="inline-flex min-h-11 items-center font-semibold text-ink underline decoration-white/30 underline-offset-4">Sign in</Link></>}>
      <div className="flex items-start gap-3 text-[15px] text-ink-soft"><MailCheck size={20} aria-hidden className="mt-0.5 shrink-0 text-ink" />The link brings you back here, signed in. It can take a minute to arrive; check spam too.</div>
    </Frame>
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy) return;
    const v: Record<string, string | undefined> = {
      first: f.first.trim() ? undefined : 'Enter your first name.',
      email: !f.email.trim() ? 'Enter your email.' : !EMAIL.test(f.email.trim()) ? 'That email address doesn’t look right.' : undefined,
      pw: !f.pw ? 'Choose a password.' : missing.length ? `Add ${missing.join(', ')}.` : undefined,
      school: school ? undefined : 'Pick your school from the list.',
      country: f.country ? undefined : 'Choose your home country.',
      city: f.city.trim() ? undefined : 'Add your US city.',
    };
    setErrs(v); setFail('');
    const first = ['first', 'email', 'pw', 'school', 'country', 'city'].find(k => v[k]);
    if (first) { document.getElementById({ first: 'su-first', email: 'su-email', pw: 'su-pw', school: 'su-school', country: 'su-country', city: 'su-city' }[first]!)?.focus(); return; }
    setBusy(true);
    try {
      const r = await signUp({ email: f.email, password: f.pw, firstName: f.first, lastName: f.last, country: f.country, school: school && { unitid: school.unitid, name: school.name }, city: f.city }, here());
      if (r === 'confirm') setSent(true); else done();
    } catch (x) { setFail(say(x)); }
    finally { setBusy(false); }
  };

  return (
    <Frame wide title="Create your Caravan account" intro="Free. Find people, events and places near you."
      foot={<>Already a member? <Link href={`/signin/${qs}`} className="inline-flex min-h-11 items-center font-semibold text-ink underline decoration-white/30 underline-offset-4">Sign in</Link></>}>
      {linkMsg && <Banner tone={linkMsg.tone}>{linkMsg.text}</Banner>}
      {fail && <Banner tone="error">{fail}{fail === MSG.exists && <> <Link href="/signin/" className="font-semibold underline underline-offset-4">Sign in</Link></>}</Banner>}
      <Providers mode="up" row onDone={done} onError={setFail} />
      <Divider />
      <form onSubmit={submit} noValidate className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" id="su-first" error={errs.first}>{a => <input id={a.id} autoComplete="given-name" value={f.first} onChange={set('first')} maxLength={100} aria-invalid={a.invalid || undefined} aria-describedby={a.describedBy} className={INPUT} />}</Field>
          <Field label="Last name (optional)" id="su-last">{a => <input id={a.id} autoComplete="family-name" value={f.last} onChange={set('last')} maxLength={100} className={INPUT} />}</Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" id="su-email" error={errs.email}>{a =>
          <input id={a.id} type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} value={f.email} onChange={set('email')} placeholder="you@school.edu"
            aria-invalid={a.invalid || undefined} aria-describedby={a.describedBy} className={INPUT} />}</Field>
          <Field label="Password" id="su-pw" error={errs.pw} hint={f.pw && missing.length ? `Still needs ${missing.join(', ')}.` : f.pw ? 'Strong enough.' : '10+ characters, Aa, 1 and a symbol.'}>{a =>
          <Password id={a.id} value={f.pw} onChange={v => setF(x => ({ ...x, pw: v }))} describedBy={a.describedBy} invalid={a.invalid} autoComplete="new-password" />}</Field>
        </div>
        <SchoolPicker value={school} onPick={s => { setSchool(s); if (s?.city && !f.city) setF(x => ({ ...x, city: `${s.city}, ${s.state}` })); }} error={errs.school} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Home country" id="su-country" error={errs.country}>{a =>
            <select id={a.id} value={f.country} onChange={set('country')} autoComplete="country-name" aria-invalid={a.invalid || undefined} aria-describedby={a.describedBy} className={`${INPUT} pr-8`}>
              <option value="">Choose…</option>{countries.map(c => <option key={c} value={c}>{c}</option>)}
            </select>}</Field>
          <Field label="US city, now or soon" id="su-city" error={errs.city}>{a =>
            <input id={a.id} autoComplete="address-level2" value={f.city} onChange={set('city')} maxLength={100} placeholder="Atlanta, GA" aria-invalid={a.invalid || undefined} aria-describedby={a.describedBy} className={INPUT} />}</Field>
        </div>
        <Submit busy={busy} label="Create account" busyLabel="Creating your account…" />
        <p className="text-[13px] text-ink-faint">Only what you add to your profile is shown to other members, and only if you choose to be shown.</p>
      </form>
    </Frame>
  );
}
